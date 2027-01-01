//! Installing an app: fetch its own update manifest, download the per-user
//! NSIS installer it names, check the download against the app's own
//! updater signature, then run the installer silently. A per-user install
//! needs no admin rights, so Windows shows no UAC prompt: nothing is hidden.

use super::Phase;
use super::catalog::{CatalogEntry, NSIS_PLATFORM};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use minisign_verify::{PublicKey, Signature};
use serde::Deserialize;
use std::collections::HashMap;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

#[derive(Deserialize)]
pub struct Manifest {
    pub version: String,
    platforms: HashMap<String, Platform>,
}

#[derive(Deserialize)]
pub struct Platform {
    pub url: String,
    signature: String,
}

impl Manifest {
    pub fn installer(&self) -> Result<&Platform, Failure> {
        self.platforms.get(NSIS_PLATFORM).ok_or_else(|| "Its latest release has no Windows installer.".into())
    }
}

pub fn client() -> Result<reqwest::Client, Failure> {
    reqwest::Client::builder()
        .user_agent(concat!("Lunamere/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("Couldn't start a download: {e}").into())
}

/// The app's own update manifest: its latest version and installer.
pub async fn fetch_manifest(client: &reqwest::Client, entry: &CatalogEntry) -> Result<Manifest, Failure> {
    Ok(client
        .get(entry.manifest_url)
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("Couldn't reach its releases: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Its release information couldn't be read: {e}"))?)
}

/// The installer's size, if the server says (it follows GitHub's redirect).
pub async fn download_size(client: &reqwest::Client, url: &str) -> Option<u64> {
    let response = client.head(url).timeout(Duration::from_secs(15)).send().await.ok()?.error_for_status().ok()?;
    // Not content_length(): for a HEAD that's the (empty) body's length, 0.
    response
        .headers()
        .get(reqwest::header::CONTENT_LENGTH)?
        .to_str()
        .ok()?
        .parse()
        .ok()
        .filter(|&n: &u64| n > 0)
}

/// Progress shares: downloading fills most of the card, then checking and
/// installing finish it.
const DOWNLOAD_SHARE: f32 = 0.8;
/// Don't flood the page with progress events.
const PROGRESS_EVERY: Duration = Duration::from_millis(80);
/// No installer of ours is anywhere near this; anything bigger is wrong.
const MAX_DOWNLOAD: u64 = 512 * 1024 * 1024;

pub enum Failure {
    /// You cancelled it before anything was installed.
    Cancelled,
    /// Something went wrong; the message says what, in plain words.
    Failed(String),
}

impl From<String> for Failure {
    fn from(message: String) -> Self {
        Failure::Failed(message)
    }
}
impl From<&str> for Failure {
    fn from(message: &str) -> Self {
        Failure::Failed(message.to_string())
    }
}

/// `cancelled` is checked between steps and between download chunks. Once
/// the installer runs, it isn't: stopping NSIS halfway would leave a
/// half-installed app.
/// Where it goes and whether to make shortcuts.
pub struct Options {
    /// The app's own folder (library\App name).
    pub target: PathBuf,
    pub mode: Mode,
}

pub enum Mode {
    /// Desktop and Start menu shortcuts; the installer's /NS skips both.
    Fresh { shortcuts: bool },
    /// Over the version that's there. /UPDATE leaves the shortcuts as they are.
    Update { from: String },
}

pub async fn install(
    app: &AppHandle,
    entry: &CatalogEntry,
    options: Options,
    progress: impl Fn(Phase, f32),
    cancelled: impl Fn() -> bool,
    // Asked right before the installer runs; an error stops the install.
    ready: impl Fn() -> Result<(), String>,
) -> Result<(), Failure> {
    let stop_if_cancelled = || if cancelled() { Err(Failure::Cancelled) } else { Ok(()) };
    let client = client()?;

    // 1. Which installer, and its signature.
    let manifest = fetch_manifest(&client, entry).await?;
    if let Mode::Update { from } = &options.mode {
        if !super::updates::is_newer(&manifest.version, from) {
            return Err("It's already on the newest version.".into());
        }
    }
    let platform = manifest.installer()?;
    stop_if_cancelled()?;

    // 2. Download, with progress.
    let mut response = client
        .get(&platform.url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("The download failed: {e}"))?;
    let total = response.content_length().filter(|&n| n > 0);
    if total.is_some_and(|n| n > MAX_DOWNLOAD) {
        return Err("The download is far bigger than expected, so it was refused.".into());
    }
    let mut bytes = Vec::with_capacity(total.unwrap_or(0) as usize);
    let mut last = Instant::now();
    while let Some(chunk) = response.chunk().await.map_err(|e| format!("The download was cut off: {e}"))? {
        stop_if_cancelled()?;
        bytes.extend_from_slice(&chunk);
        if bytes.len() as u64 > MAX_DOWNLOAD {
            return Err("The download is far bigger than expected, so it was refused.".into());
        }
        if last.elapsed() >= PROGRESS_EVERY {
            last = Instant::now();
            // Without a size, creep toward the end instead of guessing.
            let fraction = match total {
                Some(t) => bytes.len() as f32 / t as f32,
                None => 1.0 - (-(bytes.len() as f32) / 8_000_000.0).exp(),
            };
            progress(Phase::Downloading, fraction.min(1.0) * DOWNLOAD_SHARE);
        }
    }

    // 3. Check it was signed with the app's own release key.
    progress(Phase::Verifying, 0.84);
    verify(entry.pubkey, &platform.signature, &bytes)?;
    // The last moment a cancel can take effect.
    stop_if_cancelled()?;

    // 4. Run the installer silently, then remove it.
    progress(Phase::Installing, 0.9);
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("No place to keep the download: {e}"))?
        .join("installers");
    std::fs::create_dir_all(&dir).map_err(|e| format!("No place to keep the download: {e}"))?;
    let file = dir.join(format!("{}-{}-setup.exe", entry.id, manifest.version));
    std::fs::write(&file, &bytes).map_err(|e| format!("The download couldn't be saved: {e}"))?;
    drop(bytes);
    if let Err(e) = ready() {
        let _ = std::fs::remove_file(&file);
        return Err(e.into());
    }

    let run = {
        let file = file.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let mut command = std::process::Command::new(&file);
            command.arg("/S");
            match options.mode {
                Mode::Fresh { shortcuts: true } => {}
                Mode::Fresh { shortcuts: false } => _ = command.arg("/NS"),
                Mode::Update { .. } => _ = command.arg("/UPDATE"),
            }
            // NSIS needs /D= last and unquoted, even with spaces in the path.
            command.raw_arg(format!("/D={}", options.target.display())).status()
        })
    };
    let status = run.await.map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&file);
    let status = status.map_err(|e| format!("The installer didn't start: {e}"))?;
    if !status.success() {
        return Err(format!("The installer stopped with code {}.", status.code().unwrap_or(-1)).into());
    }
    progress(Phase::Installing, 0.97);
    Ok(())
}

/// The manifest's signature and the app's public key are both base64 of
/// minisign's own text format, as Tauri's updater writes and reads them.
fn verify(pubkey_b64: &str, signature_b64: &str, data: &[u8]) -> Result<(), String> {
    let decode = |s: &str| STANDARD.decode(s.trim()).ok().and_then(|b| String::from_utf8(b).ok());
    let key = decode(pubkey_b64)
        .and_then(|k| PublicKey::decode(&k).ok())
        .ok_or("The hub's copy of its signing key is unreadable.")?;
    let signature = decode(signature_b64)
        .and_then(|s| Signature::decode(&s).ok())
        .ok_or("Its release signature is unreadable, so the download wasn't trusted.")?;
    key.verify(data, &signature, true)
        .map_err(|_| "The download doesn't match its release signature, so it wasn't installed.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Both catalog keys must decode, or every install would fail.
    #[test]
    fn catalog_keys_decode() {
        for entry in super::super::catalog::CATALOG {
            let text = String::from_utf8(STANDARD.decode(entry.pubkey).unwrap()).unwrap();
            assert!(PublicKey::decode(&text).is_ok(), "{}", entry.id);
        }
    }

    /// End to end against the real releases: each app's latest installer
    /// passes, and the same file with one byte changed fails. Downloads both
    /// installers, so it only runs when asked:
    /// cargo test real_releases -- --ignored
    /// Network: the installers' sizes, as the install dialog shows them.
    #[test]
    #[ignore]
    fn real_download_sizes() {
        tauri::async_runtime::block_on(async {
            let client = client().ok().unwrap();
            for entry in crate::apps::catalog::CATALOG {
                let manifest = fetch_manifest(&client, entry).await.ok().unwrap();
                let size = download_size(&client, &manifest.installer().ok().unwrap().url).await;
                println!("{} {}: {:?} bytes", entry.id, manifest.version, size);
                assert!(size.unwrap_or(0) > 1_000_000, "{} should have a size", entry.id);
            }
        });
    }

    #[test]
    #[ignore]
    fn real_releases_verify() {
        tauri::async_runtime::block_on(async {
            let client = reqwest::Client::builder().user_agent("Lunamere-test").build().unwrap();
            for entry in super::super::catalog::CATALOG {
                let manifest = fetch_manifest(&client, entry).await.ok().unwrap();
                let platform = manifest.installer().ok().unwrap();
                let mut bytes = client.get(&platform.url).send().await.unwrap().bytes().await.unwrap().to_vec();
                assert!(verify(entry.pubkey, &platform.signature, &bytes).is_ok(), "{} should verify", entry.id);
                let middle = bytes.len() / 2;
                bytes[middle] ^= 1;
                assert!(verify(entry.pubkey, &platform.signature, &bytes).is_err(), "{} tampered should fail", entry.id);
                // The other app's key must not accept this app's release.
                let other = super::super::catalog::CATALOG.iter().find(|e| e.id != entry.id).unwrap();
                bytes[middle] ^= 1;
                assert!(verify(other.pubkey, &platform.signature, &bytes).is_err(), "{} with the wrong key should fail", entry.id);
                println!("{} {}: {} bytes, signature OK", entry.id, manifest.version, bytes.len());
            }
        });
    }
}

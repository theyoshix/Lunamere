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
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

#[derive(Deserialize)]
struct Manifest {
    version: String,
    platforms: HashMap<String, Platform>,
}

#[derive(Deserialize)]
struct Platform {
    url: String,
    signature: String,
}

/// Progress shares: downloading fills most of the card, then checking and
/// installing finish it.
const DOWNLOAD_SHARE: f32 = 0.8;
/// Don't flood the page with progress events.
const PROGRESS_EVERY: Duration = Duration::from_millis(80);
/// No installer of ours is anywhere near this; anything bigger is wrong.
const MAX_DOWNLOAD: u64 = 512 * 1024 * 1024;

pub async fn install(app: &AppHandle, entry: &CatalogEntry, progress: impl Fn(Phase, f32)) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .user_agent(concat!("Tiled/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("Couldn't start a download: {e}"))?;

    // 1. Which installer, and its signature.
    let manifest: Manifest = client
        .get(entry.manifest_url)
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("Couldn't reach its releases: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Its release information couldn't be read: {e}"))?;
    let platform = manifest
        .platforms
        .get(NSIS_PLATFORM)
        .ok_or("Its latest release has no Windows installer.")?;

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

    let run = {
        let file = file.clone();
        tauri::async_runtime::spawn_blocking(move || std::process::Command::new(&file).arg("/S").status())
    };
    let status = run.await.map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&file);
    let status = status.map_err(|e| format!("The installer didn't start: {e}"))?;
    if !status.success() {
        return Err(format!("The installer stopped with code {}.", status.code().unwrap_or(-1)));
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
    #[test]
    #[ignore]
    fn real_releases_verify() {
        tauri::async_runtime::block_on(async {
            let client = reqwest::Client::builder().user_agent("Tiled-test").build().unwrap();
            for entry in super::super::catalog::CATALOG {
                let manifest: Manifest = client.get(entry.manifest_url).send().await.unwrap().json().await.unwrap();
                let platform = &manifest.platforms[NSIS_PLATFORM];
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

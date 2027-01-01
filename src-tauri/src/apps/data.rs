//! The data apps leave in AppData: what's there, clearing caches, and
//! deleting it. Only folders listed in the catalog are ever touched, each
//! exactly one level inside %APPDATA% or %LOCALAPPDATA%.
//!
//! Deleting goes in two parts. Disposable things (WebView2's caches, Tenelux's
//! downloaded language servers) are deleted outright: they'd only fill the Recycle
//! Bin, and the app rebuilds or re-downloads them. Everything else goes to
//! the Recycle Bin, so a wrong click can be undone.

use super::catalog::{Base, CatalogEntry, DataDir};
use serde::Serialize;
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

/// WebView2's cache folders, by name, anywhere inside an app's EBWebView
/// folder. Storage the app uses (Local Storage, IndexedDB) isn't listed.
const CACHE_NAMES: &[&str] = &[
    "Cache",
    "Code Cache",
    "GPUCache",
    "GPUPersistentCache",
    "GrShaderCache",
    "ShaderCache",
    "GraphiteDawnCache",
    "DawnGraphiteCache",
    "DawnWebGPUCache",
    "component_crx_cache",
    "extensions_crx_cache",
    "Crashpad",
];
/// Downloaded tools the app fetches again when needed (Tenelux's language
/// servers), directly inside a data folder.
const REDOWNLOADABLE: &[&str] = &["runtimes"];

fn base_dir(app: &AppHandle, base: Base) -> Option<PathBuf> {
    match base {
        Base::Roaming => app.path().data_dir().ok(),
        Base::Local => app.path().local_data_dir().ok(),
    }
}

/// The folder, if its name is a single plain folder name. Guards against a
/// bad catalog entry ever pointing at AppData itself or outside it.
pub fn resolve(app: &AppHandle, dir: &DataDir) -> Option<PathBuf> {
    join_plain(&base_dir(app, dir.base)?, dir.name)
}

fn join_plain(base: &Path, name: &str) -> Option<PathBuf> {
    let plain = !name.is_empty() && name.trim_matches('.').len() > 0 && !name.contains(['\\', '/', ':']);
    plain.then(|| base.join(name)).filter(|p| p.parent() == Some(base))
}

/// Caches and downloaded runtimes: deleted outright, never recycled.
fn disposables(path: &Path) -> Vec<PathBuf> {
    cache_dirs(path).into_iter().chain(REDOWNLOADABLE.iter().map(|n| path.join(n)).filter(|p| p.is_dir())).collect()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    path: String,
    label: &'static str,
    has_content: bool,
    legacy: bool,
    bytes: u64,
    /// Of `bytes`, how much is cache.
    cache_bytes: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    /// Folders that exist, current ones first.
    folders: Vec<Folder>,
    /// The app (or a copy of it) is open: nothing can be cleared.
    running: bool,
    /// The app's old name, while the app it replaced is still installed or
    /// open: the legacy folders are in use, and can't be cleared.
    legacy_in_use: Option<&'static str>,
}

pub fn report(app: &AppHandle, entry: &CatalogEntry) -> Report {
    let mut folders: Vec<Folder> = entry
        .data
        .iter()
        .filter_map(|d| {
            let path = resolve(app, d).filter(|p| p.is_dir())?;
            Some(Folder {
                bytes: size(&path),
                cache_bytes: cache_dirs(&path).iter().map(|c| size(c)).sum(),
                path: path.display().to_string(),
                label: d.label,
                has_content: d.has_content,
                legacy: d.legacy,
            })
        })
        .collect();
    folders.sort_by_key(|f| f.legacy);
    Report { folders, running: is_open(entry), legacy_in_use: legacy_in_use(entry) }
}

/// By exe name, not path: a copy run from anywhere still uses this data.
pub fn is_open(entry: &CatalogEntry) -> bool {
    exe_open(entry.exe_name)
}

fn exe_open(name: &str) -> bool {
    super::process::snapshot().iter().any(|p| p.name.eq_ignore_ascii_case(name))
}

/// The old app still uses the legacy folders while it's installed, or running
/// from anywhere.
fn legacy_in_use(entry: &CatalogEntry) -> Option<&'static str> {
    let old = entry.formerly.as_ref()?;
    (super::detect::installed(old.product_name).is_some() || exe_open(old.exe_name)).then_some(old.product_name)
}

/// Deletes the caches of the app's current folders. Returns bytes freed.
pub fn clear_cache(app: &AppHandle, entry: &CatalogEntry) -> Result<u64, String> {
    refuse_if_open(entry)?;
    let mut freed = 0;
    for dir in entry.data.iter().filter(|d| !d.legacy) {
        if let Some(path) = resolve(app, dir).filter(|p| p.is_dir()) {
            for cache in cache_dirs(&path) {
                freed += remove_counted(&cache);
            }
        }
    }
    Ok(freed)
}

/// Removes the chosen folders: caches and runtimes outright, the rest to the
/// Recycle Bin. `legacy` picks the old-version folders instead of the current.
pub fn delete(app: &AppHandle, entry: &CatalogEntry, legacy: bool) -> Result<u64, String> {
    refuse_if_open(entry)?;
    if let Some(old) = legacy.then(|| legacy_in_use(entry)).flatten() {
        return Err(format!("{old} is still on this PC and uses this data. Uninstall it first."));
    }
    let mut freed = 0;
    let mut failed = Vec::new();
    for dir in entry.data.iter().filter(|d| d.legacy == legacy) {
        let Some(path) = resolve(app, dir).filter(|p| p.is_dir()) else { continue };
        for disposable in disposables(&path) {
            freed += remove_counted(&disposable);
        }
        let rest = size(&path);
        match recycle(&path) {
            Ok(()) if !path.exists() => freed += rest,
            _ => failed.push(path.display().to_string()),
        }
    }
    if failed.is_empty() {
        Ok(freed)
    } else {
        Err(format!("Some of {}'s data couldn't be moved to the Recycle Bin: {}", entry.product_name, failed.join(", ")))
    }
}

fn refuse_if_open(entry: &CatalogEntry) -> Result<(), String> {
    if is_open(entry) {
        Err(format!("{} is open. Close it first: it's using this data.", entry.product_name))
    } else {
        Ok(())
    }
}

/// Cache folders inside the folder's WebView2 profile (EBWebView), found by
/// name, never followed through links.
fn cache_dirs(root: &Path) -> Vec<PathBuf> {
    let webview = root.join("EBWebView");
    let mut found = Vec::new();
    let mut stack = vec![webview];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for e in entries.flatten() {
            let Ok(kind) = e.file_type() else { continue };
            if !kind.is_dir() || kind.is_symlink() {
                continue;
            }
            let path = e.path();
            if CACHE_NAMES.iter().any(|n| e.file_name() == OsStr::new(n)) {
                found.push(path);
            } else {
                stack.push(path);
            }
        }
    }
    found
}

fn size(path: &Path) -> u64 {
    let mut total = 0;
    let mut stack = vec![path.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for e in entries.flatten() {
            let Ok(kind) = e.file_type() else { continue };
            if kind.is_symlink() {
                continue;
            } else if kind.is_dir() {
                stack.push(e.path());
            } else if let Ok(meta) = e.metadata() {
                total += meta.len();
            }
        }
    }
    total
}

/// Deletes a folder outright; returns what it freed. Files in use are left.
fn remove_counted(path: &Path) -> u64 {
    let before = size(path);
    let _ = std::fs::remove_dir_all(path);
    before.saturating_sub(if path.exists() { size(path) } else { 0 })
}

/// To the Recycle Bin, with no Windows dialogs (the hub already asked).
fn recycle(path: &Path) -> Result<(), String> {
    use windows::Win32::UI::Shell::{
        FO_DELETE, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_NOERRORUI, FOF_SILENT, SHFILEOPSTRUCTW, SHFileOperationW,
    };
    // Double-null-terminated, as SHFileOperation needs.
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain([0, 0]).collect();
    let mut op = SHFILEOPSTRUCTW {
        wFunc: FO_DELETE,
        pFrom: windows::core::PCWSTR(wide.as_ptr()),
        fFlags: (FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT).0 as u16,
        ..Default::default()
    };
    let code = unsafe { SHFileOperationW(&mut op) };
    if code == 0 && !op.fAnyOperationsAborted.as_bool() {
        Ok(())
    } else {
        Err(format!("code {code}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_plain_names() {
        let base = Path::new(r"C:\Users\x\AppData\Roaming");
        assert_eq!(join_plain(base, "Lunamere.Tenelux"), Some(base.join("Lunamere.Tenelux")));
        for bad in ["", ".", "..", "...", r"..\Local", "a/b", r"a\b", "C:", r"C:\Windows"] {
            assert_eq!(join_plain(base, bad), None, "{bad:?} must be refused");
        }
    }

    #[test]
    fn clears_caches_but_not_storage() {
        let root = std::env::temp_dir().join(format!("lunamere-data-test-{}", std::process::id()));
        let file = |rel: &str, len: usize| {
            let p = root.join(rel);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, vec![0u8; len]).unwrap();
        };
        file(r"EBWebView\Default\Cache\Cache_Data\data_0", 4000);
        file(r"EBWebView\Default\Code Cache\js\index", 3000);
        file(r"EBWebView\GrShaderCache\data_1", 2000);
        file(r"EBWebView\GPUPersistentCache\data_2", 1000);
        file(r"EBWebView\Default\Local Storage\leveldb\000003.log", 500);
        file(r"EBWebView\Default\IndexedDB\x.leveldb\CURRENT", 100);
        file(r"runtimes\node\node.exe", 7000);
        file("config.toml", 50);

        let freed: u64 = disposables(&root).iter().map(|d| remove_counted(d)).sum();
        assert_eq!(freed, 4000 + 3000 + 2000 + 1000 + 7000);
        assert!(root.join(r"EBWebView\Default\Local Storage\leveldb\000003.log").exists());
        assert!(root.join(r"EBWebView\Default\IndexedDB\x.leveldb\CURRENT").exists());
        assert!(root.join("config.toml").exists());
        assert!(!root.join(r"EBWebView\Default\Cache").exists() && !root.join("runtimes").exists());
        assert_eq!(size(&root), 650);
        std::fs::remove_dir_all(&root).unwrap();
    }

    /// Read-only: what this machine's apps keep, as the dialogs would show it.
    #[test]
    #[ignore]
    fn measures_this_machine() {
        let roaming = PathBuf::from(std::env::var("APPDATA").unwrap());
        let local = PathBuf::from(std::env::var("LOCALAPPDATA").unwrap());
        for entry in super::super::catalog::CATALOG {
            for d in entry.data {
                let path = match d.base { Base::Roaming => &roaming, Base::Local => &local }.join(d.name);
                if path.is_dir() {
                    let cache: u64 = cache_dirs(&path).iter().map(|c| size(c)).sum();
                    println!("{:14} {:58} {:>6} MB, cache {:>6} MB{}", entry.id, path.display(), size(&path) >> 20, cache >> 20, if d.legacy { "  (old)" } else { "" });
                }
            }
        }
    }
}

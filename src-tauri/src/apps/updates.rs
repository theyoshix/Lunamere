//! Newer versions of the apps that update through the hub (catalog:
//! `Updates::Hub`). It looks as the hub starts, when you come back to its
//! window, and every few hours, on the same timing as the hub's own updates.
//! It only looks: nothing downloads until you ask for it (mod.rs: update_app).

use super::catalog::{CATALOG, Updates};
use super::{AppsState, detect, install};
use crate::hub_update::{TIMING, check_until_ready};
use std::sync::OnceLock;
use std::thread::{self, Thread};
use tauri::{AppHandle, Manager};

/// The thread that looks, so the window can wake it.
static WATCHER: OnceLock<Thread> = OnceLock::new();

pub fn watch(app: AppHandle) {
    thread::spawn(move || {
        let _ = WATCHER.set(thread::current());
        // Never "ready": there can always be another update.
        check_until_ready(&TIMING, || tauri::async_runtime::block_on(check(&app)).map(|()| false));
    });
}

/// The hub's window came to the front: a good moment to look again.
pub fn window_focused() {
    if let Some(watcher) = WATCHER.get() {
        watcher.unpark();
    }
}

/// Asks for the latest version of each installed app that updates here.
async fn check(app: &AppHandle) -> Result<(), String> {
    let mut failed = None;
    for entry in CATALOG.iter().filter(|e| e.updates == Updates::Hub) {
        if detect::installed(entry.product_name).is_none() {
            continue;
        }
        match latest(entry).await {
            Ok(version) => {
                app.state::<AppsState>().latest.lock().unwrap().insert(entry.id, version);
            }
            Err(install::Failure::Failed(e)) => failed = Some(format!("{}: {e}", entry.product_name)),
            Err(install::Failure::Cancelled) => {}
        }
    }
    super::refresh(app);
    failed.map_or(Ok(()), Err)
}

async fn latest(entry: &super::catalog::CatalogEntry) -> Result<String, install::Failure> {
    let manifest = install::fetch_manifest(&install::client()?, entry).await?;
    manifest.installer()?;
    Ok(manifest.version.trim_start_matches('v').to_string())
}

/// By semantic versioning, so 0.10.0 beats 0.9.0 and 1.0.0 beats 1.0.0-alpha.
/// A version that can't be read is never newer.
pub fn is_newer(latest: &str, installed: &str) -> bool {
    let read = |v: &str| semver::Version::parse(v.trim().trim_start_matches('v')).ok();
    matches!((read(latest), read(installed)), (Some(l), Some(i)) if l > i)
}

#[cfg(test)]
mod tests {
    use super::is_newer;

    #[test]
    fn newer_versions() {
        for (latest, installed) in [("0.2.0", "0.1.0"), ("0.10.0", "0.9.9"), ("v1.0.0", "1.0.0-alpha.2"), ("1.0.0-alpha.10", "1.0.0-alpha.9")] {
            assert!(is_newer(latest, installed), "{latest} > {installed}");
            assert!(!is_newer(installed, latest), "{installed} < {latest}");
        }
        assert!(!is_newer("0.1.0", "0.1.0"));
        assert!(!is_newer("soon", "0.1.0") && !is_newer("0.2.0", "?"));
    }
}

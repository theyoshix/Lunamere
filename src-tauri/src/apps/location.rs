//! Where apps are installed. You choose a library folder, and each app gets
//! its own subfolder in it (D:\Games -> D:\Games\Inkwell), as game launchers
//! do. The default library is %LOCALAPPDATA%, where the apps' own installers
//! put them anyway.
//!
//! The installers run without admin rights, so a library must be writable by
//! you: C:\Program Files isn't, and Windows wouldn't even offer a UAC prompt.
//! The hub checks before downloading anything.

use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
use windows::core::HSTRING;

pub fn default_library(app: &AppHandle) -> Option<PathBuf> {
    app.path().local_data_dir().ok()
}

/// The chosen library, or the default.
pub fn library(app: &AppHandle) -> Option<PathBuf> {
    let chosen = app
        .state::<crate::settings::SettingsState>()
        .0
        .lock()
        .ok()
        .and_then(|s| s.install_dir.clone())
        .map(PathBuf::from);
    chosen.or_else(|| default_library(app))
}

pub fn target(library: &Path, product_name: &str) -> PathBuf {
    library.join(product_name)
}

pub struct FolderCheck {
    pub free_bytes: Option<u64>,
    pub problem: Option<String>,
}

/// Can apps be installed in this library? Checks the nearest folder that
/// exists (the library itself may not yet), without leaving anything behind.
pub fn check(library: &Path) -> FolderCheck {
    if !library.is_absolute() {
        return FolderCheck { free_bytes: None, problem: Some("That isn't a full folder path.".into()) };
    }
    let Some(existing) = library.ancestors().find(|p| p.is_dir()) else {
        return FolderCheck { free_bytes: None, problem: Some("That drive isn't available.".into()) };
    };
    let free_bytes = free_space(existing);
    let probe = existing.join(format!(".lunamere-write-check-{}", std::process::id()));
    let problem = match std::fs::write(&probe, b"") {
        Ok(()) => {
            let _ = std::fs::remove_file(&probe);
            None
        }
        Err(_) => Some(
            "The hub can't write there without admin rights, and apps install without them. Pick a folder of your own, \
             like one on another drive or in your user folder."
                .into(),
        ),
    };
    FolderCheck { free_bytes, problem }
}

fn free_space(path: &Path) -> Option<u64> {
    let mut free = 0u64;
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(path.as_os_str()), Some(&mut free), None, None).ok()? };
    Some(free)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folder_checks() {
        let home = std::env::var("USERPROFILE").unwrap();
        let mine = check(&Path::new(&home).join("Not yet made").join("Apps"));
        assert!(mine.problem.is_none() && mine.free_bytes.unwrap() > 0, "your own folder should do");
        assert!(check(Path::new(r"Q:\Apps")).problem.is_some() || Path::new(r"Q:\").exists());
        assert!(check(Path::new(r"relative\path")).problem.is_some());
        assert!(!Path::new(&home).join("Not yet made").exists(), "checking leaves nothing behind");
    }

    /// Only true without admin rights, so not on build machines (which run as
    /// admin). Run it yourself: cargo test -- --ignored program_files
    #[test]
    #[ignore]
    fn program_files_needs_admin() {
        assert!(check(Path::new(r"C:\Program Files")).problem.is_some());
    }
}

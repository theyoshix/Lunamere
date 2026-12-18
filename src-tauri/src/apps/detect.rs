//! Is an app installed, and where? Read from its uninstall entry, which its
//! installer writes: per-user installs under HKCU, per-machine under HKLM.

use std::path::PathBuf;
use winreg::RegKey;
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

pub struct Installed {
    pub version: String,
    pub exe: PathBuf,
    /// The app's own uninstaller, from its UninstallString.
    pub uninstaller: Option<PathBuf>,
}

const UNINSTALL: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall";

pub fn installed(product_name: &str) -> Option<Installed> {
    [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE].into_iter().find_map(|hive| {
        let key = RegKey::predef(hive).open_subkey(format!(r"{UNINSTALL}\{product_name}")).ok()?;
        let version: String = key.get_value("DisplayVersion").ok()?;
        // DisplayIcon is the app's exe, quoted. Users can install anywhere,
        // so this is the only path the hub trusts.
        let icon: String = key.get_value("DisplayIcon").ok()?;
        let exe = PathBuf::from(icon.split(',').next()?.trim().trim_matches('"'));
        // Tauri writes it as the quoted path alone.
        let uninstaller = key
            .get_value::<String, _>("UninstallString")
            .ok()
            .map(|s| PathBuf::from(s.trim().trim_matches('"')))
            .filter(|p| p.is_file());
        exe.is_file().then_some(Installed { version, exe, uninstaller })
    })
}

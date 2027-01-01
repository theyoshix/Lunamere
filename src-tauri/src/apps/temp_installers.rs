//! Tauri's updater downloads each update into its own folder in %TEMP%
//! ("Inkwell-2.0.0-updater-ok0x6Y") and never deletes it. As the hub starts,
//! it clears out old ones, its own and its apps'.
//!
//! %TEMP% belongs to every program, so this is strict: a folder goes only if
//! its whole name fits, it's over a day old (so no install is using it), and
//! there's nothing in it but that version's installer. The installer is
//! deleted by name and then the folder, which Windows refuses unless it's empty.

use super::catalog::CATALOG;
use std::path::Path;
use std::time::{Duration, SystemTime};

const OLD: Duration = Duration::from_secs(24 * 60 * 60);

pub fn clear_old() {
    std::thread::spawn(|| clear(&std::env::temp_dir(), &names(), SystemTime::now()));
}

/// The names the updater uses: the hub's, its apps', and their old ones.
fn names() -> Vec<&'static str> {
    let old = CATALOG.iter().filter_map(|e| e.formerly.as_ref()).map(|f| f.product_name);
    CATALOG.iter().map(|e| e.product_name).chain(old).chain(["Lunamere"]).collect()
}

fn clear(temp: &Path, names: &[&str], now: SystemTime) {
    let Ok(entries) = std::fs::read_dir(temp) else { return };
    for entry in entries.flatten() {
        let folder = entry.file_name();
        let Some(installer) = folder.to_str().and_then(|f| installer_name(f, names)) else { continue };
        // The entry's own type: a link to a folder isn't a folder here.
        if entry.file_type().is_ok_and(|t| t.is_dir()) {
            clear_folder(&entry.path(), &installer, now);
        }
    }
}

/// What the updater calls the installer in this folder, if the folder is one
/// of its own: "Name-1.2.3-updater-ok0x6Y" holds "Name-1.2.3-installer.exe".
fn installer_name(folder: &str, names: &[&str]) -> Option<String> {
    let (app, random) = folder.rsplit_once("-updater-")?;
    let version = names.iter().find_map(|n| app.strip_prefix(n)?.strip_prefix('-'))?;
    let fits = version.starts_with(|c: char| c.is_ascii_digit())
        && version.chars().all(|c| c.is_ascii_alphanumeric() || ".-+".contains(c))
        && random.len() == 6
        && random.chars().all(|c| c.is_ascii_alphanumeric());
    fits.then(|| format!("{app}-installer.exe"))
}

fn clear_folder(folder: &Path, installer: &str, now: SystemTime) {
    let is_old = |path: &Path| {
        std::fs::symlink_metadata(path)
            .and_then(|m| m.modified())
            .is_ok_and(|at| now.duration_since(at).is_ok_and(|age| age > OLD))
    };
    let Ok(inside) = std::fs::read_dir(folder).and_then(|d| d.collect::<Result<Vec<_>, _>>()) else { return };
    let expected = inside.iter().all(|e| e.file_name() == installer && e.file_type().is_ok_and(|t| t.is_file()));
    if !expected || !is_old(folder) || !inside.iter().all(|e| is_old(&e.path())) {
        return;
    }
    for file in &inside {
        // Still in use, or protected: leave it for next time.
        if std::fs::remove_file(file.path()).is_err() {
            return;
        }
    }
    let _ = std::fs::remove_dir(folder);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_the_updaters_folders() {
        let names = names();
        let of = |folder| installer_name(folder, &names);
        assert_eq!(of("Inkwell-2.0.0-alpha.6-updater-ok0x6Y").as_deref(), Some("Inkwell-2.0.0-alpha.6-installer.exe"));
        assert_eq!(of("Lunamere-0.1.6-updater-lfuMyW").as_deref(), Some("Lunamere-0.1.6-installer.exe"));
        assert_eq!(of("Tenelux-2.0.1-updater-Ab12Cd").as_deref(), Some("Tenelux-2.0.1-installer.exe"));
        assert_eq!(of("Notepad Omega-1.7.0-updater-hjCv1J").as_deref(), Some("Notepad Omega-1.7.0-installer.exe"));
        for other in [
            "Rin Chat-1.1.0-updater-eMZbMo",
            "vscode-inno-updater-1798547644.log",
            "Inkwell-updater-ok0x6Y",
            "Inkwell-notes-updater-ok0x6Y",
            "Inkwell-2.0.0-updater-",
            "Inkwell-2.0.0-updater-ok0x6Y-copy",
            "InkwellPro-2.0.0-updater-ok0x6Y",
            "My Inkwell-2.0.0-updater-ok0x6Y",
        ] {
            assert_eq!(of(other), None, "{other:?} isn't ours");
        }
    }

    #[test]
    fn clears_only_old_folders_with_only_the_installer() {
        let root = std::env::temp_dir().join(format!("lunamere-temp-test-{}", std::process::id()));
        let file = |rel: &str| {
            let p = root.join(rel);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, b"x").unwrap();
        };
        file(r"Inkwell-2.0.0-updater-aaaaaa\Inkwell-2.0.0-installer.exe");
        std::fs::create_dir_all(root.join("Inkwell-1.9.0-updater-bbbbbb")).unwrap();
        file(r"Inkwell-2.0.0-updater-cccccc\Inkwell-2.0.0-installer.exe");
        file(r"Inkwell-2.0.0-updater-cccccc\chapter.txt");
        file(r"Rin Chat-1.1.0-updater-dddddd\Rin Chat-1.1.0-installer.exe");
        let here = |folder: &str| root.join(folder).exists();

        // Just downloaded: an install may be running from it.
        clear(&root, &names(), SystemTime::now());
        assert!(here("Inkwell-2.0.0-updater-aaaaaa") && here("Inkwell-1.9.0-updater-bbbbbb"));

        // Two days on.
        clear(&root, &names(), SystemTime::now() + 2 * OLD);
        assert!(!here("Inkwell-2.0.0-updater-aaaaaa") && !here("Inkwell-1.9.0-updater-bbbbbb"));
        assert!(here(r"Inkwell-2.0.0-updater-cccccc\Inkwell-2.0.0-installer.exe"));
        assert!(here(r"Inkwell-2.0.0-updater-cccccc\chapter.txt"));
        assert!(here("Rin Chat-1.1.0-updater-dddddd"));
        std::fs::remove_dir_all(&root).unwrap();
    }
}

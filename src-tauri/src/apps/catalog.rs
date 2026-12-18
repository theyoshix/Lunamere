//! The apps the hub knows about. Each one installs from the same signed
//! update manifest its own updater uses, so the hub always installs exactly
//! what the app would update itself to.

pub struct CatalogEntry {
    /// Matches the frontend's app id (src/features/tiles/apps.ts).
    pub id: &'static str,
    /// The installer's product name: its uninstall entry's registry key.
    pub product_name: &'static str,
    /// The app's Tauri updater manifest.
    pub manifest_url: &'static str,
    /// The app's updater public key, exactly as in its tauri.conf.json.
    pub pubkey: &'static str,
    /// Where "Open on GitHub" goes: the app's releases.
    pub releases_page: &'static str,
}

/// The manifest entry for the per-user NSIS installer.
pub const NSIS_PLATFORM: &str = "windows-x86_64-nsis";

pub const CATALOG: &[CatalogEntry] = &[
    CatalogEntry {
        id: "inkwell",
        product_name: "Inkwell",
        manifest_url: "https://github.com/theyoshix/Inkwell/releases/latest/download/latest.json",
        pubkey: "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDc3QUU0ODYyMTQ4RkY3NzcKUldSMzk0OFVZa2l1ZDJCQndGcHIyL3FVdjlweUFFVDFLTW9UWGhpQkVSQ1NLZzFDOElrcnBRWXAK",
        releases_page: "https://github.com/theyoshix/Inkwell/releases",
    },
    CatalogEntry {
        id: "notepad-omega",
        product_name: "Notepad Omega",
        manifest_url: "https://raw.githubusercontent.com/theyoshix/notepad-omega-releases/main/update.json",
        pubkey: "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEY1RDAzM0FDMjA5RDRDMDAKUldRQVRKMGdyRFBROVlZY3NGcnlOOHlFMnh6ejRleXFHWHZHN1dHS09zaFU0c2NlTU9zcnZZVW0K",
        releases_page: "https://github.com/theyoshix/notepad-omega-releases/releases",
    },
];

pub fn find(id: &str) -> Option<&'static CatalogEntry> {
    CATALOG.iter().find(|e| e.id == id)
}

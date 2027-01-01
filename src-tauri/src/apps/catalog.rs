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
    /// The app's exe name; data is never touched while a process of this name runs.
    pub exe_name: &'static str,
    /// Who keeps it up to date.
    pub updates: Updates,
    /// The app this one replaced, if it was renamed and installs beside the old
    /// one: while that's still here, the legacy folders are its to use.
    pub formerly: Option<Former>,
    /// Every folder the app keeps data in, and only these: the hub never
    /// deletes by pattern. Taken from the apps' code (identifier folders) and
    /// their earlier identifiers.
    pub data: &'static [DataDir],
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Updates {
    /// Its own updater does.
    Own,
    /// It has none: the hub looks for new versions and installs them when asked.
    Hub,
}

/// An app's old name, as its installer and program had it.
pub struct Former {
    pub product_name: &'static str,
    pub exe_name: &'static str,
}

/// Roaming is %APPDATA%; Local is %LOCALAPPDATA%.
#[derive(Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Base {
    Roaming,
    Local,
}

pub struct DataDir {
    pub base: Base,
    /// One folder name, directly in `base`.
    pub name: &'static str,
    /// What's in it, in plain words.
    pub label: &'static str,
    /// Holds things you made (unsaved buffers, scratchpads): the dialogs warn.
    pub has_content: bool,
    /// Left by an earlier version under an old identifier; the app no longer uses it.
    pub legacy: bool,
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
        exe_name: "inkwell.exe",
        updates: Updates::Own,
        formerly: None,
        data: &[
            // Inkwell keeps its settings in WebView storage, so they share
            // this folder with its cache. Manuscripts are files you chose.
            DataDir { base: Base::Local, name: "app.inkwell.desktop", label: "Settings, recent projects, dictionaries and AI setup, plus its cache", has_content: false, legacy: false },
            DataDir { base: Base::Roaming, name: "app.inkwell.desktop", label: "App data", has_content: false, legacy: false },
        ],
    },
    CatalogEntry {
        id: "tenelux",
        product_name: "Tenelux",
        manifest_url: "https://raw.githubusercontent.com/theyoshix/tenelux-releases/main/update.json",
        pubkey: "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEY1RDAzM0FDMjA5RDRDMDAKUldRQVRKMGdyRFBROVlZY3NGcnlOOHlFMnh6ejRleXFHWHZHN1dHS09zaFU0c2NlTU9zcnZZVW0K",
        releases_page: "https://github.com/theyoshix/tenelux-releases/releases",
        exe_name: "tenelux.exe",
        updates: Updates::Own,
        formerly: Some(Former { product_name: "Notepad Omega", exe_name: "notepad-omega.exe" }),
        data: &[
            DataDir { base: Base::Roaming, name: "Lunamere.Tenelux", label: "Settings, unsaved work, notes, history and AI conversations", has_content: true, legacy: false },
            DataDir { base: Base::Local, name: "Lunamere.Tenelux", label: "Its cache and downloaded language servers", has_content: false, legacy: false },
            // From when it was Notepad Omega. Tenelux starts fresh and copies
            // nothing, so the first of these can hold work that's nowhere else.
            DataDir { base: Base::Roaming, name: "notepad-omega", label: "Notepad Omega's settings, unsaved work, notes, history and AI conversations", has_content: true, legacy: true },
            DataDir { base: Base::Roaming, name: "NotepadOmega", label: "Notepad Omega's window position, avatar and chat background", has_content: false, legacy: true },
            DataDir { base: Base::Local, name: "NotepadOmega", label: "Notepad Omega's cache and downloaded language servers", has_content: false, legacy: true },
            DataDir { base: Base::Roaming, name: "com.notepadOmega", label: "From an earlier version", has_content: false, legacy: true },
            DataDir { base: Base::Local, name: "com.notepadOmega", label: "From an earlier version", has_content: false, legacy: true },
            DataDir { base: Base::Local, name: "com.cecil.notepad-omega", label: "From an earlier version", has_content: false, legacy: true },
        ],
    },
    CatalogEntry {
        id: "hestia",
        product_name: "Hestia",
        // Its code is private; installers and this manifest are published
        // from a public releases repo.
        manifest_url: "https://raw.githubusercontent.com/theyoshix/hestia-releases/main/hestia.json",
        pubkey: "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDUyQzFCODhBODY0NjAxQTAKUldTZ0FVYUdpcmpCVWlqVjcxK1pCUlAwLzBuNDJ6OHZYV0NWdytoRjIxSzZQMTd0ZXBKRE53OHgK",
        releases_page: "https://github.com/theyoshix/hestia-releases/releases",
        exe_name: "hestia-desktop.exe",
        updates: Updates::Own,
        formerly: None,
        data: &[
            // Its config folder (device.rs) holds each conversation's MLS
            // state; its web storage holds the device's keys and the message
            // history. Losing either loses this PC as one of your devices.
            DataDir { base: Base::Roaming, name: "app.hestia.desktop", label: "Encryption state for every conversation, and permissions", has_content: true, legacy: false },
            DataDir { base: Base::Local, name: "app.hestia.desktop", label: "This device's keys, message history and settings, plus its cache", has_content: true, legacy: false },
        ],
    },
    CatalogEntry {
        id: "nocturne",
        product_name: "Nocturne",
        manifest_url: "https://github.com/theyoshix/Nocturne/releases/latest/download/latest.json",
        pubkey: "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDcxMUM4QjQ3QThGNkI4QkIKUldTN3VQYW9SNHNjY2VXZ2tXdmM0c0srSzVOL2VuZ0JKK0E5a3I4MVR2QnJ4VnR3eXdXMnZ5ekcK",
        releases_page: "https://github.com/theyoshix/Nocturne/releases",
        exe_name: "nocturne.exe",
        updates: Updates::Own,
        formerly: None,
        data: &[
            // library.db and the pictures (lib.rs, library.rs). The music
            // itself is files you chose, and stays where it is.
            DataDir { base: Base::Roaming, name: "app.nocturne.desktop", label: "Library, playlists, ratings, listening history, settings and pictures", has_content: true, legacy: false },
            DataDir { base: Base::Local, name: "app.nocturne.desktop", label: "Its cache", has_content: false, legacy: false },
        ],
    },
    CatalogEntry {
        id: "vis-anima",
        product_name: "Vis Anima",
        manifest_url: "https://github.com/theyoshix/vis-anima/releases/latest/download/latest.json",
        pubkey: "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEQ4QTAzREJGQzdDMzg2QjgKUldTNGhzUEh2ejJnMklNM0dJVWpPdEI0VW9vbWpjQXhjMVlVeDYxVEtBSTQxdGp5dS8yaHptMTIK",
        releases_page: "https://github.com/theyoshix/vis-anima/releases",
        exe_name: "vis-anima.exe",
        updates: Updates::Hub,
        formerly: None,
        data: &[
            // Its web storage holds the copies of unsaved work (recovery.ts).
            // Models are files you chose.
            DataDir { base: Base::Local, name: "dev.visanima.studio", label: "Copies of unsaved work, and its cache", has_content: true, legacy: false },
        ],
    },
    CatalogEntry {
        id: "vis-anima-animation-studio",
        product_name: "Vis Anima Animation Studio",
        manifest_url: "https://github.com/theyoshix/vis-anima-animation-studio/releases/latest/download/latest.json",
        pubkey: "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDVGQTJFODQ2Mzk5Q0I1QjcKUldTM3RadzVSdWlpWDBsMzhEaXVsdnpmRXl4bGttMEtTakMyT0l3bUdiNkxnNUdicndxYXF3bHIK",
        releases_page: "https://github.com/theyoshix/vis-anima-animation-studio/releases",
        exe_name: "vis-anima-animation-studio.exe",
        updates: Updates::Hub,
        formerly: None,
        data: &[
            // jobs.json is how paintings that are paid for and still being
            // made get here (jobs.rs). Everything finished is in Pictures, or
            // a folder you chose.
            DataDir { base: Base::Roaming, name: "dev.visanima.animation", label: "Settings, and the list of paintings on their way", has_content: true, legacy: false },
            DataDir { base: Base::Local, name: "dev.visanima.animation", label: "Its cache", has_content: false, legacy: false },
        ],
    },
];

pub fn find(id: &str) -> Option<&'static CatalogEntry> {
    CATALOG.iter().find(|e| e.id == id)
}

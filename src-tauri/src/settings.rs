//! The hub's own settings, kept as JSON in the app's config folder.
//!
//! `close_behavior` is `None` until the user picks one on first launch; until
//! then the hub behaves as if it were `Quit`.

use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Manager};

/// What X (and Alt+F4) does, and later what the hub does after launching an app.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CloseBehavior {
    /// Hide to the tray; the tray menu's Quit ends the process.
    Tray,
    /// End the process.
    Quit,
}

/// How much the hub animates. `System` follows Windows' "Animation effects".
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Motion {
    #[default]
    System,
    Full,
    Reduced,
}

/// How tiles are packed when sizes leave holes (src/features/tiles/layout.ts).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Packing {
    /// Tiles stay in the user's order; the board may have holes.
    #[default]
    Ordered,
    /// Smaller tiles move up to fill holes.
    Fill,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub close_behavior: Option<CloseBehavior>,
    pub motion: Motion,
    pub packing: Packing,
    /// The library folder apps install into; `None` is the default
    /// (%LOCALAPPDATA%). See apps/location.rs.
    pub install_dir: Option<String>,
}

pub struct SettingsState(pub Mutex<Settings>);

fn file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("settings.json"))
}

/// Reads the settings; a missing or unreadable file gives the defaults.
pub fn load(app: &AppHandle) -> Settings {
    file(app)
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

/// Writes through a temporary file, so a crash mid-write never leaves half a file.
pub fn save(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    let path = file(app).ok_or("no config folder")?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

pub fn close_behavior(app: &AppHandle) -> Option<CloseBehavior> {
    app.state::<SettingsState>().0.lock().ok().and_then(|s| s.close_behavior)
}

// Lunamere's own updates. The apps update themselves; this is only the hub.
//
// A while after starting, and every few hours after, the hub asks its GitHub
// releases (latest.json) whether there's a newer version. If there is, it
// downloads it quietly and tells the page, which shows "Update ready" in the
// title bar. Nothing installs until you click it. The updater plugin checks
// the download against the public key in tauri.conf.json and refuses anything
// not signed with Lunamere's private key.
//
// Installing runs the new version's installer (stock NSIS, per-user, so no
// UAC) with a small progress window, closes the hub, and opens the new one.
//
// Development builds never look: they'd offer to "update" to the last release.
use serde::Serialize;
use std::{sync::Mutex, thread, time::Duration};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Wait this long after starting, so checking doesn't compete with startup.
const FIRST_CHECK_AFTER: Duration = Duration::from_secs(20);
/// Then look again this often, until an update is ready.
const CHECK_EVERY: Duration = Duration::from_secs(6 * 60 * 60);

pub const UPDATE_READY: &str = "hub-update-ready";

struct Ready {
    update: Update,
    bytes: Vec<u8>,
}

#[derive(Default)]
pub struct HubUpdateState(Mutex<Option<Ready>>);

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    version: String,
    notes: Option<String>,
}

impl Ready {
    fn info(&self) -> UpdateInfo {
        UpdateInfo { version: self.update.version.clone(), notes: self.update.body.clone() }
    }
}

pub fn watch(app: AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }
    thread::spawn(move || {
        thread::sleep(FIRST_CHECK_AFTER);
        loop {
            match tauri::async_runtime::block_on(fetch(&app)) {
                Ok(true) => return,
                Ok(false) => {}
                // Offline, GitHub down, a bad signature: try again later. The
                // hub works fine on the version it has.
                Err(e) => eprintln!("Lunamere update check: {e}"),
            }
            thread::sleep(CHECK_EVERY);
        }
    });
}

/// Checks, and downloads a newer version if there is one. True once one is ready.
async fn fetch(app: &AppHandle) -> Result<bool, String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    let Some(update) = updater.check().await.map_err(|e| e.to_string())? else {
        return Ok(false);
    };
    let bytes = update.download(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
    let ready = Ready { update, bytes };
    let info = ready.info();
    *app.state::<HubUpdateState>().0.lock().map_err(|e| e.to_string())? = Some(ready);
    let _ = app.emit(UPDATE_READY, &info);
    Ok(true)
}

/// The update waiting to install, if any (for a page that loads after the event).
#[tauri::command]
pub fn hub_update(state: State<HubUpdateState>) -> Option<UpdateInfo> {
    state.0.lock().ok()?.as_ref().map(Ready::info)
}

/// Installs the downloaded update and restarts into it.
#[tauri::command]
pub fn install_hub_update(app: AppHandle, state: State<HubUpdateState>) -> Result<(), String> {
    if crate::apps::any_installing(&app) {
        return Err("An app is installing or uninstalling. Restart once it's done.".into());
    }
    let ready = state.0.lock().map_err(|e| e.to_string())?.take().ok_or("No update is ready")?;
    // On Windows this starts the installer and exits the hub; the installer
    // opens the new version when it's done.
    if let Err(e) = ready.update.install(&ready.bytes) {
        let message = format!("Couldn't start the update: {e}");
        // Keep it, so the chip can be tried again.
        *state.0.lock().map_err(|e| e.to_string())? = Some(ready);
        return Err(message);
    }
    app.restart();
}

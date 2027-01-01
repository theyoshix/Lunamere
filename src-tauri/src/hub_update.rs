// Lunamere's own updates. The apps update themselves; this is only the hub.
//
// As it starts, when you come back to its window, and every few hours, the hub
// asks its GitHub releases (latest.json) whether there's a newer version. It
// asks at once, so the notice is up before you've opened an app and left. If
// there is one, it downloads it quietly and tells the page, which shows "Update
// ready" in the title bar. Nothing installs until you click it. The updater
// plugin checks the download against the public key in tauri.conf.json and
// refuses anything not signed with Lunamere's private key.
//
// Installing runs the new version's installer (stock NSIS, per-user, so no
// UAC) with a small progress window, closes the hub, and opens the new one.
//
// Development builds never look: they'd offer to "update" to the last release.
use serde::Serialize;
use std::{
    sync::{Mutex, OnceLock},
    thread::{self, Thread},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

pub(crate) struct Timing {
    /// Look again this often, until an update is ready.
    every: Duration,
    /// After a failed check (offline, GitHub down), try again this soon.
    retry: Duration,
    /// Coming back to the window checks again, unless the last check is newer than this.
    fresh: Duration,
}
pub(crate) const TIMING: Timing =
    Timing { every: Duration::from_secs(6 * 60 * 60), retry: Duration::from_secs(60), fresh: Duration::from_secs(10 * 60) };

/// The thread that checks, so the window can wake it.
static WATCHER: OnceLock<Thread> = OnceLock::new();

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
        let _ = WATCHER.set(thread::current());
        check_until_ready(&TIMING, || tauri::async_runtime::block_on(fetch(&app)));
    });
}

/// The hub's window came to the front: a good moment to look again.
pub fn window_focused() {
    if let Some(watcher) = WATCHER.get() {
        watcher.unpark();
    }
}

/// Checks now, then keeps checking until an update is ready. Unparking the
/// thread checks early, if the last check is old enough.
pub(crate) fn check_until_ready(timing: &Timing, mut check: impl FnMut() -> Result<bool, String>) {
    loop {
        let wait = match check() {
            Ok(true) => return,
            Ok(false) => timing.every,
            // The hub works fine on the version it has.
            Err(e) => {
                eprintln!("Update check: {e}");
                timing.retry
            }
        };
        let checked = Instant::now();
        while let Some(left) = wait.checked_sub(checked.elapsed()).filter(|left| !left.is_zero()) {
            thread::park_timeout(left);
            if checked.elapsed() >= timing.fresh {
                break;
            }
        }
    }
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;

    const LONG: Duration = Duration::from_secs(60);
    const SOON: Duration = Duration::from_secs(5);

    /// Runs the watcher with these answers; each check reports on the channel.
    fn run(timing: Timing, answers: Vec<Result<bool, String>>) -> (thread::JoinHandle<()>, mpsc::Receiver<()>) {
        let (tx, rx) = mpsc::channel();
        let mut answers = answers.into_iter();
        let watcher = thread::spawn(move || {
            check_until_ready(&timing, || {
                let _ = tx.send(());
                answers.next().expect("checked too often")
            })
        });
        (watcher, rx)
    }

    #[test]
    fn checks_at_once_and_stops_when_ready() {
        let (watcher, checks) = run(Timing { every: LONG, retry: LONG, fresh: LONG }, vec![Ok(true)]);
        checks.recv_timeout(SOON).expect("no check at the start");
        watcher.join().unwrap();
    }

    #[test]
    fn retries_soon_after_a_failure() {
        let timing = Timing { every: LONG, retry: Duration::from_millis(50), fresh: LONG };
        let (watcher, checks) = run(timing, vec![Err("offline".into()), Ok(true)]);
        checks.recv_timeout(SOON).unwrap();
        checks.recv_timeout(SOON).expect("no retry");
        watcher.join().unwrap();
    }

    #[test]
    fn coming_back_checks_again_but_not_too_often() {
        let timing = Timing { every: LONG, retry: LONG, fresh: Duration::from_millis(400) };
        let (watcher, checks) = run(timing, vec![Ok(false), Ok(true)]);
        checks.recv_timeout(SOON).unwrap();
        watcher.thread().unpark();
        assert!(checks.recv_timeout(Duration::from_millis(150)).is_err(), "checked again too soon");
        thread::sleep(Duration::from_millis(400));
        watcher.thread().unpark();
        checks.recv_timeout(SOON).expect("no check on coming back");
        watcher.join().unwrap();
    }
}

//! Installed, running, installing: what each app is doing, kept current and
//! sent to the page as `app-status` events. The page's AppStatus type
//! (src/features/apps/status.ts) mirrors the one here.

mod catalog;
mod data;
mod detect;
mod install;
pub mod location;
mod process;
pub mod temp_installers;
pub mod updates;
mod window;

use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

pub const APP_STATUS: &str = "app-status";
/// How often the watcher checks for apps opened, closed, installed or
/// removed outside the hub.
const WATCH_EVERY: Duration = Duration::from_secs(2);
/// The card's launch animation needs a moment, and so does the app's window.
const LAUNCH_SETTLE: Duration = Duration::from_millis(1200);

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Phase {
    Downloading,
    Verifying,
    Installing,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum AppStatus {
    NotInstalled,
    Installing { phase: Phase, progress: f32 },
    /// `update`: a newer version the hub can install.
    Installed { version: String, last_opened: Option<u64>, update: Option<String> },
    Launching { version: String },
    Running { version: String, update: Option<String> },
    /// `version` is the one being replaced.
    Updating { version: String, phase: Phase, progress: f32 },
    Uninstalling { version: String },
}

/// What the hub itself is in the middle of, per app.
#[derive(Clone, Copy)]
enum Busy {
    Installing { phase: Phase, progress: f32 },
    Updating { phase: Phase, progress: f32 },
    Launching,
    Uninstalling,
}

#[derive(Default)]
pub struct AppsState {
    busy: Mutex<HashMap<&'static str, Busy>>,
    /// The last status sent to the page, so only changes are sent.
    sent: Mutex<HashMap<&'static str, AppStatus>>,
    /// When each app was last seen starting (ms since 1970), saved to disk.
    last_opened: Mutex<HashMap<String, u64>>,
    /// The newest version of each app that updates through the hub (updates.rs).
    latest: Mutex<HashMap<&'static str, String>>,
    /// Installs you've asked to stop.
    cancel: Mutex<HashSet<&'static str>>,
}

#[derive(Serialize, Clone)]
struct StatusEvent {
    id: &'static str,
    status: AppStatus,
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn last_opened_path(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_data_dir().ok()?.join("last-opened.json"))
}

pub fn load(app: &AppHandle) -> AppsState {
    let state = AppsState::default();
    if let Some(map) = last_opened_path(app)
        .and_then(|p| std::fs::read(p).ok())
        .and_then(|bytes| serde_json::from_slice::<HashMap<String, u64>>(&bytes).ok())
    {
        *state.last_opened.lock().unwrap() = map;
    }
    state
}

fn save_last_opened(app: &AppHandle, map: &HashMap<String, u64>) {
    let Some(path) = last_opened_path(app) else { return };
    let Ok(json) = serde_json::to_vec(map) else { return };
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let tmp = path.with_extension("json.tmp");
    if std::fs::write(&tmp, json).is_ok() {
        let _ = std::fs::rename(tmp, path);
    }
}

/// Works out every app's status and sends the ones that changed.
pub fn refresh(app: &AppHandle) {
    let state = app.state::<AppsState>();
    let processes = process::snapshot();
    for entry in catalog::CATALOG {
        let busy = state.busy.lock().unwrap().get(entry.id).copied();
        let status = match (busy, detect::installed(entry.product_name)) {
            (Some(Busy::Installing { phase, progress }), _) => AppStatus::Installing { phase, progress },
            (_, None) => AppStatus::NotInstalled,
            (Some(Busy::Updating { phase, progress }), Some(found)) => AppStatus::Updating { version: found.version, phase, progress },
            (Some(Busy::Launching), Some(found)) => AppStatus::Launching { version: found.version },
            (Some(Busy::Uninstalling), Some(found)) => AppStatus::Uninstalling { version: found.version },
            (None, Some(found)) => {
                let update = state.latest.lock().unwrap().get(entry.id).filter(|latest| updates::is_newer(latest, &found.version)).cloned();
                if process::is_running(&processes, &found.exe) {
                    AppStatus::Running { version: found.version, update }
                } else {
                    let last_opened = state.last_opened.lock().unwrap().get(entry.id).copied();
                    AppStatus::Installed { version: found.version, last_opened, update }
                }
            }
        };

        let mut sent = state.sent.lock().unwrap();
        let previous = sent.get(entry.id).cloned();
        if previous.as_ref() == Some(&status) {
            continue;
        }
        // Seen starting, whether from the hub or not: that's "last opened".
        let started = matches!(status, AppStatus::Running { .. })
            && !matches!(previous, Some(AppStatus::Running { .. }) | Some(AppStatus::Launching { .. }) | None);
        if started || matches!(status, AppStatus::Launching { .. }) {
            let mut map = state.last_opened.lock().unwrap();
            map.insert(entry.id.to_string(), now_ms());
            save_last_opened(app, &map);
        }
        sent.insert(entry.id, status.clone());
        let _ = app.emit(APP_STATUS, StatusEvent { id: entry.id, status });
    }
}

fn set_busy(app: &AppHandle, id: &'static str, busy: Option<Busy>) {
    {
        let state = app.state::<AppsState>();
        let mut map = state.busy.lock().unwrap();
        match busy {
            Some(b) => map.insert(id, b),
            None => map.remove(id),
        };
    }
    refresh(app);
}

/// Checks on the apps in the background for as long as the hub runs.
pub fn watch(app: AppHandle) {
    std::thread::spawn(move || {
        loop {
            refresh(&app);
            std::thread::sleep(WATCH_EVERY);
        }
    });
}

#[derive(Serialize)]
pub struct AppStatusEntry {
    id: &'static str,
    status: AppStatus,
}

#[tauri::command]
pub fn list_apps(app: AppHandle) -> Vec<AppStatusEntry> {
    refresh(&app);
    let state = app.state::<AppsState>();
    let sent = state.sent.lock().unwrap();
    catalog::CATALOG
        .iter()
        .filter_map(|e| sent.get(e.id).map(|s| AppStatusEntry { id: e.id, status: s.clone() }))
        .collect()
}

fn is_busy(app: &AppHandle, id: &str) -> bool {
    app.state::<AppsState>().busy.lock().unwrap().contains_key(id)
}

/// Whether an install, update or uninstall is under way: restarting the hub then
/// would leave it half done.
pub fn any_installing(app: &AppHandle) -> bool {
    app.state::<AppsState>()
        .busy
        .lock()
        .unwrap()
        .values()
        .any(|b| matches!(b, Busy::Installing { .. } | Busy::Updating { .. } | Busy::Uninstalling))
}

#[tauri::command]
pub fn launch_app(app: AppHandle, id: String) -> Result<(), String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    if is_busy(&app, entry.id) {
        return Ok(());
    }
    let found = detect::installed(entry.product_name)
        .ok_or_else(|| format!("{} isn't installed, so it can't be launched.", entry.product_name))?;

    // Detached and in its own folder: the app is its own program, and keeps
    // running if the hub closes.
    const DETACHED_PROCESS: u32 = 0x0000_0008;
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
    let mut command = std::process::Command::new(&found.exe);
    if let Some(dir) = found.exe.parent() {
        command.current_dir(dir);
    }
    command
        .creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP)
        .spawn()
        .map_err(|e| format!("{} didn't start: {e}", entry.product_name))?;

    set_busy(&app, entry.id, Some(Busy::Launching));
    std::thread::spawn(move || {
        std::thread::sleep(LAUNCH_SETTLE);
        set_busy(&app, entry.id, None);
    });
    Ok(())
}

/// What the install dialog shows: the latest version, its download size,
/// and where it would go. `library` is a folder you're trying out; without
/// one, the saved library is used, or with `use_default`, Windows' default.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallPlan {
    version: String,
    download_bytes: Option<u64>,
    library: String,
    target: String,
    is_default: bool,
    free_bytes: Option<u64>,
    problem: Option<String>,
}

#[tauri::command]
pub async fn install_plan(app: AppHandle, id: String, library: Option<String>, use_default: bool) -> Result<InstallPlan, String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    let library = match (library, use_default) {
        (Some(folder), _) => Some(PathBuf::from(folder)),
        (None, true) => location::default_library(&app),
        (None, false) => location::library(&app),
    }
    .ok_or("Windows has no app data folder for you.")?;
    let fail = |f: install::Failure| match f {
        install::Failure::Failed(e) => format!("Couldn't get {}'s details. {e}", entry.product_name),
        install::Failure::Cancelled => String::new(),
    };
    let client = install::client().map_err(fail)?;
    let manifest = install::fetch_manifest(&client, entry).await.map_err(fail)?;
    let download_bytes = install::download_size(&client, &manifest.installer().map_err(fail)?.url).await;
    let check = location::check(&library);
    Ok(InstallPlan {
        version: manifest.version.trim_start_matches('v').to_string(),
        download_bytes,
        target: location::target(&library, entry.product_name).display().to_string(),
        is_default: location::default_library(&app).as_deref() == Some(library.as_path()),
        library: library.display().to_string(),
        free_bytes: check.free_bytes,
        problem: check.problem,
    })
}

/// Windows' own folder picker (an exception to "no default chrome", as UAC is).
#[tauri::command]
pub async fn pick_library(app: AppHandle, start: Option<String>) -> Option<String> {
    use tauri_plugin_dialog::DialogExt;
    let mut dialog = app.dialog().file().set_title("Choose where apps are installed");
    if let Some(start) = start.map(PathBuf::from).filter(|p| p.is_dir()) {
        dialog = dialog.set_directory(start);
    }
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let picked = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_folder()).await.ok()??;
    picked.into_path().ok().map(|p| p.display().to_string())
}

/// Installs into `library\App name`. The library becomes the default for
/// the next install, as game launchers remember theirs.
#[tauri::command]
pub async fn install_app(app: AppHandle, id: String, library: String, shortcuts: bool) -> Result<(), String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    if detect::installed(entry.product_name).is_some() {
        return Ok(());
    }
    let library = PathBuf::from(library);
    if let Some(problem) = location::check(&library).problem {
        return Err(format!("{} wasn't installed. {problem}", entry.product_name));
    }
    let remembered = (location::default_library(&app).as_deref() != Some(library.as_path())).then(|| library.display().to_string());
    crate::remember_install_dir(&app, remembered);
    let options = install::Options { target: location::target(&library, entry.product_name), mode: install::Mode::Fresh { shortcuts } };
    run_installer(&app, entry, options, |phase, progress| Busy::Installing { phase, progress }, || Ok(()))
        .await
        .map_err(|e| format!("{} wasn't installed. {e}", entry.product_name))
}

/// Updates an app that has no updater of its own, in the folder it's in.
/// Never while it's open: the installer would force it closed, losing unsaved
/// work. So that's checked first, and again right before the installer runs.
#[tauri::command]
pub async fn update_app(app: AppHandle, id: String) -> Result<(), String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    let name = entry.product_name;
    if entry.updates != catalog::Updates::Hub {
        return Err(format!("{name} updates itself."));
    }
    let found = detect::installed(name).ok_or_else(|| format!("{name} isn't installed."))?;
    let exe = found.exe.clone();
    let is_open = move || process::is_running(&process::snapshot(), &exe);
    if is_open() {
        return Err(format!("{name} is open. Close it first, so nothing unsaved is lost."));
    }
    let target = found.exe.parent().map(|d| d.to_path_buf()).ok_or("Its install folder is unknown.")?;
    let options = install::Options { target, mode: install::Mode::Update { from: found.version } };
    let ready = move || {
        if is_open() { Err("It was opened while the update downloaded. Close it and try again.".to_string()) } else { Ok(()) }
    };
    run_installer(&app, entry, options, |phase, progress| Busy::Updating { phase, progress }, ready)
        .await
        .map_err(|e| format!("{name} wasn't updated. {e}"))
}

/// Runs an install or update, showing its progress on the card. Nothing
/// happens if the app is already busy; cancelling isn't an error.
async fn run_installer(
    app: &AppHandle,
    entry: &'static catalog::CatalogEntry,
    options: install::Options,
    busy: fn(Phase, f32) -> Busy,
    ready: impl Fn() -> Result<(), String>,
) -> Result<(), String> {
    let state = app.state::<AppsState>();
    {
        let mut map = state.busy.lock().unwrap();
        if map.contains_key(entry.id) {
            return Ok(());
        }
        map.insert(entry.id, busy(Phase::Downloading, 0.0));
    }
    state.cancel.lock().unwrap().remove(entry.id);
    refresh(app);

    let progress = |phase: Phase, progress: f32| set_busy(app, entry.id, Some(busy(phase, progress)));
    let cancelled = || state.cancel.lock().unwrap().contains(entry.id);
    let result = install::install(app, entry, options, progress, cancelled, ready).await;
    state.cancel.lock().unwrap().remove(entry.id);
    set_busy(app, entry.id, None);
    match result {
        Ok(()) | Err(install::Failure::Cancelled) => Ok(()),
        Err(install::Failure::Failed(e)) => Err(e),
    }
}

/// Opens the app's releases page in the default browser. The URL comes from
/// the catalog, never from the page, so the page can't open arbitrary links.
#[tauri::command]
pub fn open_releases(app: AppHandle, id: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    app.opener()
        .open_url(entry.releases_page, None::<&str>)
        .map_err(|e| format!("Couldn't open your browser: {e}"))
}

/// Stops an install or update that's still downloading or being checked. Nothing
/// has been installed at that point, so stopping leaves nothing behind.
#[tauri::command]
pub fn cancel_install(app: AppHandle, id: String) -> Result<(), String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    let state = app.state::<AppsState>();
    match state.busy.lock().unwrap().get(entry.id) {
        Some(Busy::Installing { phase: Phase::Installing, .. } | Busy::Updating { phase: Phase::Installing, .. }) => {
            Err(format!("{} is already being installed, and stopping now would leave it half-installed.", entry.product_name))
        }
        Some(Busy::Installing { .. } | Busy::Updating { .. }) => {
            state.cancel.lock().unwrap().insert(entry.id);
            Ok(())
        }
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Reads this machine's install entries and process list, and prints
    /// what the hub would show. Read-only. cargo test detects -- --ignored --nocapture
    #[test]
    #[ignore]
    fn detects_this_machine() {
        let processes = process::snapshot();
        assert!(!processes.is_empty());
        for entry in catalog::CATALOG {
            match detect::installed(entry.product_name) {
                Some(found) => println!(
                    "{}: installed {} at {}, running: {}",
                    entry.id,
                    found.version,
                    found.exe.display(),
                    process::is_running(&processes, &found.exe)
                ),
                None => println!("{}: not installed", entry.id),
            }
        }
    }

    /// Finds the running dev hub's own main window (needs `tauri dev`
    /// running). Read-only: nothing is focused. cargo test finds_ -- --ignored
    #[test]
    #[ignore]
    fn finds_the_dev_hubs_window() {
        let exe = std::env::current_dir().unwrap().join(r"target\debug\lunamere.exe");
        let pids = process::pids_of(&process::snapshot(), &exe);
        assert!(!pids.is_empty(), "the dev hub isn't running");
        let hwnd = window::main_window(&pids).expect("no main window found");
        println!("dev hub pids {pids:?}, main window {hwnd:?}");
    }
}

/// Brings a running app's window to the front. Never starts a second copy:
/// neither app is single-instance, so that would open another one.
#[tauri::command]
pub fn focus_app(id: String) -> Result<(), String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    let name = entry.product_name;
    let found = detect::installed(name).ok_or_else(|| format!("{name} isn't installed."))?;
    let pids = process::pids_of(&process::snapshot(), &found.exe);
    if pids.is_empty() {
        return Err(format!("{name} isn't open any more."));
    }
    // Still starting up, or only showing a hidden window: nothing to show yet.
    let hwnd = window::main_window(&pids).ok_or_else(|| format!("{name} is open but has no window to show yet."))?;
    if window::focus(hwnd) {
        Ok(())
    } else {
        Err(format!("Windows didn't let the hub bring {name} to the front. Its taskbar button may be flashing."))
    }
}

/// Removes an app with its own uninstaller, silently. Its documents and
/// settings are kept: Tauri's uninstaller only deletes app data when you tick
/// its checkbox, which a silent run never shows.
#[tauri::command]
pub async fn uninstall_app(app: AppHandle, id: String, delete_data: bool) -> Result<(), String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    let name = entry.product_name;
    let Some(found) = detect::installed(name) else {
        return Ok(());
    };
    // A silent uninstall force-closes the app if it's open, losing unsaved
    // work. Refuse instead, even if the menu item was clicked before it opened.
    if process::is_running(&process::snapshot(), &found.exe) {
        return Err(format!("{name} is open. Close it first, so nothing unsaved is lost."));
    }
    let uninstaller = found.uninstaller.ok_or_else(|| format!("{name}'s uninstaller is missing. Remove it from Windows Settings > Apps instead."))?;
    let dir = uninstaller.parent().map(|d| d.to_path_buf()).ok_or("Its install folder is unknown.")?;
    {
        let state = app.state::<AppsState>();
        let mut busy = state.busy.lock().unwrap();
        if busy.contains_key(entry.id) {
            return Ok(());
        }
        busy.insert(entry.id, Busy::Uninstalling);
    }
    refresh(&app);

    // As Tauri's own installer does when it removes an old version: run the
    // uninstaller in place (`_?=`) so it can be waited for, then delete it and
    // the folder, if that's now empty. NSIS needs `_?=` last and unquoted, even
    // with spaces in the path, so it goes in raw.
    let run = {
        let (uninstaller, dir) = (uninstaller.clone(), dir.clone());
        tauri::async_runtime::spawn_blocking(move || {
            std::process::Command::new(&uninstaller)
                .arg("/S")
                .raw_arg(format!("_?={}", dir.display()))
                .status()
        })
    };
    let result = match run.await {
        Ok(Ok(status)) if status.success() => {
            let _ = std::fs::remove_file(&uninstaller);
            let _ = std::fs::remove_dir(&dir);
            Ok(())
        }
        Ok(Ok(status)) => Err(format!("{name} wasn't uninstalled: its uninstaller stopped with code {}.", status.code().unwrap_or(-1))),
        Ok(Err(e)) => Err(format!("{name}'s uninstaller didn't start: {e}")),
        Err(e) => Err(e.to_string()),
    };
    // Its data only once the app itself is gone, and only if you asked.
    let result = match result {
        Ok(()) if delete_data => {
            let app2 = app.clone();
            tauri::async_runtime::spawn_blocking(move || data::delete(&app2, entry, false))
                .await
                .map_err(|e| e.to_string())
                .and_then(|r| r.map(|_| ()))
                .map_err(|e| format!("{name} was uninstalled, but not all of its data went. {e}"))
        }
        other => other,
    };
    set_busy(&app, entry.id, None);
    result
}

/// What the app keeps in AppData, with sizes.
#[tauri::command]
pub async fn data_report(app: AppHandle, id: String) -> Result<data::Report, String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    tauri::async_runtime::spawn_blocking(move || data::report(&app, entry)).await.map_err(|e| e.to_string())
}

/// Deletes the app's caches; returns bytes freed.
#[tauri::command]
pub async fn clear_cache(app: AppHandle, id: String) -> Result<u64, String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    tauri::async_runtime::spawn_blocking(move || data::clear_cache(&app, entry)).await.map_err(|e| e.to_string())?
}

/// Removes the app's data (or, with `legacy`, what earlier versions left):
/// caches outright, the rest to the Recycle Bin. Returns bytes freed.
#[tauri::command]
pub async fn delete_data(app: AppHandle, id: String, legacy: bool) -> Result<u64, String> {
    let entry = catalog::find(&id).ok_or("The hub doesn't know that app.")?;
    let busy = app.state::<AppsState>().busy.lock().unwrap().contains_key(entry.id);
    if busy {
        return Err(format!("{} is busy installing or uninstalling. Try again when it's done.", entry.product_name));
    }
    tauri::async_runtime::spawn_blocking(move || data::delete(&app, entry, legacy)).await.map_err(|e| e.to_string())?
}

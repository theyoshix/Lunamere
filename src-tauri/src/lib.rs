mod apps;
mod hub_update;
mod settings;
mod tray;
mod webview;

use settings::{CloseBehavior, Motion, Packing, Settings, SettingsState};
use std::{
    sync::{Mutex, atomic::Ordering},
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_window_state::StateFlags;

#[tauri::command]
fn get_settings(state: State<SettingsState>) -> Settings {
    state.0.lock().map(|s| s.clone()).unwrap_or_default()
}

/// Applies a change, saves it, and tells every window (the hub and the tray menu).
fn update(app: &AppHandle, state: &SettingsState, change: impl FnOnce(&mut Settings)) -> Result<Settings, String> {
    let updated = {
        let mut s = state.0.lock().map_err(|e| e.to_string())?;
        change(&mut s);
        s.clone()
    };
    settings::save(app, &updated)?;
    let _ = app.emit("settings-changed", &updated);
    Ok(updated)
}

#[tauri::command]
fn set_close_behavior(app: AppHandle, state: State<SettingsState>, behavior: CloseBehavior) -> Result<Settings, String> {
    let updated = update(&app, &state, |s| s.close_behavior = Some(behavior))?;
    tray::sync(&app, updated.close_behavior);
    Ok(updated)
}

#[tauri::command]
fn set_motion(app: AppHandle, state: State<SettingsState>, motion: Motion) -> Result<Settings, String> {
    update(&app, &state, |s| s.motion = motion)
}

#[tauri::command]
fn set_packing(app: AppHandle, state: State<SettingsState>, packing: Packing) -> Result<Settings, String> {
    update(&app, &state, |s| s.packing = packing)
}

/// Saves the library apps install into; `None` is the default.
pub(crate) fn remember_install_dir(app: &AppHandle, dir: Option<String>) {
    let state = app.state::<SettingsState>();
    let _ = update(app, &state, |s| s.install_dir = dir);
}

/// The custom X button: the same path as Alt+F4.
#[tauri::command]
fn close_main(app: AppHandle) {
    close(&app);
}

#[tauri::command]
fn show_main(app: AppHandle) {
    tray::show_main(&app);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

/// Hides to the tray or quits, by the setting. Quitting must be explicit: the
/// hidden tray-menu window would otherwise keep the process alive.
fn close(app: &AppHandle) {
    if settings::close_behavior(app) == Some(CloseBehavior::Tray) {
        for label in ["tray-menu", "main"] {
            if let Some(w) = app.get_webview_window(label) {
                webview::set_shown(&w, false);
                let _ = w.hide();
            }
        }
    } else {
        app.exit(0);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // First, so a second launch focuses this hub before anything else starts.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| tray::show_main(app)))
        // Used from Rust only (apps::open_releases); the page has no opener permissions.
        .plugin(tauri_plugin_opener::init())
        // Rust only too (apps::pick_library).
        .plugin(tauri_plugin_dialog::init())
        // Rust only too (hub_update). Every update must carry Lunamere's signature.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_denylist(&["tray-menu"])
                // The page shows the window itself once it has painted.
                .with_state_flags(StateFlags::all() & !StateFlags::VISIBLE)
                .build(),
        )
        .setup(|app| {
            let handle = app.handle().clone();
            let loaded = settings::load(&handle);
            tray::sync(&handle, loaded.close_behavior);
            app.manage(SettingsState(Mutex::new(loaded)));
            app.manage(apps::load(&handle));
            apps::watch(handle.clone());
            apps::updates::watch(handle.clone());
            apps::temp_installers::clear_old();
            app.manage(hub_update::HubUpdateState::default());
            hub_update::watch(handle.clone());

            for label in ["main", "tray-menu"] {
                if let Some(w) = app.get_webview_window(label) {
                    webview::harden(&w);
                }
            }

            // The main window starts hidden so its first frame is already themed.
            // If the page never shows it (a crash before mount), show it anyway.
            thread::spawn(move || {
                thread::sleep(Duration::from_secs(4));
                if !tray::SHOWN.load(Ordering::Relaxed) {
                    tray::show_main(&handle);
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| match (window.label(), event) {
            ("main", WindowEvent::CloseRequested { api, .. }) => {
                api.prevent_close();
                close(window.app_handle());
            }
            ("tray-menu", WindowEvent::Focused(false)) => {
                if let Some(w) = window.app_handle().get_webview_window("tray-menu") {
                    webview::set_shown(&w, false);
                }
                let _ = window.hide();
            }
            // Opened, restored, or back from the tray.
            ("main", WindowEvent::Focused(true)) => {
                hub_update::window_focused();
                apps::updates::window_focused();
            }
            // Minimising and restoring arrive as resizes.
            ("main", WindowEvent::Resized(_)) => {
                if let Some(w) = window.app_handle().get_webview_window("main") {
                    webview::sync_minimised(&w);
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            set_close_behavior,
            set_motion,
            set_packing,
            close_main,
            show_main,
            quit_app,
            apps::list_apps,
            apps::launch_app,
            apps::install_app,
            apps::update_app,
            apps::uninstall_app,
            apps::focus_app,
            apps::cancel_install,
            apps::open_releases,
            apps::install_plan,
            apps::pick_library,
            apps::data_report,
            apps::clear_cache,
            apps::delete_data,
            hub_update::hub_update,
            hub_update::install_hub_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running the hub");
}

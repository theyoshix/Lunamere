//! The tray icon, which exists only while the close behavior is `Tray`.
//!
//! Its menu is not the native one: right-click opens the frameless
//! `tray-menu` window, styled like the rest of the hub.

use crate::settings::CloseBehavior;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    AppHandle, Manager, PhysicalPosition,
    image::Image,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

const ID: &str = "hub";
const TRAY_ICON: &[u8] = include_bytes!("../icons/tray.png");

/// Set once the main window has been shown, by the page or the startup fallback.
pub static SHOWN: AtomicBool = AtomicBool::new(false);

/// Adds or removes the tray icon to match the setting.
pub fn sync(app: &AppHandle, behavior: Option<CloseBehavior>) {
    if behavior == Some(CloseBehavior::Tray) {
        if app.tray_by_id(ID).is_none() {
            let _ = build(app);
        }
    } else {
        let _ = app.remove_tray_by_id(ID);
    }
}

fn build(app: &AppHandle) -> tauri::Result<()> {
    let mut tray = TrayIconBuilder::with_id(ID).on_tray_icon_event(|tray, event| {
        if let TrayIconEvent::Click { button, button_state: MouseButtonState::Up, position, .. } = event {
            match button {
                MouseButton::Left => show_main(tray.app_handle()),
                MouseButton::Right => open_menu(tray.app_handle(), position),
                _ => {}
            }
        }
    });
    // Its own icon: the plain moon (scripts/tray-icon.svg). The app icon's
    // cat ears blur into a spiky shape at tray size.
    match Image::from_bytes(TRAY_ICON) {
        Ok(icon) => tray = tray.icon(icon),
        Err(_) => {
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
        }
    }
    tray.build(app)?;
    Ok(())
}

/// Brings the hub back from the tray, minimised or behind other windows.
pub fn show_main(app: &AppHandle) {
    if let Some(menu) = app.get_webview_window("tray-menu") {
        crate::webview::set_shown(&menu, false);
        let _ = menu.hide();
    }
    if let Some(w) = app.get_webview_window("main") {
        SHOWN.store(true, Ordering::Relaxed);
        crate::webview::set_shown(&w, true);
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Opens the custom menu with its bottom-right corner at the cursor, kept inside
/// the work area so it never lands under the taskbar or off screen.
fn open_menu(app: &AppHandle, at: PhysicalPosition<f64>) {
    let Some(menu) = app.get_webview_window("tray-menu") else { return };
    let Ok(size) = menu.outer_size() else { return };
    let (w, h) = (size.width as i32, size.height as i32);
    let mut x = at.x as i32 - w;
    let mut y = at.y as i32 - h;
    if let Ok(Some(monitor)) = app.monitor_from_point(at.x, at.y) {
        let area = monitor.work_area();
        let (left, top) = (area.position.x, area.position.y);
        let (right, bottom) = (left + area.size.width as i32, top + area.size.height as i32);
        x = x.clamp(left, (right - w).max(left));
        y = y.clamp(top, (bottom - h).max(top));
    }
    let _ = menu.set_position(PhysicalPosition::new(x, y));
    crate::webview::set_shown(&menu, true);
    let _ = menu.show();
    let _ = menu.set_focus();
}

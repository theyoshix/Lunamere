//! Turns off WebView2's browser behaviour, so nothing native shows through the
//! hub's own UI: the link status bar, zoom, autofill, swipe navigation, and in
//! release builds the stock context menu and browser keys (reload, print, find,
//! zoom). Editing keys (copy, paste, undo, select all) keep working.
//!
//! Debug builds keep the context menu and browser keys, for Inspect and reload.
//! The page also blocks these itself (src/lib/noBrowserDefaults.ts) as a backstop.

#[cfg(windows)]
pub fn harden(window: &tauri::WebviewWindow) {
    let release = !cfg!(debug_assertions);
    let _ = window.with_webview(move |webview| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        use windows_core::Interface;

        let Ok(core) = webview.controller().CoreWebView2() else { return };
        let Ok(settings) = core.Settings() else { return };
        let _ = settings.SetIsStatusBarEnabled(false);
        let _ = settings.SetIsZoomControlEnabled(false);
        if release {
            let _ = settings.SetAreDefaultContextMenusEnabled(false);
            if let Ok(s3) = settings.cast::<ICoreWebView2Settings3>() {
                let _ = s3.SetAreBrowserAcceleratorKeysEnabled(false);
            }
        }
        if let Ok(s4) = settings.cast::<ICoreWebView2Settings4>() {
            let _ = s4.SetIsGeneralAutofillEnabled(false);
            let _ = s4.SetIsPasswordAutosaveEnabled(false);
        }
        if let Ok(s5) = settings.cast::<ICoreWebView2Settings5>() {
            let _ = s5.SetIsPinchZoomEnabled(false);
        }
        if let Ok(s6) = settings.cast::<ICoreWebView2Settings6>() {
            let _ = s6.SetIsSwipeNavigationEnabled(false);
        }
    });
}

#[cfg(not(windows))]
pub fn harden(_window: &tauri::WebviewWindow) {}

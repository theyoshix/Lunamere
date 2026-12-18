// The page's half of "no browser chrome". Release builds also turn these off in
// WebView2 itself (src-tauri/src/webview.rs); this covers debug builds and
// anything WebView2 lets through.

const BLOCKED_KEYS = new Set(['f', 'p', 'r', 'g', 'j', 'u', 's', 'o', 'n', 't', 'w', '=', '+', '-', '0'])

export function installNoBrowserDefaults() {
  // The stock context menu. Our own menus open from their own handlers.
  window.addEventListener('contextmenu', (e) => e.preventDefault())

  // Browser keys: find, print, reload, zoom, view source, save, open, new window/tab.
  // Reload is kept in dev, where it's useful.
  window.addEventListener(
    'keydown',
    (e) => {
      const mod = e.ctrlKey || e.metaKey
      if (e.key === 'F5' || e.key === 'F3' || e.key === 'F7' || e.key === 'F12') {
        if (!(import.meta.env.DEV && (e.key === 'F5' || e.key === 'F12'))) e.preventDefault()
        return
      }
      if (mod && BLOCKED_KEYS.has(e.key.toLowerCase())) {
        if (!(import.meta.env.DEV && e.key.toLowerCase() === 'r')) e.preventDefault()
      }
    },
    { capture: true },
  )

  // Ctrl+wheel zoom.
  window.addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false })

  // The translucent drag ghost: tiles use their own pointer-driven drag.
  window.addEventListener('dragstart', (e) => e.preventDefault())

  // Files dropped onto the window would otherwise navigate to them.
  window.addEventListener('dragover', (e) => e.preventDefault())
  window.addEventListener('drop', (e) => e.preventDefault())

  // Pause animation while hidden (tray, minimised). See base.css.
  const sync = () => document.documentElement.toggleAttribute('data-hidden', document.hidden)
  document.addEventListener('visibilitychange', sync)
  sync()
}

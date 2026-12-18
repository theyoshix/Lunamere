// The hub's settings, kept in step across windows: every change is broadcast
// by the backend, so the tray menu follows a change made in the hub.
import { listen } from '@tauri-apps/api/event'
import { useEffect, useState } from 'react'
import { SETTINGS_CHANGED, getSettings, type Settings } from './native'

export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    void getSettings().then(setSettings)
    const unlisten = listen<Settings>(SETTINGS_CHANGED, (e) => setSettings(e.payload))
    return () => void unlisten.then((f) => f())
  }, [])

  return settings
}

/** Whether Windows itself asks for reduced motion ("Animation effects" off). */
export function useSystemReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduced, setReduced] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const on = () => setReduced(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return reduced
}

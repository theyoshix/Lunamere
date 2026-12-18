// Dev builds only: Ctrl+Shift+B crashes the board, Ctrl+Shift+K crashes the
// whole hub (title bar included), so each crash screen can be checked.
// Release builds never throw from here.
import { useEffect, useState } from 'react'

type Target = 'board' | 'app'
const KEYS: Record<string, Target> = { b: 'board', k: 'app' }

export function useDevCrash(target: Target) {
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && KEYS[e.key.toLowerCase()] === target) {
        e.preventDefault()
        setArmed(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [target])

  // The boundary unmounts this component to show its fallback, so "Try again"
  // mounts it fresh, with `armed` false again.
  if (armed) {
    throw new Error(`Test crash (${target}), from Ctrl+Shift+${target === 'board' ? 'B' : 'K'}`)
  }
}

/**
 * Dev builds only: Ctrl+Shift+E throws from a timer and Ctrl+Shift+U rejects
 * a promise, the two kinds of error the toasts (ui/ErrorToasts.tsx) catch.
 */
export function installDevErrorKeys() {
  if (!import.meta.env.DEV) return
  window.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || !e.shiftKey) return
    const key = e.key.toLowerCase()
    if (key === 'e') {
      e.preventDefault()
      setTimeout(() => {
        throw new Error('Test error from a timer (Ctrl+Shift+E)')
      })
    } else if (key === 'u') {
      e.preventDefault()
      void Promise.reject('Test rejection, as a Tauri command would send it (Ctrl+Shift+U)')
    }
  })
}

// The second net, for errors error boundaries never see: thrown in click
// handlers, timers and promises (every `void invoke(...)` in the hub). They
// land here and show as toasts (ui/ErrorToasts.tsx) instead of vanishing into
// the console.
//
// Code that catches an error it can't handle itself should call reportError
// rather than swallowing it.

import { useSyncExternalStore } from 'react'

export interface ReportedError {
  id: number
  /** Short, for the toast: "Couldn't save settings". */
  title: string
  /** The error's own message. */
  message: string
  /** Everything, for Copy details. */
  details: string
  /** How many times this same error has happened while shown. */
  count: number
}

const MAX_SHOWN = 4

let errors: ReportedError[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Errors, strings (Tauri commands reject with strings) and anything else, made readable. */
export function describe(thrown: unknown): { message: string; details: string } {
  if (thrown instanceof Error) return { message: thrown.message || thrown.name, details: `${thrown.name}: ${thrown.message}\n\n${thrown.stack ?? ''}` }
  if (typeof thrown === 'string') return { message: thrown, details: thrown }
  try {
    const json = JSON.stringify(thrown)
    return { message: json, details: json }
  } catch {
    return { message: String(thrown), details: String(thrown) }
  }
}

export function reportError(thrown: unknown, title = 'Something went wrong') {
  console.error(`[${title}]`, thrown)
  showError({ title, ...describe(thrown) })
}

/** An error already described elsewhere: the tray menu's, forwarded to the hub. */
export interface DescribedError {
  title: string
  message: string
  details: string
}
/** Sent by the tray menu window to the hub. */
export const TRAY_ERROR = 'tray-error'

export function showError({ title, message, details }: DescribedError) {
  // The same error again while it's still shown: count it, don't stack it.
  const same = errors.find((e) => e.title === title && e.message === message)
  if (same) {
    errors = errors.map((e) => (e === same ? { ...e, count: e.count + 1 } : e))
  } else {
    errors = [...errors, { id: nextId++, title, message, details, count: 1 }].slice(-MAX_SHOWN)
  }
  emit()
}

export function dismissError(id: number) {
  errors = errors.filter((e) => e.id !== id)
  emit()
}

export function useReportedErrors() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => errors,
  )
}

/** Browser noise that isn't a fault in the hub. */
const IGNORED = [/ResizeObserver loop/i]

/**
 * Catches uncaught errors and unhandled promise rejections. `onError` decides
 * where they go: the hub shows them, the tray menu forwards them to the hub.
 */
export function installGlobalErrorHandlers(onError: (thrown: unknown, title: string) => void = reportError) {
  window.addEventListener('error', (e) => {
    const thrown = e.error ?? e.message
    if (IGNORED.some((re) => re.test(String(e.message)))) return
    e.preventDefault()
    onError(thrown, 'Something went wrong')
  })
  window.addEventListener('unhandledrejection', (e) => {
    e.preventDefault()
    onError(e.reason, 'An action failed')
  })
}

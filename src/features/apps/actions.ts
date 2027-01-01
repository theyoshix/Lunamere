// What clicking a card does: install the app, launch it, or switch to it
// if it's already open. Installing goes through a dialog first
// (InstallDialog: where, how big), and uninstalling through a confirmation
// (UninstallConfirm). The backend does
// the work and reports each step as an app-status event (see sync.ts).
import type { AppEntry } from '@/features/tiles/apps'
import { reportError } from '@/lib/errors'
import { cancelInstall, focusApp, installApp, launchApp, openReleases as openReleasesPage, uninstallApp, updateApp } from '@/lib/native'
import { useSyncExternalStore } from 'react'
import { getStatus } from './status'

export async function primaryAction(app: AppEntry) {
  const status = getStatus(app.id)
  try {
    if (status.kind === 'notInstalled') requestInstall(app)
    else if (status.kind === 'installed') await launchApp(app.id)
    else if (status.kind === 'running') await focusApp(app.id)
  } catch (e) {
    const verb = status.kind === 'notInstalled' ? 'install' : status.kind === 'running' ? 'switch to' : 'launch'
    reportError(e, `Couldn't ${verb} ${app.name}`)
  }
}

/** Installs the newer version the hub found. The app has to be closed. */
export async function updateAppOf(app: AppEntry) {
  try {
    await updateApp(app.id)
  } catch (e) {
    reportError(e, `Couldn't update ${app.name}`)
  }
}

/** Stops a download. Once the installer runs it's too late, and this says why. */
export async function cancelInstallOf(app: AppEntry) {
  try {
    await cancelInstall(app.id)
  } catch (e) {
    reportError(e, `Couldn't stop ${app.name}'s download`)
  }
}

export async function openReleases(app: AppEntry) {
  try {
    await openReleasesPage(app.id)
  } catch (e) {
    reportError(e, `Couldn't open ${app.name} on GitHub`)
  }
}

// The apps waiting for the install dialog, the uninstall confirmation, or
// the storage dialog.
let pending: AppEntry | null = null
let pendingStorage: AppEntry | null = null
let pendingInstall: AppEntry | null = null
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l))

export function requestInstall(app: AppEntry) {
  pendingInstall = app
  changed()
}

export function cancelInstallDialog() {
  pendingInstall = null
  changed()
}

export async function confirmInstall(library: string, shortcuts: boolean) {
  const app = pendingInstall
  pendingInstall = null
  changed()
  if (!app) return
  try {
    await installApp(app.id, library, shortcuts)
  } catch (e) {
    reportError(e, `Couldn't install ${app.name}`)
  }
}

export function openStorage(app: AppEntry) {
  pendingStorage = app
  changed()
}

export function closeStorage() {
  pendingStorage = null
  changed()
}

export function usePendingStorage() {
  return useSyncExternalStore(subscribe, () => pendingStorage)
}

export function usePendingInstall() {
  return useSyncExternalStore(subscribe, () => pendingInstall)
}

export function requestUninstall(app: AppEntry) {
  pending = app
  changed()
}

export function cancelUninstall() {
  pending = null
  changed()
}

export async function confirmUninstall(deleteData: boolean) {
  const app = pending
  pending = null
  changed()
  if (!app) return
  try {
    await uninstallApp(app.id, deleteData)
  } catch (e) {
    reportError(e, `Couldn't uninstall ${app.name}`)
  }
}

export function usePendingUninstall() {
  return useSyncExternalStore(subscribe, () => pending)
}

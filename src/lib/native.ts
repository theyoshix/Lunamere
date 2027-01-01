// The hub's Rust commands (src-tauri/src/lib.rs), typed.
import { invoke } from '@tauri-apps/api/core'
import type { AppStatus } from '@/features/apps/status'

export type CloseBehavior = 'tray' | 'quit'
/** 'system' follows Windows' "Animation effects" setting. */
export type Motion = 'system' | 'full' | 'reduced'
/** See src/features/tiles/layout.ts. */
export type Packing = 'ordered' | 'fill'

export interface Settings {
  /** null until chosen on first launch. */
  closeBehavior: CloseBehavior | null
  motion: Motion
  packing: Packing
  /** The library apps install into; null is the default (%LOCALAPPDATA%). */
  installDir: string | null
}

export const getSettings = () => invoke<Settings>('get_settings')
export const setCloseBehavior = (behavior: CloseBehavior) => invoke<Settings>('set_close_behavior', { behavior })
/** The X button: hides to the tray or quits, by the setting. */
export const setMotion = (motion: Motion) => invoke<Settings>('set_motion', { motion })
export const setPacking = (packing: Packing) => invoke<Settings>('set_packing', { packing })
/** Sent to every window after any setting changes. */
export const SETTINGS_CHANGED = 'settings-changed'
export const closeMain = () => invoke<void>('close_main')
export const showMain = () => invoke<void>('show_main')
export const quitApp = () => invoke<void>('quit_app')

// Apps (src-tauri/src/apps). Install and launch reject with a readable message.
export const APP_STATUS = 'app-status'
export interface AppStatusEvent {
  id: string
  status: AppStatus
}
export const listApps = () => invoke<AppStatusEvent[]>('list_apps')
/** Where an install would go and what it costs, before anything downloads. */
export interface InstallPlan {
  version: string
  downloadBytes: number | null
  /** The library folder; the app goes in its own subfolder (`target`). */
  library: string
  target: string
  isDefault: boolean
  freeBytes: number | null
  /** Why apps can't go there, in plain words; null if they can. */
  problem: string | null
}
/** Without a library, the saved one; with `useDefault`, Windows' default. */
export const installPlan = (id: string, library?: string, useDefault = false) =>
  invoke<InstallPlan>('install_plan', { id, library: library ?? null, useDefault })
/** Windows' folder picker; null if you close it. */
export const pickLibrary = (start?: string) => invoke<string | null>('pick_library', { start: start ?? null })
export const installApp = (id: string, library: string, shortcuts: boolean) => invoke<void>('install_app', { id, library, shortcuts })
/** Updates an app that has no updater of its own. */
export const updateApp = (id: string) => invoke<void>('update_app', { id })
export const launchApp = (id: string) => invoke<void>('launch_app', { id })
export const focusApp = (id: string) => invoke<void>('focus_app', { id })
export const cancelInstall = (id: string) => invoke<void>('cancel_install', { id })
export const openReleases = (id: string) => invoke<void>('open_releases', { id })
/** Uninstalls; with `deleteData`, its data goes too (see dataReport). */
export const uninstallApp = (id: string, deleteData: boolean) => invoke<void>('uninstall_app', { id, deleteData })

/** One of an app's folders in AppData. */
export interface DataFolder {
  path: string
  label: string
  /** Holds things you made: unsaved buffers, scratchpads. */
  hasContent: boolean
  /** Left by an earlier version; the app no longer uses it. */
  legacy: boolean
  bytes: number
  /** Of `bytes`, how much is cache. */
  cacheBytes: number
}
export interface DataReport {
  folders: DataFolder[]
  /** The app is open: nothing can be cleared. */
  running: boolean
  /** The app's old name, while the app it replaced is still installed or open: the legacy folders are in use. */
  legacyInUse: string | null
}
export const dataReport = (id: string) => invoke<DataReport>('data_report', { id })
/** Returns bytes freed. */
export const clearCache = (id: string) => invoke<number>('clear_cache', { id })
/** Caches deleted, the rest to the Recycle Bin. `legacy`: earlier versions' folders. Returns bytes freed. */
export const deleteData = (id: string, legacy: boolean) => invoke<number>('delete_data', { id, legacy })

// The hub's own updates (src-tauri/src/hub_update.rs).
export const HUB_UPDATE_READY = 'hub-update-ready'
export interface HubUpdate {
  version: string
  notes: string | null
}
export const hubUpdate = () => invoke<HubUpdate | null>('hub_update')
export const installHubUpdate = () => invoke<void>('install_hub_update')

// The hub's Rust commands (src-tauri/src/lib.rs), typed.
import { invoke } from '@tauri-apps/api/core'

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

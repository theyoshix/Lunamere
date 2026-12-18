// What clicking a card does: install it, or launch it. Dev builds run a
// simulation; release builds do nothing until the real installer and
// launcher exist.
import type { AppEntry } from '@/features/tiles/apps'
import { getStatus } from './status'

export async function primaryAction(app: AppEntry) {
  if (!import.meta.env.DEV) return
  const { simulateInstall, simulateLaunch } = await import('./simulate')
  const status = getStatus(app.id)
  if (status.kind === 'notInstalled') simulateInstall(app)
  else if (status.kind === 'installed') simulateLaunch(app)
}

/** The label for the card's main action in its current state, or null when it has none. */
export function primaryLabel(app: AppEntry): string | null {
  const status = getStatus(app.id)
  if (status.kind === 'notInstalled') return `Install ${app.name}`
  if (status.kind === 'installed') return `Launch ${app.name}`
  return null
}

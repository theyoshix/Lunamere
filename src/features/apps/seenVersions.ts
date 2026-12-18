// The version of each app the hub last showed you, so a card can say when an
// app has updated itself since (the apps run their own updaters, so the hub
// only finds out by seeing a new version). Kept in the hub's own storage.

const KEY = 'lunamere:seenVersions'

function read(): Record<string, string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return v && typeof v === 'object' ? (v as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function seenVersion(id: string): string | null {
  return read()[id] ?? null
}

/** Remember this version as seen; null forgets the app (it was uninstalled). */
export function markSeen(id: string, version: string | null) {
  const all = read()
  if (version === null) delete all[id]
  else all[id] = version
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // Storage full or blocked: the card just won't announce the next update.
  }
}

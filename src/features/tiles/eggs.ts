// Which cards have their easter-egg picture up (apps.ts, `egg`), kept in the
// hub's own storage: she stays as the last turn of the card left her.

const KEY = 'lunamere:eggs'

function read(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

export const hasEgg = (id: string) => read().includes(id)

/** An even chance either way, remembered. */
export function rollEgg(id: string): boolean {
  const egg = Math.random() < 0.5
  const others = read().filter((other) => other !== id)
  try {
    localStorage.setItem(KEY, JSON.stringify(egg ? [...others, id] : others))
  } catch {
    // Storage full or blocked: she'll be back to the usual picture next time.
  }
  return egg
}

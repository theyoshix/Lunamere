// The four-tile mark (also the app icon: scripts/icon.svg), drawn in the skin's accents.
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="2" y="2" width="11" height="11" rx="2.4" fill="var(--accent)" />
      <rect x="15" y="2" width="7" height="7" rx="1.8" fill="var(--accent-2)" />
      <rect x="15" y="11" width="7" height="11" rx="1.8" fill="var(--accent-3)" />
      <rect x="2" y="15" width="11" height="7" rx="1.8" fill="var(--ok)" />
    </svg>
  )
}

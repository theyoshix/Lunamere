// Lunamere's mark: a crescent moon wearing Lunaris's cat ears. The same shape
// as the app icon (scripts/icon.svg), without its tile, so it fills the space.
import { useId } from 'react'

export function Logo({ size = 20 }: { size?: number }) {
  // Gradient and mask ids must be unique on the page: there can be several logos.
  const id = 'logo' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const moon = `${id}moon`
  const shadow = `${id}shadow`
  return (
    <svg width={size} height={size} viewBox="13 8.5 38 45" aria-hidden>
      <defs>
        <linearGradient id={moon} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c9bcff" />
        </linearGradient>
        <mask id={shadow}>
          <rect width="64" height="64" fill="#fff" />
          <circle cx="38.5" cy="40" r="14" fill="#000" />
        </mask>
      </defs>
      <g fill={`url(#${moon})`} mask={`url(#${shadow})`}>
        <circle cx="32" cy="35" r="17" />
        <path d="M17 29 Q15.5 18 17.5 10 Q24 14 29.5 19.5 Z" />
        <path d="M47 29 Q48.5 18 46.5 10 Q40 14 34.5 19.5 Z" />
      </g>
    </svg>
  )
}

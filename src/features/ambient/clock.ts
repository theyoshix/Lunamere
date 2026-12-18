// A clock for animations that only moves while they're being drawn.
//
// The wall clock keeps running while the window is hidden or alt-tabbed, so
// an animation timed by it jumps on return. This one advances by each frame's
// time, capped, and stops when frames stop: coming back, everything carries
// on from where it was.

/** The most one frame may advance, so a long stall reads as a short pause. */
const MAX_STEP_S = 1 / 15

export interface Clock {
  /** Seconds this clock has run. */
  readonly now: number
  /** Advance to this frame (rAF's timestamp); returns the step in seconds. */
  tick(frameMs: number): number
  /** Forget the last frame, so the next tick after a pause counts as one short step. */
  pause(): void
}

export function createClock(): Clock {
  let now = 0
  let last: number | null = null
  return {
    get now() {
      return now
    },
    tick(frameMs) {
      const step = last === null ? 0 : Math.min(MAX_STEP_S, Math.max(0, (frameMs - last) / 1000))
      last = frameMs
      now += step
      return step
    },
    pause() {
      last = null
    },
  }
}

/** Whether the hub is set to, or follows a system set to, reduced motion. */
export function reducedMotion() {
  const mode = document.documentElement.dataset.motion
  return mode === 'reduced' || (mode === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches)
}

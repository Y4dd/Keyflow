// The Song view's A/B loop (P5-T2), pure: a region in seconds made from a drag or from the playhead,
// snapped to a grid when one exists (P5-T4's beats), and where playback goes when it reaches the end.

export interface Loop {
  start: number
  end: number
}

/** The shortest loop, s: shorter than this is a click, not a loop. */
export const LOOP_MIN = 0.5

/** A loop between two times in either order, inside a song `duration` s long; null if too short. */
export function loopFrom(a: number, b: number, duration: number): Loop | null {
  const start = Math.max(0, Math.min(a, b))
  const end = Math.min(duration, Math.max(a, b))
  return end - start >= LOOP_MIN ? { start, end } : null
}

/**
 * One end of the loop set at `time` (the keyboard's way in). The other end stays if it still makes
 * a loop, else it goes to the song's edge.
 */
export function setEdge(
  loop: Loop | null,
  edge: 'start' | 'end',
  time: number,
  duration: number,
): Loop | null {
  if (edge === 'start') {
    const end = loop && loop.end - time >= LOOP_MIN ? loop.end : duration
    return loopFrom(time, end, duration)
  }
  const start = loop && time - loop.start >= LOOP_MIN ? loop.start : 0
  return loopFrom(start, time, duration)
}

/** The grid time nearest `time` if it is within `within` s, else `time`. */
export function snap(time: number, grid: readonly number[], within: number): number {
  let best = time
  let gap = within
  for (const t of grid) {
    const d = Math.abs(t - time)
    if (d <= gap) {
      best = t
      gap = d
    }
  }
  return best
}

/** Where the playhead goes now: the loop's start once it reaches the end (or a seek passed it). */
export const loopBack = (time: number, loop: Loop | null): number | null =>
  loop && time >= loop.end ? loop.start : null

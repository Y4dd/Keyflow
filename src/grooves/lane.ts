// The chord-along view's lane (P3-T1): where a run stands in its chords. Pure: no DOM, no Tone.
// It reads one loop of ChordSpans (spansOf: contiguous groove ticks from 0), so a groove and a
// `prog:` item (P3-T11) feed it alike.

import type { ChordSpan } from '../analysis/comping.ts'
import { PPQ } from './groove.ts'

export interface LaneAt {
  /** The span sounding (an index into the loop); null in the count-in or after the last loop. */
  now: number | null
  /** The span that comes next; null when none will. */
  next: number | null
  /** Whole beats, rounded up, until `next` starts: 4 on the first beat of a 4-beat chord. */
  beats: number
}

/** The lane at groove ticks `tick` (negative in the count-in) over one loop of spans. */
export function laneAt(spans: readonly ChordSpan[], tick: number, loop: boolean): LaneAt {
  if (tick < 0) return { now: null, next: 0, beats: Math.ceil(-tick / PPQ) }
  const length = spans.at(-1)!.end
  const t = loop ? tick % length : tick
  const now = spans.findIndex((s) => t < s.end)
  if (now < 0) return { now: null, next: null, beats: 0 }
  const next = now + 1 < spans.length ? now + 1 : loop ? 0 : null
  return { now, next, beats: Math.ceil((spans[now]!.end - t) / PPQ) }
}

/** The spans overlapping groove ticks [from, to), at their place in the run, from tick 0. */
export function laneBlocks(spans: readonly ChordSpan[], from: number, to: number, loop: boolean) {
  const length = spans.at(-1)!.end
  const blocks: { index: number; start: number; end: number }[] = []
  const last = loop ? Math.floor(to / length) : 0
  for (let k = Math.max(0, Math.floor(from / length)); k <= last; k++)
    for (const [index, s] of spans.entries()) {
      const start = s.start + k * length
      const end = s.end + k * length
      if (end > from && start < to) blocks.push({ index, start, end })
    }
  return blocks
}

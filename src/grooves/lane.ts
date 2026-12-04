// The chord-along view's lane (P3-T1): where a run stands in its chords. Pure: no DOM, no Tone.
// It reads one loop of ChordSpans (spansOf: contiguous groove ticks from 0), so a groove and a
// `prog:` item (P3-T11) feed it alike.

import {
  COMPING,
  patternOnsets,
  type ChordSpan,
  type Onset,
  type RhythmPattern,
} from '../analysis/comping.ts'
import { PPQ } from './groove.ts'

export interface LaneAt {
  /** The span sounding (an index into the loop); null in the count-in. */
  now: number | null
  /** The span that comes next; null when none will. */
  next: number | null
  /** Whole beats, rounded up, until `next` starts: 4 on the first beat of a 4-beat chord. */
  beats: number
}

/**
 * The lane at groove ticks `tick` (negative in the count-in) over one loop of spans. The ticks
 * run on through every pass; with `loop` off the pass playing is the last (the player ends it
 * there, even when Loop goes off mid-run), so its last chord has no next.
 */
export function laneAt(spans: readonly ChordSpan[], tick: number, loop: boolean): LaneAt {
  if (tick < 0) return { now: null, next: 0, beats: Math.ceil(-tick / PPQ) }
  const t = tick % spans.at(-1)!.end
  const now = spans.findIndex((s) => t < s.end)
  const next = now + 1 < spans.length ? now + 1 : loop ? 0 : null
  return { now, next, beats: Math.ceil((spans[now]!.end - t) / PPQ) }
}

/** The tick the run ends at: the end of the pass `tick` is in with `loop` off, else never. */
export const laneEnd = (spans: readonly ChordSpan[], tick: number, loop: boolean): number => {
  const length = spans.at(-1)!.end
  return loop ? Infinity : (Math.floor(Math.max(0, tick) / length) + 1) * length
}

/** The spans overlapping groove ticks [from, to), at their place in the run, from tick 0. */
export function laneBlocks(spans: readonly ChordSpan[], from: number, to: number) {
  const length = spans.at(-1)!.end
  const blocks: { index: number; start: number; end: number }[] = []
  for (let k = Math.max(0, Math.floor(from / length)); k * length < to; k++)
    for (const [index, s] of spans.entries()) {
      const start = s.start + k * length
      const end = s.end + k * length
      if (end > from && start < to) blocks.push({ index, start, end })
    }
  return blocks
}

/**
 * The rhythm pattern's onsets the lane draws over groove ticks [from, to): as P3-T2 expects them
 * (lane.test.ts holds the two together), a pickup push only with a count-in, and none within
 * COMPING.pushTicks of `end`, the run's end (`laneEnd`), where a push has no next chord.
 */
export const laneOnsets = (
  pattern: RhythmPattern,
  from: number,
  to: number,
  end: number,
  countIn: boolean,
): Onset[] =>
  patternOnsets(
    pattern,
    Math.max(from, countIn ? -COMPING.pushTicks : 0),
    Math.min(to, end - COMPING.pushTicks),
  )

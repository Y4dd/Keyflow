// Comping rhythm patterns (P3-T5): where in a bar to strike the chord, as data. Original
// patterns, named by style only. Pure: no Tone, no DOM.
//
// Steps are 16ths on the grooves' grid, so a pattern swings with the groove it plays over
// (`stepTick`). P3-T2 scores them (`RhythmPattern`): a hit at step 14 or later is a push into the
// next chord (COMPING.pushTicks), so a pattern that pushes leaves beat 1 out, and the run's own
// first push is a pickup in the count-in.
// shortcut: one bar each, and a hit's length is drawn on the lane but not scored; add a bars
// field, or score releases, when a pattern needs them.

import type { RhythmPattern } from '../analysis/comping.ts'
import { BEATS_PER_BAR, PPQ, STEPS_PER_BEAT, stepTick, type Hit } from './groove.ts'

export interface RhythmHit extends Pick<Hit, 'step' | 'length'> {
  accent: boolean
}

export interface Rhythm {
  id: string
  name: string
  style: 'Soul' | 'Funk'
  hits: RhythmHit[]
}

const BAR_STEPS = BEATS_PER_BAR * STEPS_PER_BEAT

const h = (step: number, length: number, accent = false): RhythmHit => ({ step, length, accent })

/** Easiest first within each style. */
export const RHYTHMS: Rhythm[] = [
  // held from the one, a lighter restrike on the and of 3
  { id: 'soul-hold', name: 'Soul hold', style: 'Soul', hits: [h(0, 10, true), h(10, 6)] },
  // the and of 2, then the next chord pushed in on the and of 4 and held over the bar line
  { id: 'soul-push', name: 'Soul pushes', style: 'Soul', hits: [h(6, 8), h(14, 8, true)] },
  // short 16th stabs, accented on the beat
  {
    id: 'funk-stabs',
    name: 'Funk stabs',
    style: 'Funk',
    hits: [h(0, 1, true), h(3, 1), h(6, 1, true), h(10, 1), h(12, 1, true)],
  },
  // accents on 1, 2 and 4 with ghosts between
  {
    id: 'funk-ghosts',
    name: 'Funk ghosts',
    style: 'Funk',
    hits: [h(0, 2, true), h(2, 1), h(4, 2, true), h(7, 1), h(10, 1), h(12, 2, true)],
  },
  // the a of 1, the and of 2 and 3, and the next chord pushed in on the and of 4
  {
    id: 'funk-push',
    name: 'Funk pushes',
    style: 'Funk',
    hits: [h(3, 1), h(6, 2, true), h(10, 1), h(14, 2, true)],
  },
]

export const rhythmOf = (id: string | null): Rhythm | null =>
  RHYTHMS.find((r) => r.id === id) ?? null

/** A rhythm as P3-T2 scores it: swung like the groove (`swing`, 0..1), in ticks. */
export const rhythmPattern = (r: Rhythm, swing: number): RhythmPattern => ({
  length: BAR_STEPS * (PPQ / STEPS_PER_BEAT),
  onsets: r.hits.map((x) => ({ tick: stepTick(x.step, swing), accent: x.accent })),
})

/** How a count names a tick within a bar: "beat 3", "the “and” of 2", "the “a” of 4". */
export function countName(tick: number): string {
  const bar = BEATS_PER_BAR * PPQ
  const t = ((tick % bar) + bar) % bar
  const beat = Math.floor(t / PPQ) + 1
  // swing moves an off 16th at most a third of a 16th late, so rounding finds it
  const sub = Math.round((t % PPQ) / (PPQ / STEPS_PER_BEAT))
  return sub === 0 ? `beat ${beat}` : `the “${['e', 'and', 'a'][sub - 1]}” of ${beat}`
}

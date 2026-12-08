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
  /** Its "?" sentence (P3-T13): where it strikes, in `countName`'s words; a test holds them to the hits. */
  about: string
  hits: RhythmHit[]
}

const BAR_STEPS = BEATS_PER_BAR * STEPS_PER_BEAT

const h = (step: number, length: number, accent = false): RhythmHit => ({ step, length, accent })

/** Easiest first within each style. */
export const RHYTHMS: Rhythm[] = [
  {
    id: 'soul-hold',
    name: 'Soul hold',
    style: 'Soul',
    about: 'Strike on 1 and hold, then again softer on the “and” of 3.',
    hits: [h(0, 10, true), h(10, 6)],
  },
  // P3-T17's audition: three reworks of Soul pushes, whose push on the "and" of 4 sat for an 8th
  // over the Soul bass's approach note (the old chord's 7th), on most changes a half step from the
  // new chord's 3rd. shortcut: temporary candidates; the pick becomes `soul-push` / "Soul pushes"
  // and the other two go (all three if none sounds good).
  {
    id: 'soul-push-a',
    name: 'Soul pushes A',
    style: 'Soul',
    about:
      'Strike on 1 and hold, then push in again early on the “a” of 2, ahead of beat 3 (with the Soul groove’s kick); no push over the bar line.',
    hits: [h(0, 6, true), h(7, 5, true)],
  },
  {
    id: 'soul-push-b',
    name: 'Soul pushes B',
    style: 'Soul',
    about:
      'Push the next chord in just a 16th early, on the “a” of 4, and hold it to beat 2, then strike it again softer on beat 3.',
    hits: [h(8, 4), h(15, 5, true)],
  },
  {
    id: 'soul-push-c',
    name: 'Soul pushes C',
    style: 'Soul',
    about:
      'One push a bar: the next chord early on the “and” of 4, held until beat 4, and nothing else.',
    hits: [h(14, 14, true)],
  },
  {
    id: 'funk-stabs',
    name: 'Funk stabs',
    style: 'Funk',
    about:
      'Five short stabs a bar: hard on 1, the “and” of 2 and beat 4, softer on the “a” of 1 and the “and” of 3.',
    hits: [h(0, 1, true), h(3, 1), h(6, 1, true), h(10, 1), h(12, 1, true)],
  },
  {
    id: 'funk-ghosts',
    name: 'Funk ghosts',
    style: 'Funk',
    about:
      'Strong hits on 1, 2 and 4, with soft ghost stabs on the “and” of 1, the “a” of 2 and the “and” of 3.',
    hits: [h(0, 2, true), h(2, 1), h(4, 2, true), h(7, 1), h(10, 1), h(12, 2, true)],
  },
  {
    id: 'funk-push',
    name: 'Funk pushes',
    style: 'Funk',
    about:
      'Stabs on the “a” of 1, the “and” of 2 and the “and” of 3, then the next chord pushed in early on the “and” of 4.',
    hits: [h(3, 1), h(6, 2, true), h(10, 1), h(14, 2, true)],
  },
]

export const rhythmOf = (id: string | null): Rhythm | null =>
  RHYTHMS.find((r) => r.id === id) ?? null

/** A rhythm as P3-T2 scores it: swung like the groove (`swing`, 0..1, on its `unit`), in ticks. */
export const rhythmPattern = (r: Rhythm, swing: number, unit: 8 | 16 = 16): RhythmPattern => ({
  length: BAR_STEPS * (PPQ / STEPS_PER_BEAT),
  onsets: r.hits.map((x) => ({ tick: stepTick(x.step, swing, unit), accent: x.accent })),
})

/**
 * How a count names a tick within a bar: "beat 3", "the “and” of 2", "the “a” of 4". Swung 16ths
 * move an off 16th at most a third of a 16th late, so the nearest straight 16th names it; swung 8ths
 * (P10-T2) move the "and" further, so give their `swing` to find it.
 */
export function countName(tick: number, swing = 0, unit: 8 | 16 = 16): string {
  const bar = BEATS_PER_BAR * PPQ
  const t = ((tick % bar) + bar) % bar
  const beat = Math.floor(t / PPQ) + 1
  const within = t % PPQ
  const at = (s: number) =>
    Math.abs((unit === 8 ? stepTick(s, swing, 8) : (s * PPQ) / STEPS_PER_BEAT) - within)
  const sub = [1, 2, 3, 4].reduce((best, s) => (at(s) < at(best) ? s : best), 0) % STEPS_PER_BEAT
  return sub === 0 ? `beat ${beat}` : `the “${['e', 'and', 'a'][sub - 1]}” of ${beat}`
}

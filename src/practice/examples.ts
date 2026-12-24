// Hear one (P14-T3): short example solos for the soloing exercises, played over the run's own bars
// before the learner's. Original phrases written for this project, not taken from any recording or
// named after anyone. Pure; examples.test.ts runs each through its exercise's own check, in every key
// over every groove. src/state/takes.ts plays them.
//
// An example is a few one-bar cells and the order they come in, so its rhythm repeats enough to be
// borrowed. They're laid from the run's end, so a longer run (Medium swing's 12 bars) ends as they do.
// Steps are 16ths of the cell's bar; a negative one is a pickup into it.

import {
  BEATS_PER_BAR,
  harmonyAt,
  PPQ,
  STEPS_PER_BEAT,
  stepTick,
  type Groove,
} from '../grooves/groove.ts'
import { LICK_BASE } from '../grooves/lick.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import type { SimEvent } from '../input/sim/script.ts'
import { heardTones, pc, scalePcs } from '../music/harmony.ts'
import type { ExerciseId } from './exercises.ts'
import { listenEvents, type PassNote } from './licks.ts'

/**
 * Step, length (16ths), then the key in a minor groove and, where it differs, in a major one; then
 * whether it's bent up to the scale's next note.
 */
type Note = readonly [step: number, length: number, minor: number, major?: number, bend?: true]

export interface Example {
  cells: Readonly<Record<string, readonly Note[]>>
  /** A cell a bar; `-` is a bar's rest. */
  form: string
  /** Three-note solo's three, played on the count-in's first beats: minor, major. */
  picks?: readonly (readonly [minor: number, major: number])[]
  /**
   * What a cell's keys count from. Without it, semitones above the tonic, as in licks.ts. A line
   * that lands on each chord can't be written so and fit every groove: with it, they are steps of
   * the mode's pentatonic from the bar's chord's 3rd, or from its chord tone nearest `near`, which
   * is then slid into.
   * shortcut: a bar's first chord only, so a chart that changes mid-bar has changes this doesn't
   * land on; read the chord under each landing if charts are used for Target the 3rd.
   */
  from?: 'third' | 'chord'
  /** A bar's landing sits nearest this, semitones above the tonic, bar by bar. */
  near?: readonly number[]
}

const EXAMPLES: Partial<Record<ExerciseId, readonly Example[]>> = {
  three: [
    {
      // 1 ♭3 4, or 5 6 8: up, back down, up again with one key repeated
      picks: [
        [0, 7],
        [3, 9],
        [5, 12],
      ],
      cells: {
        a: [
          [0, 2, 0, 7],
          [3, 1, 3, 9],
          [4, 4, 5, 12],
        ],
        b: [
          [0, 2, 5, 12],
          [3, 1, 3, 9],
          [4, 4, 0, 7],
        ],
        c: [
          [0, 1, 0, 7],
          [2, 1, 0, 7],
          [3, 1, 3, 9],
          [4, 4, 5, 12],
        ],
        d: [
          [2, 2, 5, 12],
          [4, 2, 3, 9],
          [8, 4, 0, 7],
        ],
      },
      form: 'abc-abcd',
    },
    {
      // 5 ♭7 8, or 3 5 6: short stabs that leave beat 1 to the band
      picks: [
        [7, 4],
        [10, 7],
        [12, 9],
      ],
      cells: {
        a: [
          [2, 1, 12, 9],
          [4, 1, 12, 9],
          [6, 3, 10, 7],
        ],
        b: [
          [2, 1, 12, 9],
          [4, 1, 12, 9],
          [6, 3, 7, 4],
        ],
        c: [
          [2, 1, 7, 4],
          [4, 1, 10, 7],
          [6, 2, 12, 9],
          [10, 2, 10, 7],
        ],
        d: [
          [2, 1, 7, 4],
          [4, 1, 10, 9],
          [6, 6, 12, 7],
        ],
      },
      form: 'abacabad',
    },
  ],
  rest: [
    {
      // a question and its answer, then two bars for the groove
      cells: {
        a: [
          [0, 2, 0],
          [2, 2, 3, 2],
          [4, 3, 5, 4],
          [10, 2, 3, 2],
          [12, 2, 5, 4],
        ],
        b: [
          [0, 3, 7, 9],
          [4, 2, 5, 7],
          [6, 2, 3, 4],
          [8, 4, 0, 7],
        ],
        c: [
          [0, 1, 7, 9],
          [2, 1, 7, 9],
          [4, 2, 5, 7],
          [6, 2, 3, 4],
          [8, 5, 0, 7],
        ],
      },
      form: 'ab--ac--',
    },
  ],
  motif: [
    {
      // long, long, longer
      cells: {
        a: [
          [0, 2, 0],
          [3, 2, 3, 2],
          [6, 4, 5, 4],
        ],
        b: [
          [0, 2, 3, 2],
          [3, 2, 5, 4],
          [6, 4, 7],
        ],
        c: [
          [0, 2, 10, 12],
          [3, 2, 7, 9],
          [6, 4, 5, 7],
        ],
        d: [
          [0, 2, 5, 4],
          [3, 2, 3, 9],
          [6, 5, 0, 7],
        ],
      },
      form: 'abc-abcd',
    },
    {
      // beat 1 left empty, then a run into beat 3
      cells: {
        a: [
          [4, 2, 7, 9],
          [6, 1, 7, 9],
          [7, 1, 5, 7],
          [8, 4, 3, 4],
        ],
        b: [
          [4, 2, 5, 7],
          [6, 1, 5, 7],
          [7, 1, 3, 4],
          [8, 4, 0, 2],
        ],
        c: [
          [4, 2, 3, 4],
          [6, 1, 3, 4],
          [7, 1, 5, 7],
          [8, 4, 7, 9],
        ],
        d: [
          [4, 2, 3, 4],
          [6, 1, 5, 9],
          [7, 1, 3, 9],
          [8, 5, 0, 7],
        ],
      },
      form: 'ab-cab-d',
    },
  ],
  third: [
    {
      // each 3rd, a step away and back, then held
      from: 'third',
      cells: {
        a: [
          [0, 4, 0],
          [6, 2, 1],
          [8, 4, 0],
        ],
        b: [[0, 7, 0]],
        c: [
          [-2, 2, -1],
          [0, 4, 0],
          [6, 2, -1],
          [8, 4, 0],
        ],
      },
      form: 'abcbabcb',
    },
    {
      // the 3rd in rhythm, then two steps down into the next one
      from: 'third',
      cells: {
        a: [
          [0, 2, 0],
          [3, 1, 0],
          [6, 3, 0],
        ],
        b: [
          [-4, 2, 2],
          [-2, 2, 1],
          [0, 7, 0],
        ],
        c: [
          [0, 2, 0],
          [3, 1, 0],
          [6, 2, 1],
          [8, 3, 0],
        ],
      },
      form: 'ababcbcb',
    },
  ],
  slide: [
    {
      // one long slide a bar: up into it, then down
      from: 'chord',
      near: [7, 3, 7, 0],
      cells: {
        a: [
          [0, 3, -1],
          [3, 6, 0],
        ],
        b: [
          [0, 3, 1],
          [3, 6, 0],
        ],
        c: [
          [0, 2, 0],
          [4, 2, 1],
          [6, 6, 0],
        ],
      },
      form: 'ababaabc',
    },
    {
      // two short ones: a question from below, its answer from above
      from: 'chord',
      near: [3, 7, 3, 0],
      cells: {
        a: [
          [2, 2, -1],
          [4, 3, 0],
          [8, 2, -1],
          [10, 2, 0],
        ],
        b: [
          [2, 2, 1],
          [4, 6, 0],
        ],
      },
      form: 'abab-bab',
    },
  ],
  // bent only from ♭3 and ♭7, or 2 and 5 in major: the next note up is the same in all their scales
  bend: [
    {
      // a short note, then a long one bent up; the answer steps back down
      cells: {
        a: [
          [0, 2, 0],
          [2, 7, 3, 2, true],
        ],
        b: [
          [0, 2, 7],
          [2, 2, 5, 4],
          [4, 6, 0],
        ],
        c: [
          [0, 2, 7],
          [2, 7, 10, 7, true],
        ],
        d: [
          [0, 2, 12],
          [2, 2, 7],
          [4, 8, 0],
        ],
      },
      form: 'abcbabcd',
    },
    {
      // off the beat: up into the bend, then the note it left
      cells: {
        a: [
          [2, 1, 0],
          [3, 5, 3, 2, true],
          [10, 2, 0],
        ],
        b: [
          [2, 1, 7, 4],
          [3, 5, 10, 7, true],
          [10, 2, 7, 4],
        ],
        c: [
          [2, 1, 5, 4],
          [3, 2, 3, 2],
          [6, 7, 0],
        ],
      },
      form: 'abab-bac',
    },
  ],
  space: [
    {
      // two notes, then a bar and a half of nothing
      cells: {
        a: [
          [4, 2, 7, 9],
          [6, 6, 5, 7],
        ],
        b: [
          [4, 2, 3, 4],
          [6, 6, 0],
        ],
        c: [
          [4, 2, 3, 4],
          [6, 2, 5, 2],
          [8, 6, 0],
        ],
      },
      form: 'a-b-a-c-',
    },
  ],
  blue: [
    {
      // up through the ♭5, then down through it
      cells: {
        a: [
          [0, 2, 5],
          [2, 2, 6],
          [4, 5, 7],
        ],
        b: [
          [0, 2, 7],
          [2, 2, 6],
          [4, 2, 5],
          [6, 4, 3, 4],
        ],
        c: [
          [0, 2, 7],
          [2, 2, 6],
          [4, 2, 5],
          [6, 2, 3, 4],
          [8, 5, 0, 7],
        ],
      },
      form: 'ab-cab-c',
    },
  ],
}

/** An exercise's examples, played in turn; none for Answer the groove, whose calls play first. */
export const examplesOf = (id: ExerciseId): readonly Example[] => EXAMPLES[id] ?? []

/** The key `k` steps along `pcs` from the key `from`. */
function stepAlong(from: number, k: number, pcs: readonly number[]): number {
  const way = Math.sign(k)
  let n = from
  for (let left = Math.abs(k); left > 0;) {
    n += way
    if (pcs.includes(pc(n))) left--
  }
  return n
}

/** The key nearest `to` among pitch classes `pcs`, the lower of two as near. */
const nearest = (to: number, pcs: readonly number[]) =>
  Array.from({ length: 12 }, (_, i) => to - 5 + i)
    .filter((n) => pcs.includes(pc(n)))
    .reduce((a, b) => (Math.abs(b - to) < Math.abs(a - to) ? b : a))

/**
 * The example's notes over `run`, an exercise's groove in its key (exerciseGroove), at `bpm`: ms from
 * the transport's start, the count-in's bar included, swung as the groove is.
 */
export function exampleNotes(ex: Example, run: Groove, bpm: number): PassNote[] {
  const { tonic, mode } = run.key
  const base = LICK_BASE + tonic
  const inMode = (minor: number, major = minor) => base + (mode === 'minor' ? minor : major)
  const pentatonic = scalePcs(mode === 'minor' ? 'minor pentatonic' : 'major pentatonic', tonic)
  const landing = (bar: number) => {
    const h = harmonyAt(run, bar * BAR_TICKS)
    const tones = heardTones(h)
    const inScale = tones.filter((t) => pentatonic.includes(t))
    const pcs = ex.from === 'third' ? [h.chordTones[1]!] : inScale.length ? inScale : tones
    return nearest(base + (ex.near?.[bar % ex.near.length] ?? 6), pcs)
  }
  // `step` from the count-in's start, so a pickup's is never negative
  const note = (
    step: number,
    length: number,
    key: number,
    { glide = false, bend = 0 } = {},
  ): PassNote => {
    const ms = (s: number) => (stepTick(s, run.swing, run.swingUnit) * 60_000) / (bpm * PPQ)
    return { note: key, at: ms(step), end: ms(step + length), glide, bend }
  }
  const picks = (ex.picks ?? []).map((p, i) => note(i * STEPS_PER_BEAT, 2, inMode(...p)))
  const bars = Array.from({ length: run.bars }, (_, bar) => {
    const start = (bar + 1) * BEATS_PER_BAR * STEPS_PER_BEAT
    return (ex.cells[ex.form.at((bar - run.bars) % ex.form.length)!] ?? []).map(
      ([step, length, key, major, bend], i) =>
        ex.from
          ? note(
              start + step,
              length,
              stepAlong(landing(bar), key, pentatonic),
              { glide: ex.from === 'chord' && key === 0 && i > 0 }, // slid into from the key before
            )
          : note(start + step, length, inMode(key, major), { bend: bend ? 1 : 0 }),
    )
  })
  return [...picks, ...bars.flat()]
}

/** What Hear one plays: the notes, lifted by `lift` semitones (liftOver, above a split). */
export const exampleEvents = (notes: readonly PassNote[], lift = 0): SimEvent[] =>
  listenEvents(notes.map((n) => ({ ...n, note: n.note + lift })))

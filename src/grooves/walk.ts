// The walking and two-feel bass lines (P10-T2): built from the changes rather than a looping
// pattern, so they follow any progression or chart. Pure: no Tone, no DOM.
//
// The player builds one bar at a time, so a bar's line is a function of the groove, the bar and
// the seed alone. A line falls into segments, each from a bar line or a chord change to the next
// one. A segment opens on its anchor, fixed by rule (a new chord's root, or its slash bass, at or
// above the register; at a bar line inside a chord, its root or 3rd), so the note before it can
// approach it without seeing the bar it starts.
// shortcut: chords change on whole beats here; a chart's chord that changes between beats is read
// at the beat's start. Read it per 16th if a chart that splits beats is ever walked.

import { degreeSemitones, pc } from '../music/harmony.ts'
import {
  BEATS_PER_BAR,
  harmonyAt,
  stepIndexAt,
  PPQ,
  STEPS_PER_BEAT,
  type Groove,
} from './groove.ts'

/** How the bass plays the changes: four to the bar (`walk`), or half notes for ballads (`two`). */
export type BassLine = 'walk' | 'two'

/** A note of a line: its 16th step from the groove's start, length in steps, MIDI note. */
export interface LineNote {
  step: number
  length: number
  note: number
  velocity: number
}

/** A line keeps from two semitones under the register (an approach into its lowest root) to 19 above. */
export const LINE_BELOW = 2
export const LINE_ABOVE = 19

type LineGroove = Pick<Groove, 'key' | 'progression' | 'soloScale' | 'bass'>

/** 0..1, the same for the same seed, beat and draw. */
function rand(seed: number, beat: number, draw: number): number {
  let h =
    Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(beat, 0xc2b2ae35) ^ (draw * 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32
}

const pick = <T>(xs: readonly T[], r: number): T => xs[Math.floor(r * xs.length)]!

/** Whether a new chord starts on this beat (the beat before it holds another progression step). */
const chordStarts = (g: LineGroove, beat: number) =>
  stepIndexAt(g, beat * PPQ) !== stepIndexAt(g, (beat - 1) * PPQ)

const segmentStarts = (g: LineGroove, beat: number) =>
  beat % BEATS_PER_BAR === 0 || chordStarts(g, beat)

/** The chord at a beat, with the pitch classes its line walks on: its tones, and its scale's. */
function chordAtBeat(g: LineGroove, beat: number) {
  const h = harmonyAt(g, beat * PPQ)
  const tones = h.chordBass === undefined ? h.chordTones : [...h.chordTones, h.chordBass]
  let scale = tones
  try {
    scale = [
      ...tones,
      ...[1, 2, 3, 4, 5, 6, 7].map((d) => pc(h.chordRoot + degreeSemitones(h.chordQuality, d))),
    ]
  } catch {
    // a quality with no chord scale walks on its chord tones and chromatic approaches alone
  }
  // the 5th by interval, so a ♭5 or ♯5 counts; a plain 5th when the chord has none
  const fifth =
    h.chordTones.find((t) => pc(t - h.chordRoot) === 7) ??
    h.chordTones.find((t) => [6, 8].includes(pc(t - h.chordRoot))) ??
    pc(h.chordRoot + 7)
  return { h, tones: new Set(tones), scale: new Set(scale), fifth }
}

/** The note a segment opens on (see the header). */
function anchor(g: LineGroove, beat: number): number {
  const { h } = chordAtBeat(g, beat)
  const seed = g.bass.seed ?? 0
  const at = chordStarts(g, beat)
    ? (h.chordBass ?? h.chordRoot)
    : rand(seed, beat, 0) < 0.3
      ? (h.chordTones[1] ?? h.chordRoot)
      : h.chordRoot
  return g.bass.register + pc(at - g.bass.register)
}

/** A step into `target` (a half or whole step, a whole step only on the chord's scale), coming from `from`. */
function approach(
  target: number,
  from: number,
  scale: Set<number>,
  low: number,
  high: number,
  r: number,
): number {
  const all = [target - 1, target + 1, target - 2, target + 2].filter(
    (n) => n >= low && n <= high && n !== from && (Math.abs(n - target) === 1 || scale.has(pc(n))),
  )
  const side = all.filter((n) => (from < target ? n < target : from > target ? n > target : true))
  return pick(side.length > 0 ? side : all, r)
}

/** Every note of the line that starts in groove bar `bar` (0-based, counting up as it loops). */
export function lineNotes(g: LineGroove, bar: number): LineNote[] {
  const line = g.bass.line
  if (line === undefined) return []
  const seed = g.bass.seed ?? 0
  const low = g.bass.register - LINE_BELOW
  const high = g.bass.register + LINE_ABOVE
  const first = bar * BEATS_PER_BAR
  const notes: LineNote[] = []
  const add = (beat: number, beats: number, note: number) =>
    notes.push({
      step: beat * STEPS_PER_BEAT,
      length: beats * STEPS_PER_BEAT,
      note,
      velocity: beat % BEATS_PER_BAR === 0 ? 0.8 : 0.7,
    })

  for (let start = first; start < first + BEATS_PER_BAR;) {
    let end = start + 1
    while (!segmentStarts(g, end)) end++
    const { tones, scale, fifth } = chordAtBeat(g, start)
    const a = anchor(g, start)
    const next = anchor(g, end)
    const length = end - start

    if (line === 'two') {
      // half notes: a segment of three or four beats has a second note two beats in (beat 3 of a
      // whole bar), the 5th or, into a new chord, an approach
      if (length <= 2) add(start, length, a)
      else {
        const second = start + 2
        add(start, 2, a)
        const fifths = [-12, 0, 12]
          .map((o) => g.bass.register + pc(fifth - g.bass.register) + o)
          .filter((n) => n >= low && n <= high)
        // an approach where the 5th would strike the next root again (V7 to a ii7 on the loop)
        const into = chordStarts(g, end) && (rand(seed, start, 1) < 0.5 || pc(fifth - next) === 0)
        const note = into
          ? approach(next, a, scale, low, high, rand(seed, start, 2))
          : fifths.reduce((x, y) => (Math.abs(y - next) < Math.abs(x - next) ? y : x))
        add(second, end - second, note)
      }
    } else {
      add(start, 1, a)
      const middle = length - 2 // between the anchor and the approach
      if (middle > 0) {
        // up or down by step on the chord's scale, or by its chord tones, ending a 2nd to a 3rd from
        // the next anchor, so the approach steps into it from a fresh note
        const range = Array.from({ length: high - low + 1 }, (_, i) => low + i)
        const onScale = range.filter((n) => scale.has(pc(n)))
        const onChord = range.filter((n) => tones.has(pc(n)))
        const above = (xs: number[]) => xs.filter((n) => n > a).slice(0, middle)
        const below = (xs: number[]) =>
          xs
            .filter((n) => n < a)
            .reverse()
            .slice(0, middle)
        const ways = [above(onScale), below(onScale), above(onChord), below(onChord)].filter(
          (w) => w.length === middle,
        )
        // a chord too thin to walk on (a power chord with no scale) walks up chromatically
        if (ways.length === 0) ways.push(above(range))
        const far = (w: number[]) => {
          const d = Math.abs(w.at(-1)! - next)
          return Math.max(0, 2 - d, d - 4)
        }
        const best = Math.min(...ways.map(far))
        const way = pick(
          ways.filter((w) => far(w) <= best + 1),
          rand(seed, start, 1),
        )
        way.forEach((n, i) => add(start + 1 + i, 1, n))
      }
      if (length > 1)
        add(end - 1, 1, approach(next, notes.at(-1)!.note, scale, low, high, rand(seed, start, 2)))
    }
    start = end
  }
  return notes
}

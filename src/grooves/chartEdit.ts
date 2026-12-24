// The chart editor's edits (P9-T2): the bar cells over a song's waveform read and write the same
// chart text P5-T5 reads (chart.ts), so the typed field and the cells stay in step. The text is the
// only state: a bar with chords in it is written, an empty one (or one past the end) shows the
// suggester's guess. Pure: no DOM, no Tone, no React.

import { chord, type SimEvent } from '../input/sim/script.ts'
import { chordOf, pc, type Chord, type Key, type KeyMode } from '../music/harmony.ts'
import { voiceLead } from '../music/voicing.ts'
import { BEATS_PER_BAR } from './groove.ts'
import { barsOf } from './chart.ts'

/** A chord in a bar from the beat it starts on (0–3; a third of a bar for a 3-chord bar). */
export interface Segment {
  beat: number
  chord: string
}

/**
 * Each bar of the text as written: its chords as typed from the beat they start, "%" read as the
 * chord before, the same chord in a row joined; null for an empty bar.
 */
export function writtenBars(text: string): (Segment[] | null)[] {
  let last = '%'
  return barsOf(text).map((bar) => {
    const tokens = bar.trim().split(/\s+/).filter(Boolean)
    if (tokens.length === 0) return null
    const segments: Segment[] = []
    tokens.forEach((token, i) => {
      const chord = token === '%' ? (segments.at(-1)?.chord ?? last) : token
      if (segments.at(-1)?.chord !== chord)
        segments.push({ beat: (i * BEATS_PER_BAR) / tokens.length, chord })
    })
    last = segments.at(-1)!.chord
    return segments
  })
}

/**
 * A bar's text from its segments on whole beats, as chart.ts reads it back: one chord alone, a
 * change on beat 3 as two halves, any other as four beats with "%" for a held one.
 */
export function barText(segments: readonly Segment[]): string {
  const beats = Array.from(
    { length: BEATS_PER_BAR },
    (_, b) => segments.findLast((s) => s.beat <= b)!.chord,
  )
  if (beats.every((c) => c === beats[0])) return beats[0]!
  if (beats[0] === beats[1] && beats[2] === beats[3]) return `${beats[0]} ${beats[2]}`
  return beats.map((c, i) => (i > 0 && c === beats[i - 1] ? '%' : c)).join(' ')
}

/**
 * The chart text with bar `i` set to `bar`, empty bars (which hold the chord before) added up to it.
 * shortcut: written back on one line, so a chart typed over several loses its line breaks; keep
 * the lines if the typed field grows back to several rows.
 */
export function writeBar(text: string, i: number, bar: string): string {
  const bars = barsOf(text).map((b) => b.trim())
  while (bars.length <= i) bars.push('')
  bars[i] = bar
  return `| ${bars.join(' | ')} |`
}

/** The chart text with each guess (a bar's text) in its bar, where nothing is written yet: Use all (P14-T9). */
export function fillBars(text: string, guesses: readonly (string | null)[]): string {
  const written = writtenBars(text)
  return guesses.reduce<string>((t, g, i) => (g && !written[i] ? writeBar(t, i, g) : t), text)
}

/** The bars the suggester heard as repeats of `bar` (the same `repeatOf`) that aren't written yet. */
export const similarBars = (
  repeatOf: readonly number[],
  written: readonly (Segment[] | null)[],
  bar: number,
): number[] =>
  repeatOf.flatMap((g, i) => (i !== bar && g === repeatOf[bar] && !written[i] ? [i] : []))

/**
 * A suggested chord as the chart's text writes it: its root named from `names` (spelling.ts's
 * noteNames) in ASCII, as it's typed, and the quality's own name, a plain major triad none.
 */
export const symbolOf = (root: number, quality: string, names: readonly string[]): string =>
  names[root]!.replace('♭', 'b').replace('♯', '#') + (quality === 'M' ? '' : quality)

/** A chord button's text (P7-T10): the numeral `rn` in `key` as a typed symbol, by `symbolOf`. */
export function tokenOf(rn: string, key: Key, names: readonly string[]): string {
  const c = chordOf(rn, key.tonic)
  return symbolOf(c.root, c.quality, names)
}

/**
 * Jam's jazz-chord buttons: P10's jazz qualities on the key's chords, Imaj7♯11 as the Brushes ballad
 * opens. shortcut: no minor 6/9, as Cm6/9 doesn't read (QUALITY_NAME has no m6/9 for tonal's m69);
 * add the rename and an i6/9 button if minor 6/9 is wanted.
 */
export const JAZZ_CHORDS: Record<KeyMode, readonly string[]> = {
  major: ['I6/9', 'Imaj7#11', 'ii11', 'ii6', 'V7b9', 'V7alt'],
  minor: ['i6', 'i11', 'bVImaj7#11', 'V7b9', 'V7alt'],
}

/** The chart text with `bar` added after its last bar. */
export const addBar = (text: string, bar: string): string =>
  writeBar(text, barsOf(text).length, bar)

/**
 * A bar's chords played once, each from its segment's beat to the next at `beatMs` a beat: voice-led
 * from `low` over its bass (a slash chord's own) in the octave under, as Learn's Hear it plays.
 */
export function barHear(
  chords: readonly Chord[],
  beats: readonly number[],
  beatMs: number,
  low: number,
): SimEvent[] {
  return voiceLead(
    chords.map((c) => c.tones),
    low,
  ).flatMap((v, i) =>
    chord([low - 12 + pc((chords[i]!.bass ?? chords[i]!.root) - low), ...v], {
      at: beats[i]! * beatMs,
      holdMs: ((beats[i + 1] ?? BEATS_PER_BAR) - beats[i]!) * beatMs * 0.95,
    }),
  )
}

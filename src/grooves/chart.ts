// A song's chord chart (P5-T5): chords typed per bar, as symbols ("Fm7") or Roman numerals in the
// song's key, turned into the grooves' own timeline (a key and a progression of numerals), so
// `harmonyAt`, `stepIndexAt` and `nextChangeAt` read a song as they read a groove. Pure: no DOM,
// no Tone, no React.
//
// Tick 0 is the first bar's downbeat on the song's beat grid; 4/4, as the grooves are. A slash
// chord ("C/E", "F/G", or "I/3", "IV/5" as numerals) keeps its bass (chordOf's "/degree").

import { Chord, Note, RomanNumeral } from 'tonal'
import { chordOf, pc, raisedDim, type Key, type ScaleId } from '../music/harmony.ts'
import { BEATS_PER_BAR, type Groove, type ProgressionStep } from './groove.ts'

/** What harmonyAt reads from a groove: a chart is a groove without its backing. */
export type Chart = Pick<Groove, 'key' | 'progression' | 'soloScale' | 'bars'>

/** A chart's solo scale: the key's pentatonic (a song take without a chart records it too, P5-T6). */
export const pentatonicOf = (mode: Key['mode']): ScaleId =>
  mode === 'major' ? 'major pentatonic' : 'minor pentatonic'

/** A bar holds up to this many chords, split evenly. */
const MAX_PER_BAR = 4

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11]
const DEGREES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
/** chordOf's suffixes read back: lowercase numerals add the "m" these leave out. */
const LOWER: Record<string, string> = { m7b5: 'ø7', dim: '°', dim7: '°7' }
const UPPER: Record<string, string> = { M: '', aug: '+' }

/**
 * The Roman numeral chordOf reads as this chord in `key` (degrees from the major scale in every
 * mode, flats for the notes between but a raised degree for a diminished chord off the key's own
 * notes, case for minor), or null when it can't be written so.
 */
export function numeralOf(root: number, quality: string, key: Key): string | null {
  const step = pc(root - key.tonic)
  const natural = MAJOR_STEPS.indexOf(step)
  // off the key a diminished chord is the degree below raised, as it passes up (♯i°7 to ii)
  const degree =
    natural >= 0
      ? DEGREES[natural]!
      : /^dim/.test(quality) && raisedDim(step, key.mode)
        ? `#${DEGREES[MAJOR_STEPS.indexOf(step - 1)]!}`
        : `b${DEGREES[MAJOR_STEPS.indexOf(step + 1)]!}`
  const lower = degree.toLowerCase()
  const candidates = [
    LOWER[quality] !== undefined ? lower + LOWER[quality] : null,
    /^m(?!aj)/.test(quality) ? lower + quality.slice(1) : null, // minor: "maj7" isn't
    degree + (UPPER[quality] ?? quality),
  ]
  // the first that reads back as this chord, so a quality chordOf can't write is refused
  return (
    candidates.find((rn) => {
      if (rn === null) return false
      try {
        const c = chordOf(rn, key.tonic)
        return c.root === root && c.quality === quality
      } catch {
        return false
      }
    }) ?? null
  )
}

/** A numeral's bass, as chordOf reads it. */
const OVER = /\/[b#]?[1-7]$/

/** A bass as chordOf writes it after a slash: its degree in `key`, "5" or "b7". */
function degreeOf(bass: number, key: Key): string {
  const step = pc(bass - key.tonic)
  const natural = MAJOR_STEPS.indexOf(step)
  return natural >= 0 ? String(natural + 1) : `b${MAJOR_STEPS.indexOf(step + 1) + 1}`
}

/** One typed chord as a numeral in `key`, or null when it reads as neither. */
function readChord(token: string, key: Key): string | null {
  const t = token.replaceAll('♭', 'b').replaceAll('♯', '#')
  // over a bass: "C/E" a note, "I/3" a degree (a numeral there is tonal's applied chord, "V7/ii")
  const over = /^(.+)\/([A-G][b#]?)$/.exec(t)
  if (over) {
    const head = readChord(over[1]!, key)
    const bass = Note.chroma(over[2]!)
    if (head === null || bass === undefined || OVER.test(head)) return null
    const rn = `${head}/${degreeOf(bass, key)}`
    return chordOf(rn, key.tonic).bass === undefined ? head : rn // "C/C" is C
  }
  // a numeral starts with its degree (I, V, i, v) after any accidentals; a symbol with its root
  // tonal reads "viiø7" and "Cø" but not "viiø" or "Cø7"
  const tail = OVER.exec(t)?.[0] ?? ''
  const head = t.slice(0, t.length - tail.length).replace(/ø$/, 'ø7')
  if (/^[b#]*[IViv]/.test(head) && !RomanNumeral.get(head).empty)
    try {
      if (OVER.test(head)) return null // two basses
      // a bass on the root is the chord alone ("I/1" is I), so neighbours join
      return chordOf(head + tail, key.tonic).bass === undefined ? head : head + tail
    } catch {
      return null
    }
  const c = Chord.get(t.replace('ø7', 'm7b5'))
  const root = Note.chroma(c.tonic ?? '')
  return c.empty || root === undefined ? null : numeralOf(root, c.aliases[0]!, key)
}

/**
 * A chart as typed, "| Fm7 | Bb7 |", as its bars: a bar line between each, the outer ones optional,
 * and a line that ends on a bar line meets the next one's at a single bar line.
 */
export const barsOf = (text: string): string[] => {
  const t = text
    .trim()
    .replace(/\|\s*\n\s*\|/g, '|')
    .replace(/^\|/, '')
    .replace(/\|$/, '')
  return t.trim() === '' ? [] : t.split('|')
}

/**
 * The chart's timeline from each bar as typed, in `key`: a bar's chords (space-separated, up to
 * MAX_PER_BAR) share it evenly, "%" repeats the chord before, and an empty bar holds it. Each bar
 * gets its problem, or null; the chart is null until every bar reads. Neighbouring steps of the
 * same chord join, so `nextChangeAt` finds a real change.
 */
export function chartOf(
  bars: readonly string[],
  key: Key,
): { chart: Chart | null; problems: (string | null)[] } {
  const progression: ProgressionStep[] = []
  const problems = bars.map((bar): string | null => {
    const tokens = bar.trim().split(/\s+/).filter(Boolean)
    if (tokens.length > MAX_PER_BAR) return `At most ${MAX_PER_BAR} chords a bar.`
    const rns: string[] = []
    for (const token of tokens.length ? tokens : ['%']) {
      const rn =
        token === '%' ? (rns.at(-1) ?? progression.at(-1)?.rn ?? null) : readChord(token, key)
      if (rn === null)
        return token === '%'
          ? 'Start with a chord: an empty first bar has none to hold.'
          : `Not a chord or numeral: ${token}.`
      rns.push(rn)
    }
    for (const rn of rns) {
      const beats = BEATS_PER_BAR / rns.length
      const last = progression.at(-1)
      if (last?.rn === rn) last.beats += beats
      else progression.push({ rn, beats })
    }
    return null
  })
  const ok = bars.length > 0 && problems.every((p) => p === null)
  return {
    chart: ok
      ? {
          key,
          progression,
          bars: bars.length,
          soloScale: pentatonicOf(key.mode),
        }
      : null,
    problems,
  }
}

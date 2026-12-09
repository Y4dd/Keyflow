// Chord and scale recognition from input (P2-T2). Pure: no DOM, no Tone, no React. Drills (P2-T3)
// feed it input events and a target and get back what matched, what was missing and what was
// extra, so the hint ladder and grading (P2-T4) can say something specific.
//
// Pitches are MIDI numbers; a chord's tones are pitch classes, root first (`Chord.tones` in
// src/music/harmony.ts). Note names appear only in `detectChord`, which is for display.

import { Chord, Note } from 'tonal'
import type { PedalMode } from '../audio/expression.ts'
import type { InputEvent } from '../input/types.ts'
import { numeralOf } from '../grooves/chart.ts'
import { pc, qualityOf, raisedDim, type Key } from '../music/harmony.ts'
import { numeralText, pretty } from '../music/spelling.ts'

// ---- Held notes ----

export interface HeldNotes {
  /** Feed every input event; only note and pedal events matter. */
  apply(e: InputEvent): void
  /** MIDI numbers sounding now, lowest first: keys down, plus released ones the pedal holds. */
  notes(): number[]
  reset(): void
}

/**
 * The notes sounding now. The sustain pedal counts only while `pedalMode()` says 'sustain'
 * (in Bend and Glide-hold modes it does something else), read at each `notes()` call so a mode
 * change takes effect at once (notes released under the pedal in another mode then show as
 * sustained, by design). The pedal is down if any MIDI channel's is (handled by the parser).
 * shortcut: notes are keyed by number, not source, so one source's note-off frees the note for
 * all; key by source if two sources are ever played at once in a drill.
 */
export function createHeldNotes(pedalMode: () => PedalMode): HeldNotes {
  const down = new Set<number>()
  const sustained = new Set<number>()
  let pedal = false
  return {
    apply(e) {
      if (e.kind === 'noteOn') {
        down.add(e.note)
        sustained.delete(e.note)
      } else if (e.kind === 'noteOff') {
        // a stray note-off (never down) must not become a held note
        if (down.delete(e.note) && pedal) sustained.add(e.note)
      } else if (e.kind === 'pedal') {
        pedal = e.down
        if (!pedal) sustained.clear()
      }
    },
    notes() {
      const all = pedalMode() === 'sustain' && pedal ? [...down, ...sustained] : [...down]
      return all.sort((a, b) => a - b)
    },
    reset() {
      down.clear()
      sustained.clear()
      pedal = false
    },
  }
}

// ---- Chords ----

/** How strictly a chord must be played. */
export type ChordMode =
  /** Same pitch classes, any octave, any order, doublings allowed (the default). */
  | { kind: 'pcs' }
  /** As 'pcs', and the lowest note is the chord's `inversion`th tone (0 root, 1 third, ...). */
  | { kind: 'inversion'; inversion: number }
  /**
   * As 'pcs', but the root (the first tone) may be left out: a soul voicing (P3-T3). With
   * `lowest`, that tone is the lowest note: a rootless A (the 3rd) or B (the 7th) shape (P10-T5).
   */
  | { kind: 'rootless'; lowest?: number }
  /** Exactly these MIDI notes, no more or fewer. */
  | { kind: 'register'; notes: number[] }

export interface ChordCheck {
  ok: boolean
  /** Target pitch classes not being played. */
  missing: number[]
  /** Played pitch classes that aren't in the target. */
  extra: number[]
  /** False in 'inversion' mode when the right pitch classes sit on the wrong bass note. */
  bassOk: boolean
}

const sorted = (s: Iterable<number>) => [...s].sort((a, b) => a - b)

/** Checks held MIDI notes against a chord's pitch classes (root first). Nothing held: not ok. */
export function checkChord(
  held: readonly number[],
  tones: readonly number[],
  mode: ChordMode = { kind: 'pcs' },
): ChordCheck {
  const played = new Set(held.map(pc))
  const target = new Set(tones)
  const optional = mode.kind === 'rootless' ? tones[0] : null
  const missing = sorted([...target].filter((p) => !played.has(p) && p !== optional))
  const extra = sorted([...played].filter((p) => !target.has(p)))
  const sameSet = held.length > 0 && !missing.length && !extra.length
  if (mode.kind === 'register') {
    const want = sorted(mode.notes)
    const have = sorted(new Set(held))
    // exact notes, so `ok` can be false with `missing` and `extra` both empty (right pitch classes,
    // wrong octave); `bassOk` just mirrors `ok` here.
    const exact =
      have.length > 0 && have.length === want.length && have.every((n, i) => n === want[i])
    return { ok: exact, missing, extra, bassOk: exact }
  }
  const lowest =
    mode.kind === 'inversion' ? mode.inversion : mode.kind === 'rootless' ? mode.lowest : undefined
  const bassOk =
    lowest === undefined || (held.length > 0 && pc(Math.min(...held)) === tones[lowest])
  return { ok: sameSet && bassOk, missing, extra, bassOk }
}

/**
 * What the held notes spell, for "you played G6": tonal's candidates, best first, bass first
 * ("Em7/G" after "G6" for G B D E). Names come from `names` (12 pitch-class names, index = pitch
 * class, as `noteNames` in src/music/spelling.ts gives) or sharps. Empty when nothing matches.
 * shortcut: assumes a perfect fifth isn't dropped, so a rootless shell may name nothing.
 */
export function detectChord(held: readonly number[], names?: readonly string[]): string[] {
  const seen = new Set<number>()
  const spelled: string[] = []
  for (const n of sorted(held)) {
    if (seen.has(pc(n))) continue
    seen.add(pc(n))
    spelled.push(
      names
        ? names[pc(n)]!.replaceAll('♭', 'b').replaceAll('♯', '#')
        : Note.pitchClass(Note.fromMidiSharps(n)),
    )
  }
  if (spelled.length < 2) return []
  const found = Chord.detect(spelled)
  const slash = slashTriad(spelled, found)
  return slash ? [slash, ...found] : found
}

/** The everyday chords: when tonal finds one of these holding the bass, the shape is that chord. */
const PLAIN = new Set([
  'M',
  'm',
  'dim',
  'aug',
  '6',
  'm6',
  '7',
  'maj7',
  'm7',
  'm7b5',
  'dim7',
  'mMaj7',
])

/**
 * A triad over a bass that isn't one of its tones (F over G: "FM/G"), named first unless one of
 * tonal's names is an everyday chord the bass belongs to, so Cmaj7, C6 and a seventh's own
 * inversion (D7/C, C7 over A♯) stay, whatever tonal's order in the key.
 */
function slashTriad(spelled: readonly string[], found: readonly string[]): string | null {
  if (spelled.length !== 4) return null
  const bass = Note.chroma(spelled[0]!)
  const everyday = found.some((name) => {
    const c = Chord.get(name.split('/')[0]!)
    return PLAIN.has(c.aliases[0]!) && c.notes.some((n) => Note.chroma(n) === bass)
  })
  if (everyday) return null
  const triad = Chord.detect(spelled.slice(1)).find((n) =>
    ['M', 'm', 'dim', 'aug'].includes(Chord.get(n).aliases[0]!),
  )
  return triad ? `${triad.split('/')[0]}/${spelled[0]}` : null
}

const INTERVALS = [
  'octave',
  'minor 2nd',
  'major 2nd',
  'minor 3rd',
  'major 3rd',
  'perfect 4th',
  'tritone',
  'perfect 5th',
  'minor 6th',
  'major 6th',
  'minor 7th',
  'major 7th',
]
/** Each of INTERVALS as tonal spells it; the tritone has none, either spelling being right. */
const SPELLED = ['1P', '2m', '2M', '3m', '3M', '4P', null, '5P', '6m', '6M', '7m', '7M']

/**
 * The names to spell held notes by: with two pitch classes, the upper one is spelled by the
 * interval the readout names from the lower (D and F♯ read "major 3rd", so F♯, never G♭, from
 * the P4-T19 audit); otherwise, and where that would need a double accidental, `names`.
 */
export function heldNames(held: readonly number[], names: readonly string[]): readonly string[] {
  const pcs = [...new Set(sorted(held).map(pc))]
  const interval = pcs.length === 2 ? SPELLED[pc(pcs[1]! - pcs[0]!)] : null
  if (!interval) return names
  const lower = names[pcs[0]!]!.replaceAll('♭', 'b').replaceAll('♯', '#')
  const upper = Note.transpose(lower, interval)
  if (/bb|##/.test(upper)) return names
  return names.map((n, p) => (p === pcs[1] ? pretty(upper) : n))
}

// Degrees count from the major scale in every mode, as the Roman numerals in harmony.ts do.
const NUMERALS = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♭V', 'V', '♭VI', 'VI', '♭VII', 'VII']

/**
 * What the readout calls the held notes (P2-T9): one note's name, two pitch classes' interval
 * (lowest note up, within the octave), or the chord with its bass as a slash chord ("Em/G"),
 * spelled by `names` (as for detectChord). With a key, a chord also gets its Roman numeral there
 * ("vi", "ii7"), written as Learn's titles are, less a slash chord's bass. The name is empty when nothing is held or no chord
 * fits. `also` is a second name the same notes have (P8-T2): C E G A is C6, also Am7/C.
 * shortcut: a chord quality Learn has no numeral for (numeralOf gives null) gets its bare degree
 * and triad case; teach numeralOf the quality to extend it.
 */
export function nameHeld(
  held: readonly number[],
  names: readonly string[],
  key: Key | null,
): { name: string; numeral: string | null; also: string | null } {
  const notes = sorted(held)
  const pcs = [...new Set(notes.map(pc))]
  const none = { numeral: null, also: null }
  if (pcs.length === 0) return { name: '', ...none }
  if (pcs.length === 1) return { name: names[pcs[0]!]!, ...none }
  if (pcs.length === 2) return { name: INTERVALS[pc(pcs[1]! - pcs[0]!)]!, ...none }
  const all = detectChord(notes, names)
  const found = all[0]
  if (!found) return { name: '', ...none }
  const name = shown(found)
  const also = secondName(all)
  const chord = Chord.get(found)
  if (!key || !chord.tonic) return { name, numeral: null, also }
  const root = Note.chroma(chord.tonic)!
  const step = pc(root - key.tonic)
  const learn = numeralOf(root, qualityOf(chord.aliases[0] ?? ''), key)
  const written = learn === null ? null : numeralText(learn)
  // a diminished chord off the key's notes, as charts write it: the degree below raised (P8-T3);
  // not a half-diminished one, which numeralOf writes on its own degree
  if (written && /^dim/.test(qualityOf(chord.aliases[0] ?? '')) && raisedDim(step, key.mode)) {
    // its root a sharp too, so the name agrees with the numeral (C♯dim7 · ♯i°, even in C minor)
    const sharp = pretty(Note.pitchClass(Note.fromMidiSharps(Note.chroma(chord.tonic)!)))
    return {
      name: name.replace(/^[A-G][♭♯]?/, sharp),
      numeral: written,
      also,
    }
  }
  const degree = NUMERALS[step]!
  const numeral =
    written ??
    (chord.quality === 'Minor'
      ? degree.toLowerCase()
      : chord.quality === 'Diminished'
        ? `${degree.toLowerCase()}°`
        : chord.quality === 'Augmented'
          ? `${degree}+`
          : degree)
  return { name, numeral, also }
}

/** A chord name as the readout writes it: a major triad as its root alone. */
const shown = (found: string) => pretty(jazzNamed(found)).replace(/^([A-G][♭♯]?)M(?=\/|$)/, '$1')

/** tonal's name with a jazz quality as charts write it (P10-T1): C6add9 is C6/9, G7♯5♯9 G7alt. */
function jazzNamed(found: string): string {
  const [head, bass] = found.split('/')
  const c = Chord.get(head!)
  const q = c.aliases[0] ?? ''
  return qualityOf(q) === q ? found : `${c.tonic}${qualityOf(q)}${bass ? `/${bass}` : ''}`
}

/** A name's chord type before any slash ("m7" for Am7/C). */
const kindOf = (name: string) => Chord.get(name.split('/')[0]!).aliases[0] ?? ''

/**
 * The held notes' second name: tonal's next everyday chord (PLAIN) of another kind than the
 * first, so C6 is also Am7/C and Dm7 also F6/D, while a symmetric chord's own inversions (Cdim7
 * as E♭dim7/C) and rarer names (Em♯5/C for C E G, Fsus2/C for Csus4) give none.
 */
function secondName(found: readonly string[]): string | null {
  const first = kindOf(found[0]!)
  const next = found.slice(1).find((n) => PLAIN.has(kindOf(n)) && kindOf(n) !== first)
  return next ? shown(next) : null
}

// ---- Scales ----

/** A note as played: MIDI number and performance time in ms. */
export interface PlayedNote {
  note: number
  time: number
}

export interface ScaleOptions {
  /**
   * 'any' (default): the same shape from any starting octave, the first note being the root's
   * pitch class. 'exact': the target's own MIDI numbers.
   */
  register?: 'any' | 'exact'
  /** Check the notes are in time at this tempo. */
  bpm?: number
  /** Beats between notes when `bpm` is set: 1 for quarters (default), 0.5 for eighths. */
  noteBeats?: number
}

/** Starting values; the gap between two notes may be this fraction off the target gap. */
export const SCALE_TIMING = { tolerance: 0.35 }

export interface ScaleCheck {
  /** 'partial' while the run is still right and unfinished, 'wrong' at the first slip, else 'done'. */
  status: 'partial' | 'wrong' | 'done'
  /** How many leading notes were right. */
  matched: number
  /** The note that was expected where it went wrong (a MIDI number, or a pitch class in 'any'
   *  register before the first note lands); null otherwise. */
  expected: number | null
  /** With a tempo set: the run's measured tempo and whether every gap was in time. */
  timing: { bpm: number; inTime: boolean } | null
  /** Done, and in time when a tempo is set. */
  ok: boolean
}

const median = (xs: number[]) => {
  const s = sorted(xs)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

/**
 * Checks the notes played, in order, against an ordered target (MIDI numbers). Call it again as
 * notes arrive: it judges the first target.length notes and ignores any after. A wrong note stays
 * wrong for the same `played`: the caller starts a new array to retry. A repeated key is a slip.
 * An empty target is not a drill (callers don't pass one).
 */
export function checkScale(
  played: readonly PlayedNote[],
  target: readonly number[],
  opts: ScaleOptions = {},
): ScaleCheck {
  const exact = opts.register === 'exact'
  const base = played[0] ? played[0].note - target[0]! : 0
  let matched = 0
  let expected: number | null = null
  for (let i = 0; i < Math.min(played.length, target.length); i++) {
    const want = exact ? target[i]! : target[i]! + base
    // 'any' register: the first note must still be the root's pitch class (shape, not octave).
    const ok = exact || i > 0 ? played[i]!.note === want : pc(played[i]!.note) === pc(target[0]!)
    if (!ok) {
      expected = !exact && i === 0 ? pc(target[0]!) : want
      break
    }
    matched++
  }
  const done = matched === target.length
  const status = expected !== null ? 'wrong' : done ? 'done' : 'partial'

  let timing: ScaleCheck['timing'] = null
  if (opts.bpm && matched > 1) {
    const gap = (60000 / opts.bpm) * (opts.noteBeats ?? 1)
    const gaps = played.slice(1, matched).map((p, i) => p.time - played[i]!.time)
    timing = {
      // at least 1 ms, so notes sharing a timestamp give a huge tempo, not Infinity
      bpm: Math.round((60000 * (opts.noteBeats ?? 1)) / Math.max(1, median(gaps))),
      inTime: gaps.every((g) => Math.abs(g - gap) <= gap * SCALE_TIMING.tolerance),
    }
  }
  return {
    status,
    matched,
    expected,
    timing,
    ok: done && (!opts.bpm || (timing?.inTime ?? false)),
  }
}

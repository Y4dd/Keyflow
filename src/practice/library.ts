// The chord and scale library (P2-T10): what the Learn view shows for a root and a chord or
// scale. Pure: no DOM, no Tone, no React. The vocabulary is the curriculum's, the notes come
// from the drills (so "Drill this" opens exactly the item shown), and the degrees from tonal.

import { ChordType, Interval, Note, Scale } from 'tonal'
import { chord, sequence, type SimEvent } from '../input/sim/script.ts'
import type { Degree } from '../music/degrees.ts'
import { chordOf, pc, type Key, type KeyMode } from '../music/harmony.ts'
import { keyName, pretty } from '../music/spelling.ts'
import { CURRICULUM } from './curriculum.ts'
import { CHORDS, drillOf, SCALES } from './drills.ts'

/** The curriculum's root spellings, so a library item is the curriculum's own item ID. */
export const ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

export type LibraryType = 'chord' | 'scale'

/** The curriculum's chord and scale qualities, in the order they unlock, grouped by track. */
export const LIBRARY = (
  [
    ['Triads', 'triads', 'chord'],
    ['7th chords', 'sevenths', 'chord'],
    ['Scales', 'scales', 'scale'],
  ] as const
).map(([group, track, type]) => ({
  group,
  type: type as LibraryType,
  qualities: [
    ...new Set(
      CURRICULUM.filter((u) => u.track === track).flatMap((u) =>
        u.items.map((i) => i.split(':')[2]!),
      ),
    ),
  ],
}))

export interface Pick {
  /** Any spelling ("Gb", "Cb"); the item ID uses the curriculum's (ROOTS) for its pitch class. */
  root: string
  type: LibraryType
  quality: string
  /** 0 = root position; ignored for scales. */
  inversion: number
}

/** The key Learn browses, its own state (P2-T20): its seven chords stay while you pick one. */
export interface LibraryKey {
  /** Any spelling, like Pick's root. */
  tonic: string
  mode: KeyMode
}

export interface Tone {
  note: number
  name: string
  /** "R", "♭3", "5", "♭7". */
  degree: string
  /** Its tag's colour (P4-T7). */
  tag: Degree
}

export interface Diatonic {
  /** "♭VII", "ii°". */
  numeral: string
  /** "Gm", "B♭", "A°", spelled in the key. */
  symbol: string
  /** What clicking it shows: the chord in root position, with the curriculum's root spelling. */
  pick: Pick
}

export interface Entry {
  /** The item "Drill this" opens. */
  item: string
  /** "E♭ minor, 1st inversion", "A minor pentatonic". */
  title: string
  /** "Minor: root, +3 half-steps, +4 half-steps", the words Build it uses. */
  formula: string
  /** The notes on the keys, low to high. */
  tones: Tone[]
  /** How many inversions the chord has (its tone count); 0 for a scale. */
  inversions: number
  /** The key ("E♭ minor"), its diatonic triads by Roman numeral, and which one is shown (-1). */
  key: { name: string; chords: Diatonic[]; shown: number }
  /** Hear it: a chord block then broken, a scale up and down; times from HEAR_BPM. */
  hear: SimEvent[]
}

/** Hear it's tempo: an eighth note per step. */
export const HEAR_BPM = 100
const STEP = 60000 / HEAR_BPM / 2

const NUMERALS: Record<KeyMode, string[]> = {
  major: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
  minor: ['i', 'ii°', 'bIII', 'iv', 'v', 'bVI', 'bVII'],
}
/** The key's chords while a 7th is shown (P3-T9), natural minor like the triads. */
const SEVENTHS: Record<KeyMode, string[]> = {
  major: ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7'],
  minor: ['i7', 'iiø7', 'bIIImaj7', 'iv7', 'v7', 'bVImaj7', 'bVII7'],
}
/** tonal's chord type id ("M", "m7b5") to the curriculum's quality ("maj", "m7b5"). */
// shortcut: only CHORDS' qualities, so a groove numeral like 13 or 7#9 throws; add it to CHORDS when a groove uses one
const QUALITY_ID: Record<string, string> = Object.fromEntries(
  Object.entries(CHORDS).map(([id, q]) => [q.tonal, id]),
)
const SUFFIX: Record<string, string> = { M: '', m: 'm', dim: '°' }

/** "R", "♭3", "♯5" from a tonal interval ("1P", "3m", "5A"). */
function degreeOf(interval: string): string {
  const { num, alt } = Interval.get(interval)
  if (num === 1 || num === 8) return 'R'
  return (alt < 0 ? '♭'.repeat(-alt) : '♯'.repeat(alt)) + num
}

const plain = (name: string) => name.replace('♭', 'b').replace('♯', '#')
/** The curriculum's spelling of a root's pitch class. */
export const idRoot = (root: string) => ROOTS[Note.chroma(root)!]!

/**
 * A key's name and its chords for some Roman numerals, its tonic spelled as Jam spells it (C♯
 * minor, not D♭ minor) and each chord in the key's spelling.
 */
function chordsInKey(key: Key, numerals: readonly string[]): Omit<Entry['key'], 'shown'> {
  const root = plain(keyName(key))
  return {
    name: pretty(root) + (key.mode === 'minor' ? ' minor' : ' major'),
    chords: numerals.map((numeral) => {
      const d = drillOf(`rn:${root}:${key.mode}:${numeral}`)
      const c = chordOf(numeral, key.tonic)
      const name = d.names[c.root]!
      return {
        numeral: numeral.replace(/^b/, '♭'),
        symbol: name + (SUFFIX[c.quality] ?? pretty(c.quality)),
        // the key's spelling, so the chip shows what it said (C♭ in E♭ minor, not B)
        pick: { root: plain(name), type: 'chord', quality: QUALITY_ID[c.quality]!, inversion: 0 },
      }
    }),
  }
}

/** A key's seven triads, or its seven diatonic 7ths. */
export const keyOf = (tonic: string, mode: KeyMode, sevenths = false) =>
  chordsInKey({ tonic: Note.chroma(tonic)!, mode }, (sevenths ? SEVENTHS : NUMERALS)[mode])

/** A groove's own chords (P3-T9), each once, in its key (pass the transposed tonic). */
export const grooveChords = (key: Key, rns: readonly string[]) =>
  chordsInKey(key, [...new Set(rns)])

export function libraryEntry({ root, type, quality, inversion }: Pick, k: LibraryKey): Entry {
  const sevenths =
    type === 'chord' &&
    ChordType.get(CHORDS[quality as keyof typeof CHORDS].tonal).intervals.length > 3
  const { name, chords } = keyOf(k.tonic, k.mode, sevenths)
  const shown =
    type === 'chord'
      ? chords.findIndex((c) => idRoot(c.pick.root) === idRoot(root) && c.pick.quality === quality)
      : -1
  const key = { name, chords, shown }
  if (type === 'scale') {
    const s = SCALES[quality as keyof typeof SCALES]
    const d = drillOf(`scale:${root}:${quality}:updown1`)
    if (d.kind !== 'scale') throw new Error('unreachable')
    const intervals = Scale.get(s.tonal).intervals
    const up = d.target.slice(0, intervals.length + 1)
    return {
      item: `scale:${idRoot(root)}:${quality}:asc1`,
      title: `${pretty(root)} ${s.word}`,
      // the top root closes the octave, so the last step is the one back up to it; steps listed
      // bare, as the scale hint says them, so a seven-note scale stays on one line (P2-T28)
      formula: `${s.word[0]!.toUpperCase() + s.word.slice(1)}: root, ${up
        .slice(1)
        .map((n, i) => `+${n - up[i]!}`)
        .join(', ')} half-steps`,
      tones: up.map((note, i) => ({
        note,
        name: d.names[pc(note)]!,
        degree: degreeOf(intervals[i] ?? '8P'),
        tag: d.degrees.get(pc(note))!,
      })),
      inversions: 0,
      key,
      hear: sequence(d.target, { stepMs: STEP, gateMs: STEP * 0.9 }),
    }
  }
  const q = CHORDS[quality as keyof typeof CHORDS]
  const intervals = ChordType.get(q.tonal).intervals
  const seventh = intervals.length > 3
  const variant = inversion === 0 ? (seventh ? 'any' : 'root') : `inv${inversion}`
  const item = `chord:${idRoot(root)}:${quality}:${variant}`
  const d = drillOf(`chord:${root}:${quality}:${variant}`)
  if (d.kind !== 'chord') throw new Error('unreachable')
  const inKey = chords[shown]
  return {
    item,
    // "Fm, the iv chord in C minor": the key's own symbol, then the inversion the prompt names
    title: inKey
      ? `${inKey.symbol}${inversion === 0 ? '' : d.prompt.slice(d.chordName.length)}, the ${inKey.numeral} chord in ${name}`
      : inversion === 0
        ? d.chordName
        : d.prompt,
    formula: `${q.word}: ${d.formula}`,
    tones: d.answer.map((note) => ({
      note,
      name: d.names[pc(note)]!,
      degree: degreeOf(intervals[d.tones.indexOf(pc(note))]!),
      tag: d.degrees.get(pc(note))!,
    })),
    inversions: intervals.length,
    key,
    hear: [
      ...chord(d.answer, { holdMs: STEP * 4 }),
      ...sequence(d.answer, { at: STEP * 5, stepMs: STEP, gateMs: STEP * 0.9 }),
    ],
  }
}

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
import { WHITE_KEYS } from './why.ts'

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
  /** A scale's step up to it from the note before: "W", "H" or "1½" (P4-T11). */
  step?: string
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
  /** The notes on the keys, low to high. */
  tones: Tone[]
  /** How it's built, in a few plain sentences with its note names (P4-T11). */
  explain: string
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

const plain = (name: string) => name.replaceAll('♭', 'b').replaceAll('♯', '#')
const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`
/** "a", "a and b", "a, b and c". */
const and = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`
const STEPS: Record<number, string> = { 1: 'H', 2: 'W', 3: '1½' }

/**
 * How a chord or scale differs from its root's major scale (P4-T11), each a clause: "the 3rd
 * and 7th a half-step down (A♭ and E♭, not A and E)", "the ♭5, G♭, added beside the 5th", and
 * for a scale "no 2nd or 6th". `nameAt` spells a tone as the keys do.
 */
function againstMajor(
  root: string,
  intervals: readonly string[],
  nameAt: (interval: string) => string,
  scale: boolean,
): string[] {
  const all = intervals.map((i) => Interval.get(i))
  const natural = (i: (typeof all)[number]) => all.some((j) => j.num === i.num && j.alt === 0)
  // a G♯ root's major 3rd is B♯, its 7th F𝄪: a chord's names turn double accidentals into the plain
  // note, as the drills spell; a scale's keep the degree's name (drills.ts), so the two lists agree
  const major = (num: number) => {
    const n = Note.transpose(
      plain(root),
      `${num}${[1, 4, 5].includes(((num - 1) % 7) + 1) ? 'P' : 'M'}`,
    )
    return pretty(!scale && /bb|##/.test(n) ? Note.simplify(n) : n)
  }
  const out: string[] = []
  for (const dir of [-1, 1]) {
    const xs = all.filter((i) => Math.sign(i.alt!) === dir && !natural(i))
    if (xs.length)
      out.push(
        `the ${and(xs.map((i) => ordinal(i.num!)))} a half-step ${dir < 0 ? 'down' : 'up'} (${and(xs.map((i) => nameAt(i.name!)))}, not ${and(xs.map((i) => major(i.num!)))})`,
      )
  }
  for (const i of all.filter((i) => i.alt !== 0 && natural(i)))
    out.push(`the ${degreeOf(i.name!)}, ${nameAt(i.name!)}, added beside the ${ordinal(i.num!)}`)
  const left = [2, 3, 4, 5, 6, 7].filter((n) => !all.some((i) => i.num === n))
  if (scale && left.length) out.push(`no ${left.map(ordinal).join(' or ')}`)
  return out
}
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
    const root0 = d.names[pc(up[0]!)]!
    const steps = up.slice(1).map((n, i) => STEPS[n - up[i]!] ?? String(n - up[i]!))
    const changes = againstMajor(
      root0,
      intervals,
      (i) => d.names[pc(up[0]! + Interval.semitones(i)!)]!,
      true,
    )
    return {
      item: `scale:${idRoot(root)}:${quality}:asc1`,
      title: `${pretty(root)} ${s.word}`,
      tones: up.map((note, i) => ({
        note,
        name: d.names[pc(note)]!,
        degree: degreeOf(intervals[i] ?? '8P'),
        tag: d.degrees.get(pc(note))!,
        ...(i > 0 && { step: steps[i - 1]! }),
      })),
      explain: `Steps up: ${steps.join(' ')} (${[
        ['W', 'W a whole step, two half-steps'],
        ['H', 'H a half step'],
        ['1½', '1½ three half-steps'],
      ]
        .flatMap(([k, words]) => (steps.includes(k!) ? [words] : []))
        .join('; ')}). ${
        changes.length
          ? `Against ${root0} major: ${changes.join('; ')}.`
          : 'The other scales and the chords here are measured against it.'
      }`,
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
  const nums = intervals.map((i) => Interval.get(i).num!)
  const ords = and(nums.map(ordinal))
  const rootName = d.names[d.tones[0]!]!
  const changes = againstMajor(
    rootName,
    intervals,
    (i) => d.names[pc(d.tones[0]! + Interval.semitones(i)!)]!,
    false,
  )
  // the bass the keys show, so the words can't name another inversion
  const bass = d.tones.indexOf(pc(d.answer[0]!))
  const bassName = d.names[pc(d.answer[0]!)]!
  return {
    item,
    // "Fm, the iv chord in C minor": the key's own symbol, then the inversion the prompt names
    title: inKey
      ? `${inKey.symbol}${inversion === 0 ? '' : d.prompt.slice(d.chordName.length)}, the ${inKey.numeral} chord in ${name}`
      : inversion === 0
        ? d.chordName
        : d.prompt,
    tones: d.answer.map((note) => ({
      note,
      name: d.names[pc(note)]!,
      degree: degreeOf(intervals[d.tones.indexOf(pc(note))]!),
      tag: d.degrees.get(pc(note))!,
    })),
    // the stack, what the quality changes in it, then the bass: kept to about three lines, since
    // Learn's view can't scroll (P4-T11)
    explain: `${q.word}: the ${ords} of ${rootName} major, ${
      nums.includes(3)
        ? `every other note${nums.includes(9) ? ' (the 9th: the 2nd an octave up)' : ''}`
        : `the ${ordinal(nums[1]!)} in place of the 3rd`
    }${changes.length ? `, with ${changes.join('; ')}` : ''}. ${
      bass === 0 ? 'Root position' : `${ordinal(bass)} inversion`
    }: the ${bass === 0 ? 'root' : ordinal(nums[bass]!)}, ${bassName}, is lowest.${
      // P4-T18: the white-key map lives here and with the contrast drill, not in a miss
      WHITE_KEYS[q.tonal] ? ` On the white keys alone, ${WHITE_KEYS[q.tonal]}.` : ''
    }`,
    inversions: intervals.length,
    key,
    hear: [
      ...chord(d.answer, { holdMs: STEP * 4 }),
      ...sequence(d.answer, { at: STEP * 5, stepMs: STEP, gateMs: STEP * 0.9 }),
    ],
  }
}

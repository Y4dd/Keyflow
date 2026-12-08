// The progression library (P3-T4): chord changes as Roman numerals, so one entry serves every key.
// Pure: no DOM, no Tone. A `prog:<progression>:<key>` item (docs/learning-design.md) is one
// progression in one key; `progOf` turns its ID into chords for the comping run (P3-T11).

import { Note } from 'tonal'
import { chordOf, type Chord } from './harmony.ts'

export interface Progression {
  /** The item ID's middle segment; no colons. */
  id: string
  title: string
  /** One chord per entry, in the key's tonic-relative numerals (harmony.chordOf reads them). */
  numerals: readonly string[]
  /** The key the item's key segment names: a minor progression reads D as D minor. */
  mode: 'major' | 'minor'
  /** A jazz shape every chord must be played in (P10-T5): a shell, or rootless A or B. */
  voicing?: VoicingShape
}

/** A shell is the root under its 3rd and 7th; rootless is the A (from the 3rd) or B (from the 7th)
 *  shape of 3rd, 5th, 7th and 9th (music/voicing.ts). */
export type VoicingShape = 'shell' | 'rootless'

export const PROGRESSIONS: readonly Progression[] = [
  { id: 'dorian-vamp', title: 'Dorian funk vamp', numerals: ['i7', 'IV7'], mode: 'minor' },
  { id: 'ii-V-I', title: 'ii–V–I', numerals: ['ii7', 'V7', 'Imaj7'], mode: 'major' },
  {
    id: 'turnaround',
    title: 'I–vi–ii–V turnaround',
    numerals: ['Imaj7', 'vi7', 'ii7', 'V7'],
    mode: 'major',
  },
  {
    id: 'neo-descent',
    title: 'Neo-soul descent',
    numerals: ['IVmaj7', 'iii7', 'ii7', 'Imaj7'],
    mode: 'major',
  },
  { id: 'minor-iv', title: 'Minor i–iv', numerals: ['i7', 'iv7'], mode: 'minor' },
  { id: 'maj-IV', title: 'Major I–IV', numerals: ['Imaj7', 'IVmaj7'], mode: 'major' },
  // P8-T3: a chord's own V7 (VI7 is the V7 of ii) and a diminished 7th passing up a half step
  {
    id: 'soul-VI7',
    title: 'I–VI7–ii–V',
    numerals: ['Imaj7', 'VI7', 'ii7', 'V7'],
    mode: 'major',
  },
  {
    id: 'passing-dim',
    title: 'I–♯i°7–ii–V',
    numerals: ['Imaj7', '#i°7', 'ii7', 'V7'],
    mode: 'major',
  },
  {
    id: 'soul-chain',
    title: 'iii–VI7–ii–V chain',
    numerals: ['iii7', 'VI7', 'ii7', 'V7'],
    mode: 'major',
  },
  {
    id: 'rising-dim',
    title: 'I–I7–IV–♯iv°7',
    numerals: ['Imaj7', 'I7', 'IVmaj7', '#iv°7'],
    mode: 'major',
  },
  // P8-T4: a major triad over the note 2 keys above its root (F/G in C, a soft V; B♭/C over the tonic)
  {
    id: 'slash-V',
    title: 'ii–IV/5–I',
    numerals: ['ii7', 'IV/5', 'Imaj7'],
    mode: 'major',
  },
  {
    id: 'slash-vamp',
    title: 'I–♭VII/1 vamp',
    numerals: ['Imaj7', 'bVII/1'],
    mode: 'major',
  },
  // P10-T5: the ii–V–I in major and minor, each chord in one jazz shape (scored as that shape)
  {
    id: 'ii-V-I-shells',
    title: 'ii–V–I in shells',
    numerals: ['ii7', 'V7', 'Imaj7'],
    mode: 'major',
    voicing: 'shell',
  },
  {
    id: 'minor-ii-V-i-shells',
    title: 'Minor ii–V–i in shells',
    numerals: ['iiø7', 'V7b9', 'i7'],
    mode: 'minor',
    voicing: 'shell',
  },
  {
    id: 'ii-V-I-rootless',
    title: 'ii–V–I rootless',
    numerals: ['ii9', 'V9', 'Imaj9'],
    mode: 'major',
    voicing: 'rootless',
  },
  {
    id: 'minor-ii-V-i-rootless',
    title: 'Minor ii–V–i rootless',
    numerals: ['iiø7', 'V7b9', 'i9'],
    mode: 'minor',
    voicing: 'rootless',
  },
]

/** The curriculum's root spellings: the grooves' keys first, then around the circle of fifths. */
export const PROG_KEYS = ['D', 'Eb', 'Db', 'F', 'C', 'G', 'A', 'E', 'B', 'F#', 'Ab', 'Bb']

export const progItemsOf = (p: Progression) => PROG_KEYS.map((k) => `prog:${p.id}:${k}`)

/** A progression item read back: the progression, the key's tonic as a pitch class, its chords. */
export function progOf(item: string): {
  progression: Progression
  key: string
  tonic: number
  chords: Chord[]
} {
  const [type, id, key, ...extra] = item.split(':')
  const progression = PROGRESSIONS.find((p) => p.id === id)
  const tonic = key !== undefined && PROG_KEYS.includes(key) ? Note.chroma(key) : undefined
  if (type !== 'prog' || !progression || tonic === undefined || extra.length)
    throw new Error(`Not a progression item: "${item}"`)
  return {
    progression,
    key: key!,
    tonic,
    chords: progression.numerals.map((rn) => chordOf(rn, tonic)),
  }
}

/** The item for a progression in the key with tonic `tonic` (a pitch class), as PROG_KEYS spells it. */
export const progItem = (id: string, tonic: number): string =>
  `prog:${id}:${PROG_KEYS.find((k) => Note.chroma(k) === ((tonic % 12) + 12) % 12)!}`

/** The key after the one with tonic `tonic` in PROG_KEYS' order, as a tonic: B♭ comes round to D. */
export const nextProgKey = (tonic: number): number => {
  const at = PROG_KEYS.findIndex((k) => Note.chroma(k) === ((tonic % 12) + 12) % 12)
  return Note.chroma(PROG_KEYS[(at + 1) % PROG_KEYS.length]!)!
}

// The chord and scale library (P2-T10): what the Learn view shows for a root and a chord or
// scale. Pure: no DOM, no Tone, no React. The vocabulary is the curriculum's, the notes come
// from the drills (so "Drill this" opens exactly the item shown), and the degrees from tonal.

import { ChordType, Interval, Note, RomanNumeral, Scale } from 'tonal'
import { checkChord, type ChordMode } from '../analysis/recognize.ts'
import { chord, sequence, type SimEvent } from '../input/sim/script.ts'
import { degreeOfNumber, type Degree } from '../music/degrees.ts'
import {
  chordOf,
  KEY_SEVENTHS,
  pc,
  SECONDARY_DOMINANTS,
  type Key,
  type KeyMode,
  type ScaleId,
} from '../music/harmony.ts'
import { PROGRESSIONS, type Progression } from '../music/progressions.ts'
import { keyName, numeralText, pretty } from '../music/spelling.ts'
import { voiceLead } from '../music/voicing.ts'
import { CURRICULUM } from './curriculum.ts'
import { CHORDS, drillOf, formulaOf, liftOver, SCALES, withNinth } from './drills.ts'
import { keysUp, WHITE_KEYS } from './why.ts'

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

/** A key's secondary dominant (P8-T3): another chord's own V7, and that chord. */
export interface Secondary extends Diatonic {
  to: Diatonic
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
  /**
   * The key ("E♭ minor"), its diatonic triads by Roman numeral, and which one is shown (-1); for a
   * chord, its secondary dominants too, and which of them is shown (-1).
   */
  key: { name: string; chords: Diatonic[]; shown: number; secondary: Secondary[]; second: number }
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

/**
 * How a chord or scale differs from its root's major scale (P4-T11), each a clause: "the 3rd
 * and 7th one key down (A♭ and E♭, not A and E)", "the ♭5, G♭, added beside the 5th", and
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
        `the ${and(xs.map((i) => ordinal(i.num!)))} one key ${dir < 0 ? 'down' : 'up'} (${and(xs.map((i) => nameAt(i.name!)))}, not ${and(xs.map((i) => major(i.num!)))})`,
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
function chordsInKey(
  key: Key,
  numerals: readonly string[],
): Omit<Entry['key'], 'shown' | 'secondary' | 'second'> {
  const root = plain(keyName(key))
  return {
    name: pretty(root) + (key.mode === 'minor' ? ' minor' : ' major'),
    chords: numerals.map((numeral) => {
      const d = drillOf(`rn:${root}:${key.mode}:${numeral}`)
      const c = chordOf(numeral, key.tonic)
      // a flat or raised degree off the key's notes keeps its accidental (♭III7 is E♭7 in C, not D♯7)
      const own = d.names[c.root]!
      const name =
        /^b/.test(numeral) && own.includes('♯')
          ? pretty(Note.pitchClass(Note.fromMidi(c.root)))
          : /^#/.test(numeral) && own.includes('♭')
            ? pretty(Note.pitchClass(Note.fromMidiSharps(c.root)))
            : own
      return {
        numeral: numeralText(numeral),
        symbol: name + (SUFFIX[c.quality] ?? pretty(c.quality)),
        // the key's spelling, so the chip shows what it said (C♭ in E♭ minor, not B)
        pick: { root: plain(name), type: 'chord', quality: QUALITY_ID[c.quality]!, inversion: 0 },
      }
    }),
  }
}

/** A key's seven triads, or its seven diatonic 7ths. */
export const keyOf = (tonic: string, mode: KeyMode, sevenths = false) =>
  chordsInKey({ tonic: Note.chroma(tonic)!, mode }, (sevenths ? KEY_SEVENTHS : NUMERALS)[mode])

/** A key's secondary dominants, each with the chord it leads to. */
export function secondaryOf(tonic: string, mode: KeyMode): Secondary[] {
  const key = { tonic: Note.chroma(tonic)!, mode }
  const to = chordsInKey(
    key,
    SECONDARY_DOMINANTS[mode].map(([, t]) => t),
  ).chords
  return chordsInKey(
    key,
    SECONDARY_DOMINANTS[mode].map(([v]) => v),
  ).chords.map((c, i) => ({ ...c, to: to[i]! }))
}

/** The chord a V7 leads to, in root position, its root a 5th below the V7's root as played. */
function resolution(played: readonly number[], root: number, to: Diatonic): number[] {
  const from = played.find((n) => pc(n) === root)! - 7 // every inversion still plays the root
  const q = CHORDS[to.pick.quality as keyof typeof CHORDS]
  return ChordType.get(q.tonal).intervals.map((i) => from + Interval.semitones(i)!)
}

/**
 * The library progressions that use a chord in a key (P8-T6): those of the key's mode with a chord
 * on its root holding all its notes, so the key row's triad ii finds ii7, and a 7th only itself
 * (I7 isn't Imaj7). A slash chord counts by its chord (F/G is F's).
 */
export function progressionsWith(p: Pick, k: LibraryKey): Progression[] {
  if (p.type !== 'chord') return []
  const root = Note.chroma(p.root)!
  const tones = ChordType.get(CHORDS[p.quality as keyof typeof CHORDS].tonal).intervals.map((i) =>
    pc(root + Interval.semitones(i)!),
  )
  // P10-T5's shaped runs repeat ii–V–I's chords in a voicing: the plain one stands for them here
  return PROGRESSIONS.filter(
    (g) =>
      g.mode === k.mode &&
      !g.voicing &&
      g.numerals.some((rn) => {
        const c = chordOf(rn, Note.chroma(k.tonic)!)
        return c.root === root && tones.every((t) => c.tones.includes(t))
      }),
  )
}

/**
 * A progression played once in a key, a chord to two beats at Hear it's tempo: each voice-led from
 * `low` (the split, with one) over its bass, a slash chord's own, in the octave under `low`.
 */
export function progressionHear(g: Progression, tonic: string, low: number): SimEvent[] {
  const chords = g.numerals.map((rn) => chordOf(rn, Note.chroma(tonic)!))
  return voiceLead(
    chords.map((c) => c.tones),
    low,
  ).flatMap((v, i) =>
    chord([low - 12 + pc((chords[i]!.bass ?? chords[i]!.root) - low), ...v], {
      at: i * STEP * 4,
      holdMs: STEP * 3.8,
    }),
  )
}

/** A 7th or 9th's 7th; a 7th's rootless 9th (P8-T7). */
const SEVENTH: Record<string, string> = {
  m7: 'm7',
  '7': '7',
  maj7: 'maj7',
  m9: 'm7',
  '9': '7',
  maj9: 'maj7',
}
const NINTH: Record<string, string> = { m7: 'm9', '7': '9', maj7: 'maj9' }
/** Chords whose shapes are their own, not a 7th's and its 9th's: [the shell's, rootless A and B's]. */
const OWN_SHAPES: Record<string, [string, string]> = { m7b5: ['m7b5', 'm7b5'], '7b9': ['7', '7b9'] }

/**
 * The voicings Learn offers to compare for a chord (P8-T7), as items, the ways comping plays it:
 * its 7th (a triad's in the key, a 7 out of it; the inversions are Learn's own chips), the 7th's rootless 9th, the slash chord comping puts in its
 * place (a major chord's triad 2 keys below its root, over it, B♭/C for C; a minor chord's 3rd, 5th and
 * 7th as a triad over the 4th, F/G for Dm7), and the 7th's guide tones. None for other chords.
 */
export function voicingsOf(p: Pick, k: LibraryKey): string[] {
  const s = seventhOf(p, k)
  if (!s) return []
  // spelled as the chord is (G♯m7 in F♯, its slash B/C♯), never a double flat or sharp
  const id = p.root
  const over = Note.transpose(id, s.minor ? '3m' : '-2M')
  const slash = Math.abs(Note.get(over).alt) > 1 ? Note.simplify(over) : over
  return [
    `chord:${id}:${s.seventh}:any`,
    `chord:${id}:${NINTH[s.seventh]}:rootless`,
    `chord:${slash}:maj:over2`,
    `chord:${id}:${s.seventh}:guide`,
  ]
}

/**
 * The jazz shapes Learn compares as a set of their own (P10-T5): the 7th's shell, then its rootless
 * 9th from the 3rd (A) and from the 7th (B); a half-diminished 7th's own, with its ♮9. Three, so all
 * are pinned. None for other chords.
 */
export function shapesOf(p: Pick, k: LibraryKey): string[] {
  const id = p.root
  const [shell, rootless] =
    p.type === 'chord' && p.quality in OWN_SHAPES
      ? OWN_SHAPES[p.quality]!
      : ((s) => (s ? [s.seventh, NINTH[s.seventh]!] : []))(seventhOf(p, k))
  return shell
    ? [
        `chord:${id}:${shell}:shell`,
        `chord:${id}:${rootless}:rootA`,
        `chord:${id}:${rootless}:rootB`,
      ]
    : []
}

/** A major or minor chord's 7th (a triad's in the key, a 7 out of it); null for other chords. */
function seventhOf(p: Pick, k: LibraryKey) {
  // a 7♭9's 9th is its own: G9's voicings aren't G7♭9's
  if (p.type !== 'chord' || p.quality in OWN_SHAPES) return null
  const r = Note.chroma(p.root)!
  const [, third, fifth] = ChordType.get(CHORDS[p.quality as keyof typeof CHORDS].tonal).intervals
  const minor = third === '3m'
  if (fifth !== '5P' || (third !== '3M' && !minor)) return null
  // a major triad's 7th in the key: maj7 on I and IV, 7 on V
  const inKey = keyOf(k.tonic, k.mode, true).chords.find(
    (c) => Note.chroma(c.pick.root) === r && (c.pick.quality === 'maj7' || c.pick.quality === '7'),
  )?.pick.quality
  return { minor, seventh: SEVENTH[p.quality] ?? (minor ? 'm7' : (inKey ?? '7')) }
}

/** A voicing's name, its drill's words (what "rootless" leaves out) and its notes, the right hand
 *  lifted by octaves over the split when there is one and a slash chord's bass left under it.
 *  Given the chord's 7th (voicingsOf's first), a slash chord also says why it's offered (P8-T10). */
export function voicingOf(item: string, split: number | null, seventh = '') {
  const d = drillOf(item)
  if (d.kind !== 'chord') throw new Error(`Not a chord voicing: "${item}"`)
  const bass = item.endsWith(':over2') ? d.answer.slice(0, 1) : []
  const hand = d.answer.slice(bass.length)
  const lift = split === null ? 0 : liftOver(hand[0]!, split)
  const quality = item.split(':')[2] as keyof typeof CHORDS
  // P10-T5: a dominant's rootless A or B with its 13th in the 5th's place, as Comp takes it
  const thirteen = /:root[AB]$/.test(item) && (quality === '9' || quality === '7b9')
  // P10-T8: its 13th's name, a 6th above the root in the drill's spelling (G9's E)
  const thirteenth = pretty(Note.pitchClass(Note.transpose(plain(d.names[d.tones[0]!]!), '6M')))
  return {
    item,
    label: d.prompt.replace(', root position', ''),
    detail:
      bass.length && seventh
        ? slashWhy(
            seventh,
            d.answer.slice(1).map((n) => d.names[pc(n)]!),
            d.names[pc(bass[0]!)]!,
          )
        : thirteen
          ? `${d.detail} ${THIRTEENTH}`
          : d.detail,
    notes: [...bass, ...hand.map((n) => n + lift)],
    /** The whole chord, a rootless or guide-tone voicing's root under it, for the live label's numeral. */
    chord:
      d.mode.kind === 'rootless' ? [hand[0]! - pc(hand[0]! - d.tones[0]!) - 12, ...hand] : d.answer,
    /** Its notes' names, low to high, in the drill's spelling. */
    names: d.answer.map((n) => d.names[pc(n)]!),
    /** As its drill checks it: a rootless or guide-tone root optional, a slash chord's bass lowest. */
    tones: d.tones,
    /** The same shape with another tone in one's place: a dominant's 13th for its 5th. */
    alt: thirteen ? d.tones.map((t, i) => (i === 2 ? pc(d.tones[0]! + 9) : t)) : undefined,
    /** The 13th form's names, low to high, for Slots to list when it's the one held (P10-T8). */
    altNames: thirteen
      ? d.answer.map((n) => (pc(n) === d.tones[2] ? thirteenth : d.names[pc(n)]!))
      : undefined,
    mode: d.mode,
    /** Its tones' names and degrees, for the keys to mark while it sounds (P8-T9); F/G's G is F's 9th, as its drill reads it. */
    labels: labelsOf(plain(d.names[d.tones[0]!]!), [
      // a ø7's rootless shape takes the ♮9, marked 9 as its drill reads it
      ...withNinth(
        ChordType.get(bass.length ? 'Madd9' : CHORDS[quality].tonal).intervals,
        item.split(':')[3]!,
      ),
      ...(thirteen ? ['13M'] : []),
    ]),
  }
}

/** A dominant's rootless shape, in Learn only: its drill keeps the 5th (P10-T5), so its words do too. */
export const THIRTEENTH =
  'On a dominant, the 13th (the 6th, an octave up) can take the 5th’s place.'

/**
 * Why a slash chord is offered for a chord (P8-T10), naming the keys it marks, in place of the
 * drill's hands: F A C over G is a minor 7th's top three over the root it leads to (Dm7 to G);
 * B♭ D F over C is the chord's own 7th with no 3rd, to stay on it. Short, as the compare has
 * little room under a 7th's two-line title in 3rd inversion (the fit test).
 */
function slashWhy(seventh: string, triad: readonly string[], bass: string): string {
  const [, root, quality] = seventh.split(':')
  const notes = `${triad.join(' ')} over ${bass}`
  if (quality === 'm7')
    return `${notes}: ${drillOf(seventh).prompt}’s top three on the ${bass} it leads to.`
  if (quality === '7' || quality === 'maj7') {
    const third = pretty(Note.transpose(root!, '3M'))
    return `${notes}: ${pretty(root!)}7 with no ${third}, to stay on ${pretty(root!)}.`
  }
  throw new Error(`No slash why for "${seventh}"`)
}

/** A chord's tones by pitch class, each with its name and degree ("♭3", "9") and its tag (P8-T9). */
export type Labels = ReadonlyMap<number, { name: string; degree: string; tag: Degree }>

/** Labels from a root's name and its intervals, each tone spelled from the root as the drills spell
 *  (a double sharp or flat as its plain note); a slash bass that isn't a tone is counted from the
 *  root, a 2nd, 4th or 6th as the 9th, 11th or 13th (IV/5's G is F's 9th). */
function labelsOf(rootName: string, intervals: readonly string[], bass?: number): Labels {
  const root = Note.chroma(rootName)!
  const all = [...intervals]
  if (bass !== undefined && !intervals.some((i) => pc(root + Interval.semitones(i)!) === bass)) {
    const i = Interval.fromSemitones(pc(bass - root))
    all.push([2, 4, 6].includes(Interval.get(i).num!) ? Interval.add(i, '8P')! : i)
  }
  return new Map(
    all.map((i) => {
      const p = pc(root + Interval.semitones(i)!)
      return [
        p,
        {
          name: pretty(spelled(Note.transpose(rootName, i))),
          degree: degreeOf(i),
          tag: degreeOfNumber(Interval.get(i).num!),
        },
      ]
    }),
  )
}

const spelled = (n: string) => (/bb|##/.test(n) ? Note.simplify(n) : n)

/** A progression's chords in a key (P8-T9), each root spelled up from the tonic by its numeral (B♭
 *  for ♭VII in C, F♯ for ♯i°7 in F) and its tones up from the root. */
export function progressionLabels(g: Progression, tonic: string, mode: KeyMode): Labels[] {
  const key = plain(keyName({ tonic: Note.chroma(tonic)!, mode }))
  return g.numerals.map((rn) => {
    const c = chordOf(rn, Note.chroma(tonic)!)
    const root = spelled(Note.transpose(key, RomanNumeral.get(rn.replace(/\/.*/, '')).interval!))
    return labelsOf(root, ChordType.get(c.quality).intervals, c.bass)
  })
}

/**
 * What a slash numeral in the progressions' titles means (P8-T8 audit, checklist 10), in the song
 * chart help's words and the key's notes: "…in C major, IV/5 is F over G, the key’s 5th note." The
 * list's first one, or null when none has one.
 */
export function slashLine(progs: readonly Progression[], k: LibraryKey): string | null {
  for (const g of progs) {
    // shortcut: a plain digit bass only (IV/5, ♭VII/1), as the library writes; match harmony's OVER
    // and say the accidental if a progression gets a /♭5
    const i = g.numerals.findIndex((rn) => /\/\d$/.test(rn))
    if (i < 0) continue
    const rn = g.numerals[i]!
    const c = chordOf(rn, Note.chroma(k.tonic)!)
    const l = progressionLabels(g, k.tonic, k.mode)[i]!
    const degree = ordinal(Number(rn.split('/')[1]))
    return `A slash puts a note in the bass, as a number counted from the key: in ${keyOf(k.tonic, k.mode).name}, ${numeralText(rn)} is ${l.get(c.root)!.name} over ${l.get(c.bass!)!.name}, the key’s ${degree} note.`
  }
  return null
}

/** The first chord holding every note held, or none with nothing held (P8-T9).
 *  shortcut: a triad after a 7th that holds it (vi7 then I) would read as the 7th; no library
 *  progression has one, so match by the chord change's timing if one is added. */
export const soundingIn = (held: readonly number[], chords: readonly Labels[]) =>
  held.length ? chords.find((l) => held.every((n) => l.has(pc(n)))) : undefined

/** The held notes a chord has, each marked with its name over its degree, as Learn marks its own. */
export const marksOf = (held: readonly number[], labels: Labels) =>
  new Map(
    held.flatMap((n) => {
      const l = labels.get(pc(n))
      return l
        ? [
            [
              n,
              {
                label: `${l.name}\n${l.degree}`,
                degree: l.tag,
              },
            ] as const,
          ]
        : []
    }),
  )

/** Voicings heard in turn, each held two beats at Hear it's tempo with a beat between. */
export const hearEach = (voicings: readonly (readonly number[])[]): SimEvent[] =>
  voicings.flatMap((notes, i) => chord(notes, { at: i * STEP * 6, holdMs: STEP * 4 }))

/** The first of the voicings the notes held are, as its drill would pass them, in any octave. */
export const heldVoicing = <
  V extends { tones: readonly number[]; alt?: readonly number[]; mode: ChordMode },
>(
  held: readonly number[],
  voicings: readonly V[],
): V | undefined =>
  voicings.find(
    (v) => checkChord(held, v.tones, v.mode).ok || (!!v.alt && checkChord(held, v.alt, v.mode).ok),
  )

/** A solo scale's quality here. */
const SCALE_ID: Record<string, string> = Object.fromEntries(
  Object.entries(SCALES).map(([id, s]) => [s.tonal, id]),
)

/**
 * A groove's own chords (P3-T9), each once, and its solo scale (P13-T12), in its key (pass the
 * transposed tonic). Jam's chart (P7-T10) can hold chords the library doesn't (C6, G13, a slash
 * chord): those stay off the row.
 */
export function grooveRow(key: Key, rns: readonly string[], soloScale: ScaleId) {
  const known = [...new Set(rns)].filter((rn) => {
    try {
      return QUALITY_ID[chordOf(rn, key.tonic).quality] !== undefined && !rn.includes('/')
    } catch {
      return false
    }
  })
  const quality = SCALE_ID[soloScale]!
  const pick: Pick = { root: plain(keyName(key)), type: 'scale', quality, inversion: 0 }
  const name = `${keyName(key)} ${SCALES[quality as keyof typeof SCALES].word}`
  return { ...chordsInKey(key, known), scale: { name, pick } }
}

/**
 * `leads` false: a V7 shown as a groove's own chord (P13-T12), so nothing says or plays where it
 * would lead in the key; the vamp's G7 goes back to Dm7, not to C7.
 */
export function libraryEntry(
  { root, type, quality, inversion }: Pick,
  k: LibraryKey,
  leads = true,
): Entry {
  const same = (c: Diatonic) => idRoot(c.pick.root) === idRoot(root) && c.pick.quality === quality
  const secondary = type === 'chord' ? secondaryOf(k.tonic, k.mode) : []
  const second = secondary.findIndex(same)
  // a secondary dominant keeps the key's triads, as it is none of the key's own 7ths
  const sevenths =
    type === 'chord' &&
    second < 0 &&
    ChordType.get(CHORDS[quality as keyof typeof CHORDS].tonal).intervals.length > 3
  const { name, chords } = keyOf(k.tonic, k.mode, sevenths)
  const shown = type === 'chord' ? chords.findIndex(same) : -1
  const key = { name, chords, shown, secondary, second }
  if (type === 'scale') {
    const s = SCALES[quality as keyof typeof SCALES]
    const d = drillOf(`scale:${root}:${quality}:updown1`)
    if (d.kind !== 'scale') throw new Error('unreachable')
    const intervals = Scale.get(s.tonal).intervals
    const up = d.target.slice(0, intervals.length + 1)
    const root0 = d.names[pc(up[0]!)]!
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
      })),
      // P4-T20: counted from the root as the hint's ruler counts, not step by step (W, H)
      explain: `${keysUp(up.slice(1).map((n) => n - up[0]!))} from the root. ${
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
  const sec = secondary[second]
  // P8-T3: why it's there, by a move already known: the key's own V7 going home
  const [v7, home] = sec
    ? chordsInKey({ tonic: Note.chroma(k.tonic)!, mode: k.mode }, [
        'V7',
        k.mode === 'major' ? 'I' : 'i',
      ]).chords
    : []
  const inv = inversion === 0 ? '' : d.prompt.slice(d.chordName.length)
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
      ? `${inKey.symbol}${inv}, the ${inKey.numeral} chord in ${name}`
      : sec
        ? // one numeral per chord, its chip's (checklist 1); the why line says where it leads
          `${sec.symbol}${inv}, the ${sec.numeral} chord in ${name}`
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
    // P4-T20: the keys counted from the root first, as the hint's ruler counts them (a 9th's 14
    // says it's past the octave, and the counts say every other note, so neither needs words)
    explain: `${sec && leads ? `It leads to ${sec.to.symbol} as ${v7!.symbol} leads home to ${home!.symbol}. ` : ''}${q.word}: ${formulaOf(d.tones)}, the ${ords} of ${rootName} major${
      nums.includes(3) ? '' : `, the ${ordinal(nums[1]!)} in place of the 3rd`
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
      // a V7 then goes where it leads (A7 to Dm7), so its why is heard too (P8-T3, checklist 6)
      ...(sec && leads
        ? chord(resolution(d.answer, d.tones[0]!, sec.to), {
            at: STEP * (6 + d.answer.length),
            holdMs: STEP * 4,
          })
        : []),
    ],
  }
}

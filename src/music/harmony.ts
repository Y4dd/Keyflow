// Chords and scales as pitch classes, from Roman numerals relative to a key. Pure: no DOM,
// no Tone. Everything is an offset from the tonic, so transposing is only a tonic change and
// nothing here spells note names (that happens at the display boundary).

import { ChordType, Interval, RomanNumeral, Scale } from 'tonal'

export type KeyMode = 'major' | 'minor'

export interface Key {
  /** Pitch class, C = 0. */
  tonic: number
  mode: KeyMode
}

/** The solo scales a groove can offer (tonal's scale names), each rooted on the key tonic. */
export const SCALE_IDS = [
  'minor pentatonic',
  'minor blues',
  'dorian',
  'major pentatonic',
  'major',
  'mixolydian',
] as const
export type ScaleId = (typeof SCALE_IDS)[number]

/** What's sounding at a moment in a groove (later, a song). Display strings come from tonal. */
export interface HarmonyAt {
  keyTonic: number
  keyMode: KeyMode
  /** The progression's Roman numeral for this chord, e.g. "IV7". */
  rn: string
  /** Pitch class. */
  chordRoot: number
  /** The chord type, tonal's id or a jazz name (qualityOf), e.g. "m7", "7", "m7b5", "7alt". */
  chordQuality: string
  /** Pitch classes, root first. */
  chordTones: number[]
  /** A slash chord's bass pitch class (E in C/E, G in F/G), when it isn't the root. */
  chordBass?: number
  /** Pitch classes of the chosen solo scale, tonic first. */
  soloScale: number[]
}

export interface Chord {
  root: number
  quality: string
  tones: number[]
  /** A slash chord's bass pitch class, when it isn't the root. */
  bass?: number
}

/** Pitch class of any semitone count, negatives included. */
export const pc = (n: number): number => ((n % 12) + 12) % 12

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11]

/**
 * Whether a diminished chord this many semitones above the tonic is written as the degree below
 * it raised (♯i°7, passing up to ii), not the one above lowered (P8-T3): only off the key's own
 * notes, so in a minor key E♭°7 over C stays ♭iii°7, on the key's ♭3.
 */
export const raisedDim = (step: number, mode: KeyMode): boolean =>
  !MAJOR_STEPS.includes(pc(step)) && !(mode === 'minor' && [3, 8, 10].includes(pc(step)))

/** Suffixes tonal's numeral parser leaves as written; everything else gets an "m" when lowercase. */
const LOWER_QUALITY: Record<string, string> = { ø7: 'm7b5', '°': 'dim', '°7': 'dim7' }
const UPPER_QUALITY: Record<string, string> = { '': 'M', '+': 'aug' }

/**
 * A chord's quality as the app names it: tonal's first alias, but the jazz qualities as charts
 * write them (P10-T1), so "C6/9", "Fmaj7♯11" and "G7alt" read back as typed. tonal reads all three.
 */
const QUALITY_NAME: Record<string, string> = { '6add9': '6/9', 'maj#4': 'maj7#11', '7#5#9': '7alt' }
export const qualityOf = (tonalAlias: string): string => QUALITY_NAME[tonalAlias] ?? tonalAlias

const semis = (intervals: string[]) => intervals.map((i) => Interval.semitones(i) ?? NaN)

/**
 * A numeral's bass, after a slash: a key degree in digits, as the Nashville numbers write it, so
 * "IV/5" is F/G in C. A numeral after the slash ("V7/ii") is tonal's applied chord, left to it.
 */
const OVER = /\/([b#]?)([1-7])$/

/**
 * The chord a Roman numeral names in a key, over a bass when it ends in one ("I/3" is C/E in C).
 * Degrees count from the major scale in every mode (tonal's convention), so in a minor key the
 * third, sixth and seventh are written bIII, bVI, bVII. Case gives the triad: "i7" is a minor
 * seventh, "IV7" a dominant seventh.
 */
export function chordOf(rn: string, tonic: number): Chord {
  const over = OVER.exec(rn)
  if (over) {
    const chord = chordOf(rn.slice(0, over.index), tonic)
    const bass = pc(
      tonic + MAJOR_STEPS[Number(over[2]) - 1]! + (over[1] === 'b' ? -1 : over[1] ? 1 : 0),
    )
    return bass === chord.root ? chord : { ...chord, bass }
  }
  const n = RomanNumeral.get(rn)
  const written = n.empty
    ? ''
    : n.major
      ? (UPPER_QUALITY[n.chordType] ?? n.chordType)
      : (LOWER_QUALITY[n.chordType] ?? `m${n.chordType}`)
  const type = ChordType.get(written)
  if (n.empty || type.empty) throw new Error(`Unknown Roman numeral "${rn}"`)
  const root = pc(tonic + MAJOR_STEPS[n.step]! + n.alt)
  // tonal's first alias is its canonical id, so "IM7" and "Imaj7" both give "maj7"; jazz names after
  return {
    root,
    quality: qualityOf(type.aliases[0]!),
    tones: semis(type.intervals).map((s) => pc(root + s)),
  }
}

/** What counts as a chord tone to the player: the chord's tones, then a slash chord's bass when it
 *  isn't one of them (G in F/G), so the keys, the take's marks and the coach agree. */
export const heardTones = (h: Pick<HarmonyAt, 'chordTones' | 'chordBass'>): number[] =>
  h.chordBass === undefined || h.chordTones.includes(h.chordBass)
    ? h.chordTones
    : [...h.chordTones, h.chordBass]

/** A scale's pitch classes on a tonic, tonic first. */
export const scalePcs = (id: ScaleId, tonic: number): number[] =>
  semis(Scale.get(id).intervals).map((s) => pc(tonic + s))

/**
 * The qualities whose usual scale isn't the one `stepsOf` reads off their notes (chord-scale
 * theory). A diminished 7th takes ultralocrian, whose 3rd, 5th and 7th are the chord's own (♭3, ♭5,
 * ♭♭7), so a passing ♯i°7 keeps a groove's bass on chord tones where its pattern plays them (P8-T3).
 * 7♭9 takes phrygian dominant (half-whole has eight notes, so its degree 3 isn't the third).
 * shortcut: altered's degree 3 is the ♯9, its 4 the 3rd and its 5 the ♭5, so a bass pattern's
 * degrees 3 and 5 over 7alt play the ♯9 and ♭5 (the chord has the 3rd and ♯5); map them when a
 * walking bass meets a 7alt.
 */
const CHORD_SCALE: Record<string, string> = {
  '7#9': 'mixolydian',
  '7b9': 'phrygian dominant',
  '7alt': 'altered',
  m7b5: 'locrian',
  dim: 'locrian',
  dim7: 'ultralocrian',
}

/**
 * The seven steps of a chord quality's scale, semitones above its root: its usual one, or the
 * chord's own notes with the gaps filled as major, mixolydian or dorian would (so C6 and Cmaj9 are
 * major, Cm9 dorian, Cmaj7♯11 lydian). Any quality tonal reads has one, as a chart takes them all.
 * With no 3rd, step 3 is what stands there: the 4th of a sus4, the 2nd of a sus2, a power chord's 5th.
 */
function stepsOf(quality: string): number[] {
  const usual = CHORD_SCALE[quality]
  if (usual) return semis(Scale.get(usual).intervals)
  const type = ChordType.get(quality)
  if (type.empty) throw new Error(`No chord scale for "${quality}"`)
  const tones = semis(type.intervals).map(pc)
  /** The first of these steps the chord has, else the last. */
  const step = (...steps: number[]) => steps.find((s) => tones.includes(s)) ?? steps.at(-1)!
  const third = step(4, 3, 5, 2, 7)
  const fifth = tones.includes(7) ? 7 : step(8, 6, 7)
  return [
    0,
    third === 4 ? step(2, 1, 3, 2) : step(2, 1, 2),
    third,
    fifth === 6 ? 5 : step(5, 6, 5),
    fifth,
    fifth === 8 ? 9 : step(9, 8, 9),
    third === 4 ? step(10, 11) : step(11, 10),
  ]
}

/**
 * Semitones above the chord root for a 1-based degree of the chord's own scale (Dorian for m7,
 * Mixolydian for 7, ...), so degree 3 is always the chord's third (or what stands there) and one
 * bass pattern follows the changes. Degrees past 7 go up an octave; go lower with the note's
 * octave, not degree 0.
 */
export function degreeSemitones(quality: string, degree: number): number {
  if (!Number.isInteger(degree) || degree < 1) throw new Error(`Bad scale degree ${degree}`)
  const steps = stepsOf(quality)
  const i = degree - 1
  return 12 * Math.floor(i / steps.length) + steps[i % steps.length]!
}

/**
 * The scale Jam shows under a chord when the changes move (P10-T6): the key's own (major, or
 * natural minor) under a chord whose notes are all in it, so a major ii–V–I reads as dorian,
 * mixolydian and major and a minor key's iiø7 as locrian; else the quality's (lydian over
 * maj7♯11, phrygian dominant over 7♭9, altered over 7alt, mixolydian over a secondary dominant),
 * and phrygian dominant over a minor key's plain V or V7. A sus chord's leaves out the 3rd.
 * shortcut: only a minor key's V7 resolves to minor here; a secondary dominant into a minor chord
 * (VI7 to ii) keeps mixolydian, so give it phrygian dominant if a chart's highlighting reads wrong.
 */
export function chordScale(chord: Chord, key: Key): number[] {
  const own = semis(Scale.get(key.mode === 'major' ? 'major' : 'aeolian').intervals).map((s) =>
    pc(key.tonic + s),
  )
  if ([...chord.tones, chord.bass ?? chord.root].every((t) => own.includes(t))) return own
  const minorV =
    key.mode === 'minor' && ['M', '7'].includes(chord.quality) && pc(chord.root - key.tonic) === 7
  return [...new Set(stepsOf(minorV ? '7b9' : chord.quality).map((s) => pc(chord.root + s)))]
}

/** The key's chords while a 7th is shown (P3-T9), natural minor like the triads. */
export const KEY_SEVENTHS: Record<KeyMode, string[]> = {
  major: ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7'],
  minor: ['i7', 'iiø7', 'bIIImaj7', 'iv7', 'v7', 'bVImaj7', 'bVII7'],
}
/** Each key's secondary dominants (P8-T3), as written, each with the chord it is the V7 of. */
export const SECONDARY_DOMINANTS: Record<KeyMode, [string, string][]> = {
  major: [
    ['VI7', 'ii7'],
    ['VII7', 'iii7'],
    ['I7', 'IVmaj7'],
    ['II7', 'V7'],
    ['III7', 'vi7'],
  ],
  minor: [
    ['I7', 'iv7'],
    ['II7', 'v7'],
    ['bIII7', 'bVImaj7'],
    ['IV7', 'bVII7'],
  ],
}

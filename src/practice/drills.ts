// Drill types (P2-T3). Pure: no DOM, no Tone, no React. A drill comes from an item ID
// (docs/learning-design.md, "Skill items") and says what to prompt and what counts as correct;
// an attempt watches input until the answer is right. Ratings, target times and the hint ladder
// are in grading.ts (P2-T4): an attempt only reports how long it took and its wrong notes.
//
// Prompts use note names, chord symbols and Roman numerals only, never notation.

import { Chord, ChordType, Interval, Note, Scale } from 'tonal'
import { checkChord, checkScale, type ChordMode, type PlayedNote } from '../analysis/recognize.ts'
import type { InputEvent } from '../input/types.ts'
import { degreesOf, type Degree } from '../music/degrees.ts'
import { chordOf, pc } from '../music/harmony.ts'
import { numeralText } from '../music/spelling.ts'
import { chordDrill } from './ear/chord.ts'
import { degreeDrill } from './ear/degree.ts'
import { phraseDrill } from './ear/phrase.ts'
import { keyDrill } from './ear/key.ts'
import type { CueNote } from './ear/shell.ts'
import type { Hint } from './grading.ts'
import { chordLabel, introLine, keyCounts, keysUp, missOf, type Mark } from './why.ts'

// ---- Vocabulary (learning-design.md ids → tonal) ----

export const CHORDS = {
  maj: { tonal: 'M', word: 'Major' },
  min: { tonal: 'm', word: 'Minor' },
  dim: { tonal: 'dim', word: 'Diminished' },
  aug: { tonal: 'aug', word: 'Augmented' },
  sus2: { tonal: 'sus2', word: 'Sus2' },
  sus4: { tonal: 'sus4', word: 'Sus4' },
  maj7: { tonal: 'maj7', word: 'Major 7th' },
  m7: { tonal: 'm7', word: 'Minor 7th' },
  '7': { tonal: '7', word: 'Dominant 7th' },
  m7b5: { tonal: 'm7b5', word: 'Half-diminished' },
  maj9: { tonal: 'maj9', word: 'Major 9th' },
  m9: { tonal: 'm9', word: 'Minor 9th' },
  '9': { tonal: '9', word: 'Dominant 9th' },
  '7sus4': { tonal: '7sus4', word: '7sus4' },
  // P10-T5: the minor ii–V–i's V
  '7b9': { tonal: '7b9', word: 'Dominant 7th ♭9' },
} as const

export const SCALES = {
  major: { tonal: 'major', word: 'major' },
  minor: { tonal: 'minor', word: 'minor' },
  minPent: { tonal: 'minor pentatonic', word: 'minor pentatonic' },
  majPent: { tonal: 'major pentatonic', word: 'major pentatonic' },
  blues: { tonal: 'minor blues', word: 'blues' },
  dorian: { tonal: 'dorian', word: 'Dorian' },
  mixolydian: { tonal: 'mixolydian', word: 'Mixolydian' },
} as const

export const CHORD_QUALITIES = Object.keys(CHORDS) as (keyof typeof CHORDS)[]
export const SCALE_QUALITIES = Object.keys(SCALES) as (keyof typeof SCALES)[]
/** A quality's name in prompts ("Minor 7th", "minor pentatonic"), or undefined if unknown. */
export const qualityWord = (type: 'chord' | 'scale', quality: string): string | undefined =>
  (type === 'chord' ? CHORDS : SCALES)[quality as never]?.['word']

const INVERSIONS: Record<string, number | null> = { any: null, root: 0, inv1: 1, inv2: 2, inv3: 3 }
const INVERSION_WORDS = ['root position', '1st inversion', '2nd inversion', '3rd inversion']
/**
 * Soul voicings (P3-T3): the chord tones a variant plays, by step above the root; root optional.
 * Jazz voicings (P10-T5): a shell (the root at the bottom, its 3rd and 7th) and rootless A and B,
 * the 3rd's or the 7th's shape at the bottom (`lowest`, an index into the tones, root first), with
 * the ♮9 added to a chord that has none (m7♭5, as P10-T1's voicings do).
 */
const VOICINGS: Record<
  string,
  {
    qualities: string[]
    suffix: string
    words: string
    pick: (step: number) => boolean
    /** After the words: what to do with the root. */
    root: string
    lowest?: number
  }
> = {
  guide: {
    qualities: ['m7', '7', 'maj7'],
    suffix: ' guide tones',
    words: 'The 3rd and 7th',
    pick: (s) => [3, 4, 10, 11].includes(s),
    root: ' The root is optional.',
  },
  rootless: {
    qualities: ['m9', 'maj9', '9'],
    suffix: ', rootless',
    words: 'The 3rd, 5th, 7th and 9th',
    pick: (s) => s > 0,
    root: ' The root is optional.',
  },
  shell: {
    qualities: ['m7', '7', 'maj7', 'm7b5'],
    suffix: ' shell',
    words: 'A shell: the root at the bottom, then the 3rd and 7th, no 5th',
    pick: (s) => [3, 4, 10, 11].includes(s),
    root: '',
    lowest: 0,
  },
  rootA: {
    qualities: ['m9', '9', 'maj9', 'm7b5', '7b9'],
    suffix: ', rootless A',
    words: 'Rootless A: the 3rd at the bottom, then the 5th, 7th and 9th',
    pick: (s) => s > 0,
    root: ' Leave the root to the bass.',
    lowest: 1,
  },
  rootB: {
    qualities: ['m9', '9', 'maj9', 'm7b5', '7b9'],
    suffix: ', rootless B',
    words: 'Rootless B: the 7th at the bottom, then the 9th, 3rd and 5th',
    pick: (s) => s > 0,
    root: ' Leave the root to the bass.',
    lowest: 3,
  },
}
/** A rootless A or B voicing's chord has a 9th: the ♮9 when its quality has none (m7♭5). */
/** A rootless A or B shape's intervals: the chord's, with the ♮9 when it names no 9th (a ø7). */
export const withNinth = (intervals: readonly string[], variant: string) =>
  (variant === 'rootA' || variant === 'rootB') && !intervals.some((i) => i.startsWith('9'))
    ? [...intervals, '9M']
    : [...intervals]
const RUNS = { asc1: 'up one octave', desc1: 'down one octave', updown1: 'up and down one octave' }

// ---- Drills ----

interface Base {
  /** The item ID this drill came from. */
  item: string
  prompt: string
  /** A second line under the prompt (the formula, for "Build it"), or null. */
  detail: string | null
  /** The hint ladder's first step (learning-design.md): 2, the method, for "Build it". */
  hintStart: 1 | 2
  /** Name of each pitch class (index 0..11) in this drill's spelling, for feedback. */
  names: string[]
}

/**
 * An ear game's wrong try (P4-T19 audit): one action that doesn't give the answer away ("Lower
 * than that."), then what was played ("You played 3, F♯.") or null.
 */
export interface EarMiss {
  act: string
  played: string | null
}

export type Drill =
  | (Base & { kind: 'note'; pc: number; answer: number[] })
  | (Base & {
      kind: 'chord' | 'build' | 'chordInKey'
      /** Pitch classes, root first. */
      tones: number[]
      /** Each tone's degree by pitch class, for its tag's colour (P4-T7). */
      degrees: ReadonlyMap<number, Degree>
      mode: ChordMode
      /** "E minor", "Fm7": the chord itself (for chord in key, the answer to the riddle). */
      chordName: string
      /** One right answer as MIDI notes, bass first (for showing the shape, P2-T4). */
      answer: number[]
      /** The chord's type as tonal names it ("M", "m7"), for the rule after a miss (P4-T18). */
      quality: string
      /** A contrast drill's first chord (P4-T17), played before this one: the same root's major. */
      from?: {
        tones: number[]
        chordName: string
        quality: string
        degrees: ReadonlyMap<number, Degree>
      }
    })
  | (Base & {
      kind: 'scale'
      /** The run as MIDI notes, in order; any starting octave counts. */
      target: number[]
      /** Each scale tone's degree by pitch class, for its tag's colour (P4-T7). */
      degrees: ReadonlyMap<number, Degree>
      bpm: number | null
    })
  | (Base & {
      /** An ear game's question (P4-T4, src/practice/ear/). */
      kind: 'ear'
      /** What the prompt plays on the EP keys, the question included. */
      cue: CueNote[]
      /** A groove that loops in this key instead, until the drill ends (P4-T5). */
      loop?: { groove: string; tonic: number }
      /** When the question sounds, s from the cue's start: keys before it don't count. */
      askAt: number
      /**
       * A judge for one attempt: 'right', a wrong try's one action with what was played under it
       * (or the action alone), or null (nothing to say).
       */
      listen(): (e: InputEvent, held: readonly number[]) => 'right' | EarMiss | null
      /** The time it should take from the question; under half, with no slips, is Easy. */
      targetMs: number
      hints: Hint[]
      /** The answer in words ("5, A"), shown once right. */
      solution: string
    })

export interface DrillOptions {
  /** A chord item as "Build it": the prompt asks for the formula, shown with it. */
  build?: boolean
  /** A chord item that is its quality's first drill (P4-T16): what to look and listen for. */
  intro?: boolean
  /** A scale item in time at this tempo. */
  bpm?: number
  /** An ear item's key, as its tonic's pitch class; a random key when left out. */
  tonic?: number
  /** An ear phrase's notes (P4-T3), from its attempts (phraseLength); 2 when left out. */
  length?: number
}

/** The ear games by the item's second segment (`ear:degree:5`): one line per game. */
const EAR_GAMES: Record<
  string,
  (item: string, arg: string, tonic: number, opts: DrillOptions) => Drill
> = {
  degree: degreeDrill,
  phrase: phraseDrill,
  chord: chordDrill,
  key: keyDrill,
}

const pretty = (n: string) => n[0] + n.slice(1).replaceAll('b', '♭').replaceAll('#', '♯')
const semis = (intervals: string[]) => intervals.map((i) => Interval.semitones(i)!)
/** "D major is D F♯ A", "D minor is D F A, all white keys": one side of a contrast drill. */
function contrastSide(r: { pc: number; name: string }, names: string[], tonal: 'M' | 'm') {
  const notes = ChordType.get(tonal).intervals.map((i) => names[pc(r.pc + Interval.semitones(i)!)]!)
  const white = notes.every((n) => n.length === 1)
  return `${chordLabel(pretty(r.name), tonal)} is ${notes.join(' ')}${white ? ', all white keys' : ''}`
}

export const formulaOf = (tones: number[]) => `${keysUp(keyCounts(tones))} from the root`

/**
 * Pitch-class names: these spelled notes first, then flats if any is flat, else sharps. Double
 * accidentals become their plain note, unless `byDegree` and every note has its own letter: a
 * scale then keeps each degree's name (D♭ minor's 6th is B♭♭, not A), as Learn says it.
 */
function namesFrom(spelled: string[], byDegree = false): string[] {
  const flat = spelled.some((n) => n.slice(1).includes('b'))
  const names = Array.from({ length: 12 }, (_, p) =>
    Note.pitchClass(flat ? Note.fromMidi(p) : Note.fromMidiSharps(p)),
  )
  const keep = byDegree && new Set(spelled.map((n) => n[0])).size === spelled.length
  for (const n of spelled) names[Note.chroma(n)!] = !keep && /bb|##/.test(n) ? Note.simplify(n) : n
  return names.map(pretty)
}

/**
 * How far to lift notes, in whole octaves, so the lowest is at or above the split note and the
 * main sound plays them all (a hint's chord never straddles the split).
 * shortcut: a split above about C6 lifts a scale past the keyboard's top; clamp if anyone does that.
 */
export const liftOver = (lowest: number, splitNote: number) =>
  12 * Math.max(0, Math.ceil((splitNote - lowest) / 12))

/** The tones stacked upward from a bass note in E3..D♯4 (MIDI 52..63). */
function stack(tones: number[], inversion: number): number[] {
  const order = [...tones.slice(inversion), ...tones.slice(0, inversion)]
  const notes = [52 + pc(order[0]! - 4)]
  for (const t of order.slice(1)) notes.push(notes.at(-1)! + 1 + pc(t - notes.at(-1)! - 1))
  return notes
}

function root(name: string | undefined, item: string): { name: string; pc: number } {
  if (!name || !/^[A-G][#b]?$/.test(name)) throw new Error(`Bad note in item "${item}"`)
  return { name, pc: Note.chroma(name)! }
}

/**
 * The drill for an item ID: `geo:F#` (find the note), `chord:E:min:inv1` (play the chord, or
 * build it with `build`), `scale:A:minPent:asc1` (play the scale, in time with `bpm`) and
 * `rn:G:major:vi` (chord in key: the numeral's chord in that key). Throws on anything else.
 */
export function drillOf(item: string, opts: DrillOptions = {}): Drill {
  const [type, ...seg] = item.split(':')
  const bad = () => new Error(`Unknown item "${item}"`)

  if (type === 'geo' && seg.length === 1) {
    const r = root(seg[0], item)
    const shown = pretty(r.name)
    return {
      kind: 'note',
      item,
      prompt: `The note ${shown}`, // a bare "C" reads as the C major chord
      detail: null,
      hintStart: 1,
      names: namesFrom([r.name]),
      pc: r.pc,
      answer: [60 + r.pc],
    }
  }

  if (type === 'chord' && seg.length === 3) {
    const r = root(seg[0], item)
    // P8-T4: a major triad over the note 2 keys above its root (F/G, B♭/C, E♭/F), graded as a
    // 3rd inversion of the triad plus its 9th, so the bass must be lowest and the triad above it
    if (seg[2] === 'over2') {
      if (seg[1] !== 'maj') throw bad()
      const bass = Note.transpose(r.name, '2M')
      const triad = Chord.getChord('M', r.name).notes
      const tones = [...triad, bass].map((n) => Note.chroma(n)!)
      const name = `${pretty(r.name)}/${pretty(bass)}`
      return {
        kind: 'chord',
        item,
        prompt: name,
        detail: `${chordLabel(pretty(r.name), 'M')} in your right hand, over ${pretty(bass)} in your left.`,
        hintStart: 1,
        names: namesFrom([...triad, bass]),
        tones,
        degrees: degreesOf(r.pc, ChordType.get('Madd9').intervals),
        mode: { kind: 'inversion', inversion: 3 },
        chordName: name,
        answer: [40 + pc(tones[3]! - 40), ...stack(tones.slice(0, 3), 0)],
        quality: 'M',
      }
    }
    // own keys only, so "toString" or "constructor" can't pass as a quality
    const voicing = Object.hasOwn(VOICINGS, seg[2]!) ? VOICINGS[seg[2]!]! : null
    if (!Object.hasOwn(CHORDS, seg[1]!)) throw bad()
    // P4-T17: `contrast`, the same root's major first, is a minor triad's only
    const contrast = seg[2] === 'contrast'
    if (
      contrast
        ? seg[1] !== 'min'
        : voicing
          ? !voicing.qualities.includes(seg[1]!)
          : !Object.hasOwn(INVERSIONS, seg[2]!)
    )
      throw bad()
    const q = CHORDS[seg[1] as keyof typeof CHORDS]
    const intervals = withNinth(ChordType.get(q.tonal).intervals, seg[2]!)
    const steps = semis(intervals)
    const degrees = degreesOf(r.pc, intervals)
    const names = namesFrom([
      ...(contrast ? Chord.getChord('M', r.name).notes : []),
      ...Chord.getChord(q.tonal, r.name).notes,
    ])
    if (voicing) {
      const tones = steps.filter((s) => s === 0 || voicing.pick(s)).map((s) => pc(r.pc + s))
      const name = chordLabel(pretty(r.name), q.tonal) + voicing.suffix
      const { lowest } = voicing
      return {
        kind: 'chord',
        item,
        prompt: name,
        detail: `${opts.intro ? `${introLine(q.word, q.tonal)} ` : ''}${voicing.words}.${voicing.root}`,
        hintStart: 1,
        names,
        tones,
        degrees,
        // a shell's root is its bass; a rootless shape's lowest tone is the 3rd (A) or the 7th (B)
        mode:
          lowest === 0
            ? { kind: 'inversion', inversion: 0 }
            : { kind: 'rootless', ...(lowest !== undefined && { lowest }) },
        chordName: name,
        answer: lowest === 0 ? stack(tones, 0) : stack(tones.slice(1), (lowest ?? 1) - 1),
        quality: q.tonal,
      }
    }
    const inversion = contrast ? null : INVERSIONS[seg[2]!]!
    const tones = steps.map((s) => pc(r.pc + s))
    if (inversion !== null && inversion >= tones.length) throw bad()
    const name = chordLabel(pretty(r.name), q.tonal)
    const formula = formulaOf(tones)
    return {
      kind: opts.build ? 'build' : 'chord',
      item,
      prompt: opts.build
        ? `Build ${name} from its formula`
        : contrast
          ? `${chordLabel(pretty(r.name), 'M')}, then make it minor`
          : inversion === null
            ? name
            : `${name}, ${INVERSION_WORDS[inversion]}`,
      // the item's own two chords, the one key between them and where they're all white (the
      // P4-T19 audit: P4-T18's white-key map here spoke of other roots)
      detail: contrast
        ? `${contrastSide(r, names, 'M')}; ${contrastSide(r, names, 'm')}.`
        : opts.intro
          ? introLine(q.word, q.tonal)
          : opts.build
            ? `${q.word}: ${formula}`
            : null,
      hintStart: opts.build ? 2 : 1,
      names,
      tones,
      degrees,
      mode: inversion === null ? { kind: 'pcs' } : { kind: 'inversion', inversion },
      chordName: name,
      answer: stack(tones, inversion ?? 0),
      quality: q.tonal,
      ...(contrast && {
        from: {
          tones: [0, 4, 7].map((x) => pc(r.pc + x)),
          chordName: chordLabel(pretty(r.name), 'M'),
          quality: 'M',
          degrees: degreesOf(r.pc, ChordType.get('M').intervals),
        },
      }),
    }
  }

  if (type === 'scale' && seg.length === 3) {
    const r = root(seg[0], item)
    if (!Object.hasOwn(SCALES, seg[1]!) || !Object.hasOwn(RUNS, seg[2]!)) throw bad()
    const s = SCALES[seg[1] as keyof typeof SCALES]
    const run = RUNS[seg[2] as keyof typeof RUNS]
    // the root in A3..G♯4 (MIDI 57..68), then one octave of the scale above it
    const low = 57 + pc(r.pc - 9)
    const up = [...semis(Scale.get(s.tonal).intervals), 12].map((x) => low + x)
    const target =
      seg[2] === 'asc1'
        ? up
        : seg[2] === 'desc1'
          ? up.reverse()
          : [...up, ...up.slice(0, -1).reverse()]
    return {
      kind: 'scale',
      item,
      prompt: `${pretty(r.name)} ${s.word}, ${run}${opts.bpm ? `, at ${opts.bpm} BPM` : ''}`,
      detail: null,
      hintStart: 1,
      names: namesFrom(Scale.get(`${r.name} ${s.tonal}`).notes, true),
      target,
      degrees: degreesOf(r.pc, Scale.get(s.tonal).intervals),
      bpm: opts.bpm ?? null,
    }
  }

  if (type === 'rn' && seg.length === 3 && (seg[1] === 'major' || seg[1] === 'minor')) {
    const key = root(seg[0], item)
    const chord = chordOf(seg[2]!, key.pc) // throws on an unknown numeral
    const names = namesFrom(Scale.get(`${key.name} ${seg[1]}`).notes)
    const keyShown = pretty(key.name) + (seg[1] === 'minor' ? ' minor' : '')
    return {
      kind: 'chordInKey',
      item,
      prompt: `The ${numeralText(seg[2]!)} chord in ${keyShown}`,
      detail: null,
      hintStart: 1,
      names,
      tones: chord.tones,
      degrees: degreesOf(chord.root, ChordType.get(chord.quality).intervals),
      mode: { kind: 'pcs' },
      chordName: chordLabel(names[chord.root]!, chord.quality),
      answer: stack(chord.tones, 0),
      quality: chord.quality,
    }
  }

  if (type === 'ear' && seg.length === 2 && Object.hasOwn(EAR_GAMES, seg[0]!)) {
    // a new key each time (variable practice)
    return EAR_GAMES[seg[0]!]!(item, seg[1]!, opts.tonic ?? Math.floor(Math.random() * 12), opts)
  }

  throw bad()
}

// ---- Attempts ----

export interface AttemptState {
  /** The answer was right. Input after that is ignored. */
  done: boolean
  /** Milliseconds from the prompt being shown to the right answer, once done. */
  ms: number | null
  /** Notes that weren't part of the answer (a scale's slips count one each). */
  wrongNotes: number
  /** One line about the last try: its one action ("Start from D."), or null. */
  say: string | null
  /** Under it, what the last try played ("You played D minor."), or null (P4-T18). */
  played: string | null
  /** The keys the action plays, to mark on the keyboard. */
  keys: Mark[]
  /**
   * The last miss whose chord had a name, for after the answer: the chords in turn and the rule,
   * the notes held then, and the right answer's notes once done.
   */
  why: { line: string; heard: number[]; right: number[] } | null
  /** A key went down that the attempt took (an ear drill ignores keys played with its prompt). */
  tried: boolean
}

export interface Attempt {
  /** Feed every input event with the notes sounding after it (src/analysis/recognize.ts). */
  apply(e: InputEvent, held: readonly number[]): void
  state(): AttemptState
  /**
   * The clock stood still for `ms` (Practice was hidden): not counted, and a run or chord in
   * progress starts again, so notes played elsewhere can't finish it.
   */
  pauseFor(ms: number): void
  /** An ear prompt plays again: keys before  (performance ms) aren't an answer either. */
  hush(until: number): void
  /** A hint step took the last miss's place: its lines and marks go, until a try says more. */
  clearSay(): void
}

/**
 * Watches one drill being answered. A chord is judged from the first key going down after the
 * prompt (then on releases and the pedal too, so lifting a wrong note can answer), so a chord
 * still held from the last answer can't answer this one. A scale run that slips or is out of
 * time starts again (from the slipped note when it's the root).
 */
export function createAttempt(drill: Drill, shownAt: number): Attempt {
  const s: AttemptState = {
    done: false,
    ms: null,
    wrongNotes: 0,
    say: null,
    played: null,
    keys: [],
    why: null,
    tried: false,
  }
  const name = (note: number) => drill.names[pc(note)]!
  let played: PlayedNote[] = []
  let touched = false
  let judge = drill.kind === 'ear' ? drill.listen() : null
  let quiet = shownAt // an ear drill ignores keys before this: they play along with its prompt
  // a contrast drill's major, until it's played (P4-T17)
  const from = drill.kind === 'chord' ? drill.from : undefined
  let first = from
  const finish = (time: number, held: readonly number[] = []) => {
    s.done = true
    s.ms = time - shownAt
    s.say = null
    s.played = null
    s.keys = []
    if (s.why) s.why = { ...s.why, right: [...held] }
  }

  return {
    apply(e, held) {
      if (s.done) return
      if (drill.kind === 'ear') {
        if (e.time < quiet) return
        if (e.kind === 'noteOn') s.tried = true
        const said = judge!(e, held) // set for an ear drill
        if (said === 'right') return finish(e.time)
        if (said !== null) {
          s.wrongNotes++
          s.say = said.act
          s.played = said.played
        }
        return
      }
      // the chord asked for now: a contrast drill's major first
      const live =
        drill.kind === 'note' || drill.kind === 'scale' || !first ? drill : { ...drill, ...first }
      const right = (time: number) => {
        if (!first) return finish(time, held)
        first = undefined
        s.say = 'Now make it minor: move one key.'
        s.played = null
        s.keys = []
        s.why = null // a miss on the major's way; the minor's own may come
      }
      if (e.kind !== 'noteOn') {
        // only a chord can become right without a key going down
        const chord = live.kind !== 'note' && live.kind !== 'scale'
        if (chord && touched && checkChord(held, live.tones, live.mode).ok) right(e.time)
        return
      }
      touched = true
      s.tried = true
      if (drill.kind === 'note') {
        if (pc(e.note) === drill.pc) return finish(e.time)
        s.wrongNotes++
        s.say = `That’s ${name(e.note)}. Find ${name(drill.pc)}.`
      } else if (drill.kind === 'scale') {
        played.push({ note: e.note, time: e.time })
        const c = checkScale(played, drill.target, drill.bpm ? { bpm: drill.bpm } : {})
        const start = name(drill.target[0]!)
        if (c.ok) return finish(e.time)
        if (c.status === 'wrong') {
          s.wrongNotes++
          s.say = `Note ${c.matched + 1} should be ${name(c.expected!)}. Start again from ${start}.`
          played = pc(e.note) === pc(drill.target[0]!) ? [played.at(-1)!] : []
        } else if (c.status === 'done') {
          s.say =
            c.timing!.bpm === drill.bpm
              ? 'Right notes. Keep the gaps even.'
              : `Right notes at ${c.timing!.bpm} BPM. Again at ${drill.bpm} BPM.`
          played = []
        }
      } else if (live.kind !== 'note' && live.kind !== 'scale') {
        if (!live.tones.includes(pc(e.note))) s.wrongNotes++
        const c = checkChord(held, live.tones, live.mode)
        if (c.ok) return right(e.time)
        if (first && drill.kind === 'chord' && checkChord(held, drill.tones, drill.mode).ok) {
          s.say = `First ${first.chordName}, then make it minor.`
          s.played = null
          s.keys = []
          return
        }
        // a voicing played without its root needs one tone fewer before it's judged
        const rootHeld = held.some((n) => pc(n) === live.tones[0])
        const needed = live.tones.length - (live.mode.kind === 'rootless' && !rootHeld ? 1 : 0)
        if (new Set(held.map(pc)).size < needed) return
        const miss = missOf(live, held)
        s.say = miss.act ?? miss.played
        s.played = miss.act ? miss.played : null
        s.keys = miss.keys
        if (miss.why) s.why = { line: miss.why, heard: [...held], right: [] }
      }
    },
    state: () => ({ ...s }),
    pauseFor(ms) {
      shownAt += ms
      quiet += ms
      played = []
      touched = false
      if (drill.kind === 'ear') judge = drill.listen()
    },
    hush(until) {
      quiet = Math.max(quiet, until)
      if (drill.kind === 'ear') judge = drill.listen()
    },
    clearSay() {
      s.say = null
      s.played = null
      s.keys = []
    },
  }
}

// ---- Picking a drill ----

/** Starting tempo for scale drills (learning-design.md: accuracy first, slow). */
export const SCALE_BPM = 70

// Why a chord is what it is (P4-T16, rebuilt by P4-T18): after a miss, one action on the keys
// first and what was played in a few words; after the answer, the two chords and one fixed rule;
// before a quality's first drill, what to look and listen for. Pure: no DOM, no Tone,
// no React. Notes are named by the drill's own spelling (the keys' and Learn's), and the steps
// come from tonal's chord types, as Learn's do, so the words can't disagree with the keys.

import { Chord, ChordType, Interval, Note } from 'tonal'
import { detectChord } from '../analysis/recognize.ts'
import type { Degree } from '../music/degrees.ts'
import { pc } from '../music/harmony.ts'
import type { Drill } from './drills.ts'

type ChordDrill = Drill & { kind: 'chord' | 'build' | 'chordInKey' }

const pretty = (n: string) => n[0] + n.slice(1).replaceAll('b', '♭').replaceAll('#', '♯')

/** "E minor", "B♭ major", "Fm7", "Bm7♭5" from a root name and tonal's chord type id. */
export function chordLabel(root: string, tonal: string): string {
  const words: Record<string, string> = {
    M: 'major',
    m: 'minor',
    dim: 'diminished',
    aug: 'augmented',
  }
  return words[tonal] ? `${root} ${words[tonal]}` : root + pretty(` ${tonal}`).slice(1)
}

const parse = (symbol: string) => /^([A-G][#b]*)([^/]*)(?:\/(.+))?$/.exec(symbol)!

/**
 * A detected chord in the prompts' words (polish D9), so E major beside an E minor prompt never
 * reads as the note E: "EM" → "E major", "CM/E" → "C major over E", "Cmaj7" stays a symbol.
 */
export function heardLabel(symbol: string): string {
  const [, root, type, bass] = parse(symbol)
  return chordLabel(pretty(root!), type!) + (bass ? ` over ${pretty(bass)}` : '')
}

/**
 * The keys up from the first tone to each other one, as hint 2's ruler counts them (P4-T20):
 * stacked upward, so a 9th is 14, not 2.
 */
export function keyCounts(pcs: readonly number[]): number[] {
  let at = 0
  return pcs.slice(1).map((p, i) => (at += pc(p - pcs[i]!)))
}

/** "1 key up", "3 and 7 keys up", "4, 7 and 11 keys up": every shape's count, worded once. */
export const keysUp = (counts: readonly number[]) =>
  counts.length < 2
    ? `${counts[0]} key${counts[0] === 1 ? '' : 's'} up`
    : `${counts.slice(0, -1).join(', ')} and ${counts.at(-1)} keys up`

/** On the white keys alone, which roots make each triad (C major's own chords). */
export const WHITE_KEYS: Record<string, string> = {
  M: 'C, F and G are major',
  m: 'D, E and A are minor',
  dim: 'only B is diminished',
}

/** How each quality sounds, for the line before its first drill. */
const SOUNDS: Record<string, string> = {
  M: 'bright and settled',
  m: 'darker and softer than major',
  dim: 'tense, as if it has to move',
  aug: 'unsettled, floating',
  sus2: 'open: with no 3rd it is neither major nor minor',
  sus4: 'open, leaning back toward the 3rd',
  maj7: 'soft and dreamy',
  m7: 'mellow',
  '7': 'bluesy, wanting to move',
  m7b5: 'dark and restless',
  maj9: 'lush and airy',
  m9: 'smooth and lush',
  '9': 'bright and bluesy',
  '7sus4': 'open and funky',
  '7b9': 'dark and urgent, pulling hard to a minor chord',
}

/**
 * The line before a quality's first drill: what to look for (its keys up from the root,
 * and for a triad which white-key roots make it) and what to listen for. `word` is the
 * quality's name ("Minor"), `tonal` its chord type id.
 */
export function introLine(word: string, tonal: string): string {
  const counts = ChordType.get(tonal)
    .intervals.slice(1)
    .map((i) => Interval.semitones(i)!)
  const white = WHITE_KEYS[tonal]
  // a line break after what to look for, so the line reads from the stand at 1280 (P11-T5 audit)
  return `${word}: ${keysUp(counts)} from the root, counting black keys.\nIt sounds ${SOUNDS[tonal]}.${
    white
      ? ` On the white keys alone, ${white}.`
      : tonal === 'aug'
        ? ' The white keys alone never make one.'
        : ''
  }`
}

/** A wrong note a half-step from a wanted one takes its letter (E♭ beside E, not D♯), if plain. */
function sameLetter(want: string, up: boolean): string | null {
  const n = Note.transpose(want.replaceAll('♭', 'b').replaceAll('♯', '#'), up ? '1A' : '-1A')
  return /bb|##|Cb|Fb|E#|B#/.test(n) ? null : pretty(n)
}

/** A key to mark on the keyboard: the key to play next, named and coloured as the drill's. */
export interface Mark {
  note: number
  label: string
  degree?: Degree
}

/** What a chord drill says after a chord that isn't the one asked (P4-T18). */
export interface Miss {
  /** One action, the drill's most prominent line: "Middle note one key up: F → F♯." Null for a chord in a key. */
  act: string | null
  /** What was played, in a few words: "You played D minor." */
  played: string
  /** The keys the action plays, from the notes held. */
  keys: Mark[]
  /** For after the answer: the chord heard, then the one asked, then the rule. Null if unnamed. */
  why: string | null
}

/**
 * A pair of qualities one key apart, as one fixed sentence: which notes they share, which one
 * moves, and by how many keys up from the root for each, read from tonal's intervals.
 */
const PAIRS: [a: string, b: string, shared: string, moves: string, tone: number][] = [
  ['M', 'm', 'the root and top note', 'the middle note (the 3rd)', 1],
  ['m', 'dim', 'the root and middle note', 'the top note (the 5th)', 2],
  ['M', 'aug', 'the root and middle note', 'the top note (the 5th)', 2],
  ['sus2', 'sus4', 'the root and top note', 'the middle note', 1],
  ['maj7', '7', 'the root, 3rd and 5th', 'the 7th', 3],
  ['m7', '7', 'the root, 5th and 7th', 'the 3rd', 1],
  ['m7b5', 'm7', 'the root, 3rd and 7th', 'the 5th', 2],
  ['maj9', '9', 'the root, 3rd, 5th and 9th', 'the 7th', 3],
  ['m9', '9', 'the root, 5th, 7th and 9th', 'the 3rd', 1],
  ['7sus4', '7', 'the root, 5th and 7th', 'the note above the root', 1],
  ['9', '7b9', 'the root, 3rd, 5th and 7th', 'the 9th', 4],
]
const WORDS: Record<string, string> = {
  M: 'major',
  m: 'minor',
  dim: 'diminished',
  aug: 'augmented',
  sus2: 'sus2',
  sus4: 'sus4',
  maj7: 'major 7th',
  '7': 'dominant 7th',
  m7: 'minor 7th',
  m7b5: 'half-diminished',
  maj9: 'major 9th',
  '9': 'dominant 9th',
  m9: 'minor 9th',
  '7sus4': '7sus4',
  '7b9': 'dominant 7th ♭9',
}

/**
 * The rule after a miss between two qualities one key apart, one fixed sentence per pair, worded
 * the same every time: "Major and minor share the root and top note. Only the middle note (the
 * 3rd) moves: 4 keys up from the root for major, 3 for minor." Null for any other two.
 */
export function ruleOf(asked: string, heard: string): string | null {
  const pair = PAIRS.find(([a, b]) => (a === asked && b === heard) || (a === heard && b === asked))
  if (!pair) return null
  const [a, b, shared, moves, tone] = pair
  const keys = (t: string) => Interval.semitones(ChordType.get(t).intervals[tone]!)
  const A = WORDS[a]!
  return `${A[0]!.toUpperCase() + A.slice(1)} and ${WORDS[b]} share ${shared}. Only ${moves} moves: ${keys(a)} keys up from the root for ${A}, ${keys(b)} for ${WORDS[b]}.`
}

/**
 * After a chord that isn't the one asked: one action toward it, the keys that action plays, what
 * was played, and the why for after the answer. The action is a held middle note moved one key
 * ("Middle note one key up: F → F♯."), "Play G, not A.", "Start from D.", "Add A.", "Leave out
 * B♭." or, with the right notes in the wrong order, "Put A♭ at the bottom." A chord in a key gets
 * no action, since naming its notes would answer the riddle.
 */
export function missOf(drill: ChordDrill, held: readonly number[]): Miss {
  const notes = [...new Set(held)].sort((a, b) => a - b)
  const played = [...new Set(notes.map(pc))]
  const step = drill.kind === 'chordInKey' ? null : stepOf(drill, played)
  // the drill's spelling, but a wrong note as the chord heard spells it (C7's B♭, not A♯; D
  // major's F♯ in a sus4 drill), or, with no chord heard, a half-step from the wanted note with
  // its letter (E♭ beside E, not D♯)
  const names = [...drill.names]
  const moved = step?.verb === 'raise' || step?.verb === 'lower' ? step : null
  const named = new Set<number>()
  // a fifth alone (a power chord) spells nothing
  const first = played.length > 2 ? detectChord(held, names)[0] : undefined
  if (first) {
    const [, root, type] = parse(first)
    for (const n of Chord.getChord(type!, root!).notes) {
      const p = Note.chroma(n)!
      if (!drill.tones.includes(p) && !/bb|##/.test(n)) {
        names[p] = pretty(n)
        named.add(p)
      }
    }
  }
  if (moved && !named.has(moved.from))
    names[moved.from] = sameLetter(names[moved.want]!, moved.verb === 'lower') ?? names[moved.from]!
  const heard = detectChord(held, names)[0]
  const mark = (note: number): Mark => ({
    note,
    label: names[pc(note)]!,
    degree: drill.degrees.get(pc(note)),
  })
  const low = notes[0]!
  // the nearest p at or below the lowest note
  // shortcut: not lifted over the split as hint marks are, so it can land in the left sound's zone
  // when the hands play low; lift it if the user's check finds it there.
  const below = (p: number) => low - pc(low - p)
  let act: string | null = null
  let keys: Mark[] = []
  if (step?.verb === 'raise' || step?.verb === 'lower' || step?.verb === 'play') {
    const from = notes.find((n) => pc(n) === step.from)!
    const to = from + (pc(step.want - from) <= 6 ? pc(step.want - from) : pc(step.want - from) - 12)
    keys = [mark(to)]
    act =
      step.verb !== 'play' && notes.length === 3 && notes[1] === from
        ? `Middle note one key ${step.verb === 'raise' ? 'up' : 'down'}: ${names[step.from]} → ${names[step.want]}.`
        : `Play ${names[step.want]}, not ${names[step.from]}.`
  } else if (step?.verb === 'start from') {
    keys = [mark(below(step.want))]
    act = `Start from ${names[step.want]}.`
  } else if (step?.verb === 'add') {
    const base = notes.find((n) => pc(n) === drill.tones[0]) ?? low
    keys = [mark(base + pc(step.want - base))]
    act = `Add ${names[step.want]}.`
  } else if (step?.verb === 'leave out') act = `Leave out ${names[step.want]}.`
  else if (step?.verb === 'bass') {
    // not below the keyboard's lowest key (36, ui's LOW_NOTE): then an octave up, over the low note
    const b = below(step.want)
    keys = [mark(b < 36 ? b + 12 : b)]
    act = `Put ${names[step.want]} at the bottom.`
  }
  const what =
    step?.verb === 'bass'
      ? 'the right notes'
      : heard
        ? heardLabel(heard)
        : played.map((p) => names[p]).join(' ')
  // the why only for a mix-up the rules name: the same root, another quality one key away
  const [, root, type, bass] = heard ? parse(heard) : []
  // not on an inversion drill: the rule's top and middle notes are root position's
  const inverted = drill.mode.kind === 'inversion' && drill.mode.inversion > 0
  const rule =
    heard &&
    !bass &&
    !inverted &&
    Note.chroma(root!) === drill.tones[0] &&
    ruleOf(drill.quality, type!)
  return {
    act,
    played: `You played ${what}.`,
    keys,
    why:
      heard && step?.verb !== 'bass' && rule
        ? `${heardLabel(heard)}… ${drill.chordName}. ${rule}`
        : null,
  }
}

type Step =
  | { verb: 'raise' | 'lower' | 'play'; want: number; from: number }
  | { verb: 'start from' | 'add' | 'leave out' | 'bass'; want: number }

/**
 * One step toward the asked chord: its root first if that's missing, else the first missing
 * tone from the nearest wrong note ("raise F to F♯"), else the first note to leave out, else an
 * inversion's bass.
 */
function stepOf(drill: ChordDrill, played: readonly number[]): Step | null {
  const root = drill.tones[0]!
  const optional = drill.mode.kind === 'rootless' ? root : -1
  const missing = drill.tones.filter((t) => t !== optional && !played.includes(t))
  const extra = played.filter((p) => !drill.tones.includes(p))
  // a triad over a bass (F/G) starts from its bass, so a missing root is only added above it
  if (missing.includes(root) && !drill.item.endsWith(':over2'))
    return { verb: 'start from', want: root }
  const want = missing[0]
  if (want === undefined) {
    if (extra.length) return { verb: 'leave out', want: extra[0]! }
    // an inversion's bass, or a rootless A or B shape's lowest tone (P10-T5)
    const lowest =
      drill.mode.kind === 'inversion'
        ? drill.mode.inversion
        : drill.mode.kind === 'rootless'
          ? drill.mode.lowest
          : undefined
    return lowest === undefined ? null : { verb: 'bass', want: drill.tones[lowest]! }
  }
  const dist = (p: number) => Math.min(pc(want - p), pc(p - want))
  const from = [...extra].sort((a, b) => dist(a) - dist(b))[0]
  if (from === undefined) return { verb: 'add', want }
  const up = pc(want - from)
  return { verb: up === 1 ? 'raise' : up === 11 ? 'lower' : 'play', want, from }
}

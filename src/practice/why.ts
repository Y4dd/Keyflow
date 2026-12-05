// Why a chord is what it is (P4-T16), in one plain line: the half-step rule, the white-key map,
// and after a miss what was played against what was asked, with one fix. Pure: no DOM, no Tone,
// no React. Notes are named by the drill's own spelling (the keys' and Learn's), and the steps
// come from tonal's chord types, as Learn's do, so the words can't disagree with the keys.

import { Chord, ChordType, Interval, Note } from 'tonal'
import { detectChord } from '../analysis/recognize.ts'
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

/** "4 then 3", "4, 3 and 3": the half-steps between tones stacked up from the first. */
export function stepWords(pcs: readonly number[]): string {
  const gaps = pcs.slice(1).map((p, i) => pc(p - pcs[i]!))
  return gaps.length === 2
    ? `${gaps[0]} then ${gaps[1]}`
    : `${gaps.slice(0, -1).join(', ')} and ${gaps.at(-1)}`
}

/** On the white keys alone, which roots make each triad (C major's own chords). */
export const WHITE_KEYS: Record<string, string> = {
  M: 'C, F and G are major',
  m: 'D, E and A are minor',
  dim: 'only B is diminished',
}
const WHITE = new Set([0, 2, 4, 5, 7, 9, 11])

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
}

/**
 * The line before a quality's first drill: what to look for (its half-steps up from the root,
 * and for a triad which white-key roots make it) and what to listen for. `word` is the
 * quality's name ("Minor"), `tonal` its chord type id.
 */
export function introLine(word: string, tonal: string): string {
  const steps = stepWords(ChordType.get(tonal).intervals.map((i) => Interval.semitones(i)!))
  const white = WHITE_KEYS[tonal]
  return `${word}: ${steps} half-steps up from the root. It sounds ${SOUNDS[tonal]}.${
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

/**
 * One line after a chord that isn't the one asked: the notes played (low to high), their
 * half-steps when the chord's root is lowest, what they make, then one fix toward the asked
 * chord: "You played D F A: 3 then 4, D minor (white keys alone: D, E and A are minor). For D
 * major, raise F to F♯." A chord in a key gets no fix, since naming the chord would answer the
 * riddle.
 */
export function missLine(drill: ChordDrill, held: readonly number[]): string {
  const played = [...new Set([...held].sort((a, b) => a - b).map(pc))]
  const step = drill.kind === 'chordInKey' ? null : stepOf(drill, played)
  // the drill's spelling, but a wrong note a half-step from the wanted one takes its letter
  const names = [...drill.names]
  const moved = step?.verb === 'raise' || step?.verb === 'lower' ? step : null
  if (moved)
    names[moved.from] = sameLetter(names[moved.want]!, moved.verb === 'lower') ?? names[moved.from]!
  const heard = detectChord(held, names)[0]
  if (heard) {
    // any other wrong note as the chord heard spells it: C7's B♭, not A♯
    const [, root, type] = parse(heard)
    for (const n of Chord.getChord(type!, root!).notes) {
      const p = Note.chroma(n)!
      if (p !== moved?.from && !drill.tones.includes(p) && !/bb|##/.test(n)) names[p] = pretty(n)
    }
  }
  let what = played.map((p) => names[p]).join(' ')
  if (heard) {
    const [, root, type, bass] = parse(heard)
    // a fifth alone is detected as a power chord: its one gap says nothing
    const rooted = !bass && Note.chroma(root!) === played[0] && played.length > 2
    // the white-key map only where a triad was asked, so it sits beside its contrast
    const triad = drill.tones.length === 3 && drill.mode.kind !== 'rootless'
    const white = rooted && triad && played.every((p) => WHITE.has(p)) && WHITE_KEYS[type!]
    const sorted = [...played].sort((a, b) => pc(a - played[0]!) - pc(b - played[0]!))
    what += `: ${rooted ? `${stepWords(sorted)}, ` : ''}${heardLabel(heard)}${
      white ? ` (white keys alone: ${white})` : ''
    }`
  }
  const fix =
    step &&
    (step.verb === 'raise' || step.verb === 'lower'
      ? `${step.verb} ${names[step.from]} to ${names[step.want]}`
      : step.verb === 'play'
        ? `play ${names[step.want]} in place of ${names[step.from]}`
        : `${step.verb} ${names[step.want]}`)
  return `You played ${what}.${fix ? ` For ${drill.chordName}, ${fix}.` : ''}`
}

type Step =
  | { verb: 'raise' | 'lower' | 'play'; want: number; from: number }
  | { verb: 'start from' | 'add' | 'leave out'; want: number }

/**
 * One step toward the asked chord: its root first if that's missing, else the first missing
 * tone from the nearest wrong note ("raise F to F♯"), else the first note to leave out.
 */
function stepOf(drill: ChordDrill, played: readonly number[]): Step | null {
  const root = drill.tones[0]!
  const optional = drill.mode.kind === 'rootless' ? root : -1
  const missing = drill.tones.filter((t) => t !== optional && !played.includes(t))
  const extra = played.filter((p) => !drill.tones.includes(p))
  if (missing.includes(root)) return { verb: 'start from', want: root }
  const want = missing[0]
  if (want === undefined) return extra.length ? { verb: 'leave out', want: extra[0]! } : null
  const dist = (p: number) => Math.min(pc(want - p), pc(p - want))
  const from = [...extra].sort((a, b) => dist(a) - dist(b))[0]
  if (from === undefined) return { verb: 'add', want }
  const up = pc(want - from)
  return { verb: up === 1 ? 'raise' : up === 11 ? 'lower' : 'play', want, from }
}

// Suggested voicings for comping (P3-T1): close-position voicings that move as little as they can
// from chord to chord, around the loop. Pure: no DOM, no Tone. The canvas keyboard shows them as
// the chord-along view's ghost; P3-T2's scoring (checkVoicing, moves) is what they must satisfy.
// Two jazz kinds beside them (P10-T1): shells (root, 3rd, 7th) and rootless A and B voicings.

import { ChordType, Interval } from 'tonal'
import { moves, requiredTones } from '../analysis/comping.ts'
import type { Wheels } from './highlight.ts'
import { pc, type Chord } from './harmony.ts'
import type { VoicingShape } from './progressions.ts'

/** The suggestions' register: every note in [low, low + span], F3 to F5 by default. */
export const VOICING = { low: 53, span: 24 }
/** Shells' register, the left hand's: E2 to E4 (root-3rd-7th fits on every root, root-7th-3rd on
 * all but C♯, D and E♭, whose roots sit high). */
export const SHELL = { low: 40, span: 24 }
/** Rootless voicings' register, around middle C: D3 to C5, room for A and B on every chord. */
export const ROOTLESS = { low: 50, span: 22 }

// Every close-position voicing of the pitch classes within [low, high], one per inversion and octave.
// In pitch order, so a chord tonal lists past its 7th (maj7♯11's ♯11) still packs close (P10-T4).
function candidates(tones: readonly number[], low: number, high: number): number[][] {
  const sorted = [...tones].sort((a, b) => a - b)
  const at = sorted.indexOf(tones[0]!) // from its own first tone: a stack of 3rds keeps its order
  const pcs = [...sorted.slice(at), ...sorted.slice(0, at)]
  const out: number[][] = []
  for (let r = 0; r < pcs.length; r++) {
    const turn = [...pcs.slice(r), ...pcs.slice(0, r)]
    const offsets = [0]
    for (let i = 1; i < turn.length; i++)
      offsets.push(offsets[i - 1]! + (pc(turn[i]! - turn[i - 1]!) || 12))
    for (let base = low + pc(turn[0]! - low); base + offsets.at(-1)! <= high; base += 12)
      out.push(offsets.map((o) => base + o))
  }
  return out
}

const mean = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / v.length

/**
 * One voicing per chord (MIDI notes, low to high) for a looping progression of chord tones (pitch
 * classes, root first). A chord of five tones or more drops its root (the bass has it), so a 9th
 * chord is a four-voice rootless voicing. The first chord sits nearest the register's middle;
 * each next one moves the fewest semitones in all, and the loop is voiced again from its own end
 * until the first chord stops changing, so the wrap is as smooth as the rest.
 * shortcut: close position only (no drop-2 or spread voicings); add them as candidates when the
 * voicing items (P3-T3) want the ghost to teach those shapes.
 */
export function voiceLead(
  chords: readonly (readonly number[])[],
  low = VOICING.low,
  high = low + VOICING.span,
): number[][] {
  const options = chords.map((tones) =>
    candidates(tones.length > 4 ? tones.slice(1) : tones, low, high),
  )
  return leadAround(options, (low + high) / 2)
}

/**
 * One voicing per chord from each chord's options: the first nearest `middle`, each next moving
 * the fewest semitones in all (then the smallest largest move, then nearest the middle), around the
 * loop until the first chord stops changing.
 */
function leadAround(options: readonly number[][][], middle: number): number[][] {
  const lead = (from: readonly number[] | null, opts: number[][]) => {
    const score = (v: number[]) => {
      const steps = from ? moves(from, v) : [0]
      return [steps.reduce((a, b) => a + b, 0), Math.max(...steps), Math.abs(mean(v) - middle)]
    }
    return opts.reduce((best, v) => {
      const [a, b] = [score(v), score(best)]
      return a[0]! < b[0]! || (a[0] === b[0] && (a[1]! < b[1]! || (a[1] === b[1] && a[2]! < b[2]!)))
        ? v
        : best
    })
  }
  let voiced: number[][] = []
  let from: number[] | null = null
  for (let pass = 0; pass < 4; pass++) {
    const next: number[][] = []
    for (const opts of options) next.push((from = lead(from, opts)))
    const settled = voiced.length > 0 && voiced[0]!.join() === next[0]!.join()
    voiced = next
    if (settled) break
  }
  return voiced
}

/**
 * Each stack in [low, high] of `steps` (semitones above `root`), every note the first of its
 * pitch class above the one before: [0, 4, 11] on C is C E B, [0, 11, 4] is C B E.
 */
function stacks(root: number, steps: readonly number[], low: number, high: number): number[][] {
  const out: number[][] = []
  for (let base = low + pc(root + steps[0]! - low); ; base += 12) {
    const v = [base]
    for (const s of steps.slice(1)) v.push(v.at(-1)! + (pc(root + s - v.at(-1)!) || 12))
    if (v.at(-1)! > high) return out
    out.push(v)
  }
}

/**
 * A chord's 3rd, 5th, 7th and 9th in semitones above its root. A 6 chord's 6th stands in for the
 * 7th, and a triad takes the major 6th (C is voiced C6, Cm as Cm6, B° as B°7, as jazz does); a
 * chord with no 9th takes the ♮9, every chord scale's but Locrian's (so m7♭5 and °7 avoid a ♭9
 * on the root).
 * shortcut: a sus chord has no 3rd (throws) and an aug triad gets a 6th; voice them when a groove
 * uses them.
 */
export function partsOf(c: Pick<Chord, 'quality'>) {
  const intervals = ChordType.get(c.quality).intervals
  const at = (...nums: number[]) => {
    const i = intervals.find((x) => nums.includes(Interval.get(x).num ?? 0))
    return i === undefined ? undefined : pc(Interval.semitones(i) ?? 0)
  }
  const third = at(3)
  if (third === undefined) throw new Error(`No third in "${c.quality}"`)
  return {
    third,
    fifth: at(5) ?? 7,
    seventh: at(7, 6, 13) ?? 9,
    ninth: at(9, 2) ?? 2,
  }
}

/**
 * Shells (P10-T1): the root under its 3rd and 7th, root-3rd-7th or root-7th-3rd, the left hand's
 * guide tones, voiced around the loop as voiceLead is, so a ii–V–I trades the two shapes.
 */
export function shells(
  chords: readonly Pick<Chord, 'root' | 'quality'>[],
  low = SHELL.low,
  high = low + SHELL.span,
): number[][] {
  const options = chords.map((c) => {
    const { third, seventh } = partsOf(c)
    return [
      ...stacks(c.root, [0, third, seventh], low, high),
      ...stacks(c.root, [0, seventh, third], low, high),
    ]
  })
  return leadAround(options, (low + high) / 2)
}

/**
 * Rootless voicings (P10-T1), the bass having the root: A is 3-5-7-9 up from the 3rd, B is
 * 7-9-3-5 up from the 7th (the 6th in a 6 chord), voiced around the loop as voiceLead is, so a
 * ii–V–I alternates them, each chord's 7th falling to the next one's 3rd.
 */
export function rootless(
  chords: readonly Pick<Chord, 'root' | 'quality'>[],
  low = ROOTLESS.low,
  high = low + ROOTLESS.span,
): number[][] {
  const options = chords.map((c) => {
    const { third, fifth, seventh, ninth } = partsOf(c)
    return [
      ...stacks(c.root, [third, fifth, seventh, ninth], low, high),
      ...stacks(c.root, [seventh, ninth, third, fifth], low, high),
    ]
  })
  return leadAround(options, (low + high) / 2)
}

/**
 * Voicings for a looping progression from `low`: close position (voiceLead), or a jazz shape's
 * (P10-T5), shells or rootless A and B, as a run in that shape scores them.
 */
export function voicingsFor(
  chords: readonly Pick<Chord, 'root' | 'quality' | 'tones'>[],
  shape: VoicingShape | undefined,
  low: number,
): number[][] {
  if (shape === 'shell') return shells(chords, low)
  if (shape === 'rootless') return rootless(chords, low, low + ROOTLESS.span)
  return voiceLead(
    chords.map((c) => c.tones),
    low,
  )
}

/**
 * What the ghost shows of a voicing at a help level (Jam's training wheels): the whole voicing at
 * 2 and 3, only its guide tones (the tones scoring requires: a 7th chord's 3rd and 7th) at 1,
 * nothing at 0.
 */
export function ghostNotes(voicing: readonly number[], tones: readonly number[], wheels: Wheels) {
  if (wheels >= 2) return [...voicing]
  const guide = wheels === 1 ? requiredTones(tones) : []
  return voicing.filter((n) => guide.includes(pc(n)))
}

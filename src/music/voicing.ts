// Suggested voicings for comping (P3-T1): close-position voicings that move as little as they can
// from chord to chord, around the loop. Pure: no DOM, no Tone. The canvas keyboard shows them as
// the chord-along view's ghost; P3-T2's scoring (checkVoicing, moves) is what they must satisfy.

import { moves, requiredTones } from '../analysis/comping.ts'
import type { Wheels } from './highlight.ts'
import { pc } from './harmony.ts'

/** The suggestions' register: every note in [low, low + span], F3 to F5 by default. */
export const VOICING = { low: 53, span: 24 }

// Every close-position voicing of the pitch classes within [low, high], one per inversion and octave.
function candidates(pcs: readonly number[], low: number, high: number): number[][] {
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
  const middle = (low + high) / 2
  const options = chords.map((tones) =>
    candidates(tones.length > 4 ? tones.slice(1) : tones, low, high),
  )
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
 * What the ghost shows of a voicing at a help level (Jam's training wheels): the whole voicing at
 * 2 and 3, only its guide tones (the tones scoring requires: a 7th chord's 3rd and 7th) at 1,
 * nothing at 0.
 */
export function ghostNotes(voicing: readonly number[], tones: readonly number[], wheels: Wheels) {
  if (wheels >= 2) return [...voicing]
  const guide = wheels === 1 ? requiredTones(tones) : []
  return voicing.filter((n) => guide.includes(pc(n)))
}

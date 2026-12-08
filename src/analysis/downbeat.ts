// Bar 1 (P9-T5): which of the grid's beats starts a bar, from where the harmony changes, and how
// well a grid fits a song's real beats. Pure: the chords' beat chroma in, numbers out. tempo.ts
// finds a beat; a bar's first beat is where the chord (and the bass under it) most often changes.

import type { BeatChroma } from './chords.ts'
import { beatAt, type BeatGrid } from './tempo.ts'

/** A grid this close to a beat holds it (songs-local.spec's bar-line check). */
export const HOLD_S = 0.03

const cosine = (a: readonly number[], b: readonly number[]) => {
  let [dot, na, nb] = [0, 0, 0]
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!
    na += a[i]! ** 2
    nb += b[i]! ** 2
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 1 // silence changes nothing
}

/** Two beats' chroma, chord band then bass, summed. */
const pool = (beats: readonly BeatChroma[], from: number) => ({
  chroma: beats[from]!.chroma.map((v, i) => v + beats[from + 1]!.chroma[i]!),
  bass: beats[from]!.bass.map((v, i) => v + beats[from + 1]!.bass[i]!),
})

/**
 * Beats from the grid's first beat to bar 1 (0 to 3): the beat of the bar where the two beats
 * after differ most from the two before, in the chord band and the bass, over the whole song. No
 * change anywhere keeps 0, tempo.ts's beat.
 * shortcut: harmony only, so a song whose chords change on 3 as often as on 1 can land a half bar
 * off (Beat 1 fixes it in two presses); weigh the kick (low onsets on 1 and 3) if real songs do.
 */
export function barPhase(beats: readonly BeatChroma[]): number {
  const change = [0, 0, 0, 0]
  for (let b = 2; b + 1 < beats.length; b++) {
    const [before, after] = [pool(beats, b - 2), pool(beats, b)]
    change[b % 4]! +=
      1 - cosine(before.chroma, after.chroma) + (1 - cosine(before.bass, after.bass))
  }
  let best = 0
  for (let p = 1; p < 4; p++) if (change[p]! > change[best]!) best = p
  return best
}

export interface GridFit {
  /** The grid's beat nearest the song's first downbeat is a bar line: bar 1 counted right. */
  bar1: boolean
  /** How far the grid's nearest beat is from the first downbeat, ms. */
  firstMs: number
  /** The largest miss over every beat from the first downbeat on, ms. */
  maxMs: number
  /** Seconds from the first downbeat the grid holds every beat within HOLD_S: 0 if it misses bar 1. */
  heldS: number
}

/** How a grid fits a song's beats (s, ascending), its first downbeat at index `downbeat`. */
export function gridFit(grid: BeatGrid, beats: readonly number[], downbeat: number): GridFit {
  const beat = 60 / grid.bpm
  const nearest = (t: number) => Math.round(beatAt(grid, t))
  const miss = (t: number) => Math.abs(t - (grid.offset + nearest(t) * beat))
  const first = beats[downbeat]!
  let [maxMs, heldS, held] = [0, 0, true]
  for (const t of beats.slice(downbeat)) {
    const m = miss(t)
    maxMs = Math.max(maxMs, m * 1000)
    if (held && m >= HOLD_S) held = false
    if (held) heldS = t - first
  }
  const firstMs = miss(first) * 1000
  return { bar1: ((nearest(first) % 4) + 4) % 4 === 0, firstMs, maxMs, heldS }
}

// P9-T3's yardstick: chords heard over time scored against the chart the user typed, beat by beat
// on the song's grid. Root, root and third (major or minor, MIREX's "majmin"), and the exact chord
// (root and pitch classes, so "C#m7" and "Dbm7" agree). Pure: no DOM, no Tone, no React.
// shortcut: symbols only (a numeral or slash bass in the chart reads by its symbol head); the
// user's charts have none.

import { Chord, Note } from 'tonal'
import { barsOf } from '../grooves/chart.ts'
import type { BeatGrid } from './tempo.ts'

/** A chord heard from `t` (s) until the next one; null for none. */
export interface Timed {
  t: number
  chord: string | null
}

export interface Score {
  beats: number
  root: number
  third: number
  exact: number
}

interface Read {
  root: number
  third: 'M' | 'm' | null
  pcs: string
}

function read(symbol: string | null): Read | null {
  if (symbol === null) return null
  const c = Chord.get(symbol.replaceAll('♭', 'b').replaceAll('♯', '#').split('/')[0]!)
  const root = Note.chroma(c.tonic ?? '')
  if (c.empty || root === undefined) return null
  const third = c.intervals.includes('3M') ? 'M' : c.intervals.includes('3m') ? 'm' : null
  const pcs = [...new Set(c.notes.map((n) => Note.chroma(n)!))].sort((a, b) => a - b).join()
  return { root, third, pcs }
}

/** Each beat's chord in a looped chart, read mid-beat: a bar's chords share it evenly, "%" or empty holds. */
function chartBeats(chart: string): (string | null)[] {
  const beats: (string | null)[] = []
  for (const bar of barsOf(chart)) {
    const tokens = bar.trim().split(/\s+/).filter(Boolean)
    for (let b = 0; b < 4; b++) {
      const token = tokens[Math.floor(((b + 0.5) * tokens.length) / 4)]
      beats.push(token === undefined || token === '%' ? (beats.at(-1) ?? null) : token)
    }
  }
  return beats
}

/** The chord heard at `t`: the last label starting at or before it. */
function at(labels: readonly Timed[], t: number): string | null {
  let lo = 0
  let hi = labels.length - 1
  if (hi < 0 || labels[0]!.t > t) return null
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (labels[mid]!.t <= t) lo = mid
    else hi = mid - 1
  }
  return labels[lo]!.chord
}

/**
 * The share of the song's beats (from the grid's downbeat to its end) where what's heard at the
 * beat's middle matches the chart, looped; `shift` beats moves the chart later on the grid.
 */
export function scoreChart(
  labels: readonly Timed[],
  chart: string,
  grid: BeatGrid,
  duration: number,
  shift = 0,
): Score {
  const want = chartBeats(chart).map(read)
  const beat = 60 / grid.bpm
  const s = { beats: 0, root: 0, third: 0, exact: 0 }
  if (want.length === 0) return s
  for (let k = 0; grid.offset + (k + 0.5) * beat < duration; k++) {
    const w = want[(((k - shift) % want.length) + want.length) % want.length]
    if (!w) continue
    s.beats++
    const h = read(at(labels, grid.offset + (k + 0.5) * beat))
    if (h?.root !== w.root) continue
    s.root++
    if (h.third === w.third) s.third++
    if (h.pcs === w.pcs) s.exact++
  }
  const n = Math.max(1, s.beats)
  return { beats: s.beats, root: s.root / n, third: s.third / n, exact: s.exact / n }
}

/** The chart's best alignment, by root: what the grid's bar 1 would score if it were right. */
export function bestShift(
  labels: readonly Timed[],
  chart: string,
  grid: BeatGrid,
  duration: number,
): Score & { shift: number } {
  let best = { ...scoreChart(labels, chart, grid, duration), shift: 0 }
  for (let shift = 1; shift < chartBeats(chart).length; shift++) {
    const s = scoreChart(labels, chart, grid, duration, shift)
    if (s.root > best.root) best = { ...s, shift }
  }
  return best
}

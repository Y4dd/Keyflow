// Tempo and beat grid for a song (P5-T4): an onset envelope (how sharply the level rises, 5 ms
// at a time), its autocorrelation for the beat's period, then the envelope folded at tempos
// around it for the exact tempo and where the beats fall. Pure: the decoded channels in, numbers
// out. Written in-house, small.
// shortcut: one steady tempo for the whole song, so a live recording that drifts slides off the
// grid by its end; fit the grid per section if real songs need it (the manual check says).

/** The envelope's hop: 5 ms, so a beat lands within a hop of where it sounds. */
const HOP_S = 0.005
/** Energy is summed over 4 hops (20 ms), longer than a low hum's cycle, so a hum never reads as onsets. */
const WINDOW = 4
/** The tempos guessed; a song outside them reads at double or half, and tap tempo sets it. */
export const MIN_BPM = 60
export const MAX_BPM = 180
/**
 * Where the guess leans when a period and its double both fit (every beat and every other beat
 * repeat alike): funk and soul sit near here, and a tempo an octave away weighs about 0.6.
 */
const PRIOR_BPM = 110
/** Half the period wins when it matches this share as well as the period does. */
const HALF = 0.5

/** A tempo and the time of a downbeat (s); a beat falls every 60 / bpm s either side of it. */
export interface BeatGrid {
  bpm: number
  offset: number
}

const hopOf = (rate: number) => Math.round(rate * HOP_S)

/**
 * Per hop, how much the level rose (RMS over the window, 0 where it fell): high where a note or
 * hit starts. In amplitude, not decibels: on a log scale a soft hat in a gap rises as far as a
 * kick, and eighth-note hats then read as the beat.
 */
export function onsetEnvelope(channels: readonly Float32Array[], rate: number): Float32Array {
  const hop = hopOf(rate)
  const length = channels[0]?.length ?? 0
  const frames = Math.floor(length / hop)
  const energy = new Float64Array(frames)
  for (let f = 0; f < frames; f++)
    for (let i = f * hop; i < (f + 1) * hop; i++) {
      let s = 0
      for (const c of channels) s += c[i]!
      energy[f]! += (s / channels.length) ** 2
    }
  const out = new Float32Array(frames)
  let window = 0
  let level = 0
  for (let f = 0; f < frames; f++) {
    window += energy[f]! - (f >= WINDOW ? energy[f - WINDOW]! : 0)
    const next = Math.sqrt(Math.max(0, window) / (WINDOW * hop))
    if (f >= WINDOW) out[f] = Math.max(0, next - level)
    level = next
  }
  return out
}

/** The tempo and the first beat (s, under one beat from the start) that fit the envelope best. */
export function estimateTempo(env: Float32Array, rate: number): BeatGrid {
  const hopS = hopOf(rate) / rate
  const n = env.length
  let mean = 0
  for (const v of env) mean += v / n
  // the period: the lag where the envelope best matches itself, leaning toward PRIOR_BPM
  const minLag = Math.floor(60 / MAX_BPM / hopS)
  const maxLag = Math.min(n - 1, Math.floor(60 / MIN_BPM / hopS))
  const acf = new Float64Array(Math.max(0, maxLag + 2))
  for (let l = Math.max(1, Math.floor(minLag / 2) - 1); l <= maxLag + 1 && l < n; l++) {
    let sum = 0
    for (let i = 0; i + l < n; i++) sum += (env[i]! - mean) * (env[i + l]! - mean)
    acf[l] = sum / (n - l)
  }
  let lag = Math.round(60 / PRIOR_BPM / hopS)
  let best = -Infinity
  for (let l = minLag; l <= maxLag; l++) {
    const octaves = Math.log2(60 / (l * hopS) / PRIOR_BPM)
    const score = acf[l]! * Math.exp(-0.5 * octaves ** 2)
    if (score > best) [best, lag] = [score, l]
  }
  // a kick on 1 and 3 repeats every two beats louder than every beat: when half the lag matches
  // half as well (soft eighth-note hats match far less), the beat is the half.
  // shortcut: a slow groove with loud eighth-note hats reads double, and no threshold splits the
  // two (kick and snare at 140 make the same pattern as hats over a 70 groove), so Half and Double
  // fix the octave in one press; weigh the low end against the high if real songs show which wins
  const half = Math.round(lag / 2)
  if (half >= minLag && Math.max(acf[half - 1]!, acf[half]!, acf[half + 1]!) > HALF * acf[lag]!)
    lag = lag / 2
  // the lag is a whole number of hops, so up to 3% off
  return findBeat(env, rate, Math.min(MAX_BPM, Math.max(MIN_BPM, 60 / (lag * hopS))), NEAR)
}

/** How far a tempo read off the lag, or tapped, can be from the song's, as a share of it. */
export const NEAR = 0.03

/**
 * Where the beats fall at a tempo (P14-T9), and with `spread` the exact tempo within that share of
 * it: the envelope folded at each tempo, keeping the sharpest beat, then again in steps small
 * enough that the last beat of the song drifts under a hop. `tap` is where the user heard a beat
 * (song s) and how far apart theirs were: the one found is within a quarter beat of one of theirs,
 * so loud off-beats can't pass for the beat, and at half their tempo the song picks between them.
 */
export function findBeat(
  env: Float32Array,
  rate: number,
  bpm: number,
  spread = 0,
  tap: { at: number; beat: number } | null = null,
): BeatGrid {
  const hopS = hopOf(rate) / rate
  const n = env.length
  let grid: BeatGrid = { bpm, offset: 0 }
  let best = 0 // silence keeps the tempo given
  const search = (lo: number, hi: number, step: number) => {
    for (let bpm = lo; bpm <= hi; bpm += step) {
      const period = 60 / bpm
      const bins = Math.max(1, Math.round(period / hopS))
      const sum = new Float64Array(bins)
      const count = new Float64Array(bins)
      const theirs = tap && period / Math.max(1, Math.round(period / tap.beat))
      for (let i = 0; i < n; i++) {
        const b = Math.round(((i * hopS) % period) / hopS) % bins
        sum[b]! += env[i]!
        count[b]!++
      }
      for (let b = 0; b < bins; b++) {
        const beats = tap && theirs ? (tap.at - b * hopS) / theirs : 0
        if (Math.abs(beats - Math.round(beats)) > 1 / 4) continue
        const score = count[b] ? sum[b]! / count[b]! : 0
        if (score > best) [best, grid] = [score, { bpm, offset: b * hopS }]
      }
    }
  }
  search(bpm * (1 - spread), bpm * (1 + spread), 0.05)
  if (!spread) return grid
  const fine = Math.max(0.001, (grid.bpm * grid.bpm * hopS) / (60 * Math.max(1, n * hopS)))
  search(grid.bpm - 0.05, grid.bpm + 0.05, fine)
  return grid
}

/** The tempos a song's grid takes: the field's, and what a backup's song may hold. */
export const BPM_RANGE = [30, 300] as const

/** The tempo the taps give (ms, ascending): the median gap, so one slip doesn't move it; null under four taps. */
export function tapTempo(taps: readonly number[]): number | null {
  if (taps.length < 4) return null
  const gaps = taps
    .slice(1)
    .map((t, i) => t - taps[i]!)
    .sort((a, b) => a - b)
  const mid = gaps.length / 2
  const median = gaps.length % 2 ? gaps[Math.floor(mid)]! : (gaps[mid - 1]! + gaps[mid]!) / 2
  return Math.round(600000 / median) / 10
}

/** How far (ms) from the last tap the taps together put its beat, at the tempo they give. */
export function tapPlace(taps: readonly number[], bpm: number): number {
  const last = taps.length - 1
  const at = taps.map((t, i) => t + ((last - i) * 60_000) / bpm - taps[last]!)
  return at.reduce((a, b) => a + b, 0) / taps.length
}

/** Beats from the downbeat at `t` s: 0 on it, negative before it. */
export const beatAt = (g: BeatGrid, t: number) => ((t - g.offset) * g.bpm) / 60

/** Every beat's time (s) from the song's start to `duration`, ascending. */
export function beatTimes(g: BeatGrid, duration: number): number[] {
  const period = 60 / g.bpm
  const out: number[] = []
  for (let t = g.offset - Math.floor(g.offset / period) * period; t <= duration; t += period)
    out.push(t)
  return out
}

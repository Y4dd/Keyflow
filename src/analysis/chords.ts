// Chord suggestions from a song (P9-T1): a chroma every HOP samples (in a worker, once a song), pooled
// into the beats of the song's grid, scored against chord templates, then smoothed into a chord per
// beat (Viterbi) and read out per bar: the top chord and two alternates, split where the chord
// changes, and which bars sound alike. Pure: no DOM, no Tone. The FFT and chroma are key.ts's.
//
// Scoring (`scoreBeats`) and decoding (`decodeChords`) are apart, so a model's scores (P9-T3) can
// replace the templates and keep the smoothing, bars and repeats.

import { pc, type Key } from '../music/harmony.ts'
import { correlation, foldChroma, pitchClassBins, spectrum } from './key.ts'
import type { BeatGrid } from './tempo.ts'

const BEATS_PER_BAR = 4
/** The rate a song is mixed down to: 2 kHz is the top of the chroma, so a quarter of 44.1 kHz is plenty. */
export const CHROMA_RATE = 11025
/** FFT length: 0.37 s at CHROMA_RATE, bins 2.7 Hz apart, as the key finder's. */
export const WINDOW = 4096
/** A chroma every 1024 samples: 0.09 s, a few per beat at any tempo up to 300 BPM. */
export const HOP = 1024
/** Chroma bands: chords from 100 Hz to 2 kHz (key.ts's), the bass line below. */
const BASS_HZ: [number, number] = [40, 130]
/**
 * Log compression for the chords' chroma (key.ts's COMPRESS is 100): on the user's songs 1 to 10
 * named about 10 points more bars than 100, since a loud bass partial no longer flattens the rest.
 */
const COMPRESS = 10
/** Numbers per frame: the chord band's 12 pitch classes, then the bass's 12. */
export const PER_FRAME = 24

/** Chord templates: semitones above the root, tonal's quality names (as `numeralOf` reads them). */
export const QUALITIES: Record<string, readonly number[]> = {
  M: [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
  '7sus4': [0, 5, 7, 10],
}
const NAMES = Object.keys(QUALITIES)
/** Every chord scored: index root × qualities + quality. */
export const CHORDS = Array.from({ length: 12 * NAMES.length }, (_, i) => ({
  root: Math.floor(i / NAMES.length),
  quality: NAMES[i % NAMES.length]!,
}))
const TEMPLATES = CHORDS.map(({ root, quality }) => {
  const t = new Array<number>(12).fill(0)
  for (const s of QUALITIES[quality]!) t[pc(root + s)] = 1
  return t
})

/**
 * A song's channels as one mono signal near CHROMA_RATE, and its rate: each output sample the mean
 * of `rate / CHROMA_RATE` (rounded) input samples of every channel.
 * shortcut: a box filter, so a little of 9 to 13 kHz (hi-hats) folds into the chord band; use a
 * proper low-pass if hats show up as wrong chords.
 */
export function downmix(
  channels: readonly Float32Array[],
  rate: number,
): { samples: Float32Array; rate: number } {
  const factor = Math.max(1, Math.round(rate / CHROMA_RATE))
  const length = Math.floor((channels[0]?.length ?? 0) / factor)
  const samples = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    let sum = 0
    for (const c of channels) for (let j = 0; j < factor; j++) sum += c[i * factor + j]!
    samples[i] = sum / (factor * channels.length)
  }
  return { samples, rate: rate / factor }
}

/**
 * A chroma every HOP samples (a WINDOW-long frame from there): PER_FRAME numbers each, the chord
 * band's pitch classes (total 1) then the bass's (total 1), zeros where silent. The slow part: a
 * worker runs it once a song, and the grid's beats pool it after (`beatChroma`).
 */
export function chromaFrames(samples: Float32Array, rate: number): Float32Array {
  const count = samples.length < WINDOW ? 0 : Math.floor((samples.length - WINDOW) / HOP) + 1
  const out = new Float32Array(count * PER_FRAME)
  const re = new Float64Array(WINDOW)
  const im = new Float64Array(WINDOW)
  const mags = new Float64Array(WINDOW / 2)
  const bands = [pitchClassBins(WINDOW, rate), pitchClassBins(WINDOW, rate, ...BASS_HZ)]
  for (let f = 0; f < count; f++) {
    spectrum(samples, f * HOP, re, im, mags)
    bands.forEach((pcs, b) => {
      const chroma = foldChroma(mags, pcs, COMPRESS)
      if (chroma) out.set(chroma, f * PER_FRAME + b * 12)
    })
  }
  return out
}

/** One beat's chroma: the mean of the frames centred in it, chord band then bass. */
export interface BeatChroma {
  /** Seconds. */
  start: number
  chroma: number[]
  bass: number[]
}

/**
 * The frames (from `chromaFrames` at `rate`) pooled into the grid's beats, every full bar from the
 * grid's first bar line to the song's end. A beat with no frame centred in it takes the nearest.
 */
export function beatChroma(
  frames: Float32Array,
  rate: number,
  grid: BeatGrid,
  duration: number,
): BeatChroma[] {
  const beat = 60 / grid.bpm
  const bars = Math.max(0, Math.floor((duration - grid.offset) / (beat * BEATS_PER_BAR)))
  const count = frames.length / PER_FRAME
  const centre = (f: number) => (f * HOP + WINDOW / 2) / rate
  const frameAt = (t: number) => Math.round((t * rate - WINDOW / 2) / HOP)
  return Array.from({ length: bars * BEATS_PER_BAR }, (_, b) => {
    const start = grid.offset + b * beat
    let [from, to] = [frameAt(start), frameAt(start + beat)]
    while (from < count && centre(from) < start) from++
    while (to >= 0 && centre(to) >= start + beat) to--
    ;[from, to] = [Math.max(0, from), Math.min(count - 1, to)]
    if (from > to) from = to = Math.min(count - 1, Math.max(0, frameAt(start + beat / 2)))
    const sum = new Array<number>(PER_FRAME).fill(0)
    for (let f = from; f <= to; f++)
      for (let i = 0; i < PER_FRAME; i++) sum[i]! += frames[f * PER_FRAME + i]! / (to - from + 1)
    return { start, chroma: sum.slice(0, 12), bass: sum.slice(12) }
  })
}

/**
 * How much the bass on the root counts beside the chord band's fit: it tells C6 from Am7 (the
 * same notes) and a chord from its relative.
 * shortcut: COMPRESS, BASS, RARE, SHARPNESS, KEY and SWITCH are tuned on three of the user's songs
 * (in-sample: top-1 rose from about 30% to 70% of bars, mean of the songs), REPEAT on synthetic
 * ones; revisit with more songs or a measured model (P9-T3).
 */
const BASS = 0.5

/**
 * Each beat's score for every chord in CHORDS: the chord band's correlation with the chord's notes,
 * plus BASS × the bass's share on its root. Higher fits better; a silent beat scores all 0.
 */
export function scoreBeats(beats: readonly BeatChroma[]): Float64Array[] {
  return beats.map(({ chroma, bass }) => {
    const total = bass.reduce((a, b) => a + b, 0)
    return Float64Array.from(
      CHORDS,
      ({ root }, i) =>
        correlation(chroma, TEMPLATES[i]!) + (total > 0 ? (BASS * bass[root]!) / total : 0),
    )
  })
}

/** Scores to log-probabilities: a fit 0.1 better is about e times likelier. */
const SHARPNESS = 10
/** Log-odds for a chord whose notes are all in the key (its scale, or harmonic minor's). */
const KEY = 1
/**
 * Log-odds against the rarer chords: without them a 9th or a bass riff read as sus2 or 7sus4 in
 * most bars of the user's songs (about half their bars wrong).
 */
const RARE: Record<string, number> = {
  '6': -1.5,
  m6: -1.5,
  sus4: -3,
  '7sus4': -3,
  m7b5: -3,
  sus2: -4.5,
  dim: -4.5,
  aug: -6,
  dim7: -6,
}
/** Log cost of a change on beats 1, 2, 3 and 4 of a bar: chords change on 1, sometimes 3. */
const SWITCH = [1, 3, 2, 3]
/** Bars alike enough to be a repeat: the correlation of their beats' chromas. */
const REPEAT = 0.8

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const MINORS = [
  [0, 2, 3, 5, 7, 8, 10],
  [0, 2, 3, 5, 7, 8, 11],
]
/** Whether all of a chord's notes are in `key`. */
function inKey(root: number, quality: string, key: Key): boolean {
  const scales = key.mode === 'major' ? [MAJOR] : MINORS
  return scales.some((s) => QUALITIES[quality]!.every((x) => s.includes(pc(root + x - key.tonic))))
}

export interface ChordGuess {
  root: number
  /** A QUALITIES name. */
  quality: string
  /** 0 to 1: the share of the beats' likelihood this chord holds, on average. */
  confidence: number
}

export interface BarSuggestion {
  /** Seconds. */
  start: number
  /** The chords as they change in the bar: the beat each starts on (0 to 3), best guess first, then two alternates. */
  segments: { beat: number; chords: ChordGuess[] }[]
  /** The first bar of the group that sounds like this one: a bar joins the first group whose first bar it matches, or starts its own. */
  repeatOf: number
}

/**
 * Bars of chord suggestions from per-beat scores (`scoreBeats`, over beats from `beatChroma`):
 * the likeliest chord sequence, changes costing more off beat 1 and 3, chords in `key` likelier,
 * split per bar where the chord changes, each with its two closest alternates.
 */
export function decodeChords(
  beats: readonly BeatChroma[],
  scores: readonly Float64Array[],
  key: Key | null,
): BarSuggestion[] {
  const n = CHORDS.length
  const prior = Float64Array.from(
    CHORDS,
    ({ root, quality }) => (key && inKey(root, quality, key) ? KEY : 0) + (RARE[quality] ?? 0),
  )
  // per beat: log-likelihoods, and each chord's probability among them
  const logs = scores.map((s) => s.map((x, i) => SHARPNESS * x + prior[i]!))
  const probs = logs.map((l) => {
    const top = Math.max(...l)
    const e = l.map((x) => Math.exp(x - top))
    const sum = e.reduce((a, b) => a + b, 0)
    return e.map((x) => x / sum)
  })
  // Viterbi: stay on a chord free, change at the beat's SWITCH cost
  const back = logs.map(() => new Int16Array(n))
  let best = logs[0] ? Float64Array.from(logs[0]) : new Float64Array(0)
  for (let b = 1; b < logs.length; b++) {
    let from = 0
    for (let i = 1; i < n; i++) if (best[i]! > best[from]!) from = i
    const cost = SWITCH[b % BEATS_PER_BAR]!
    best = best.map((stay, i) => {
      const change = best[from]! - cost
      back[b]![i] = stay >= change ? i : from
      return Math.max(stay, change) + logs[b]![i]!
    })
  }
  const path = new Array<number>(logs.length)
  for (let b = logs.length - 1, at = best.indexOf(Math.max(...best)); b >= 0; b--) {
    path[b] = at
    at = back[b]![at]!
  }

  const bars: BarSuggestion[] = []
  for (let bar = 0; bar * BEATS_PER_BAR < path.length; bar++) {
    const first = bar * BEATS_PER_BAR
    const segments: BarSuggestion['segments'] = []
    for (let b = first; b < first + BEATS_PER_BAR; b++) {
      if (b > first && path[b] === path[b - 1]) continue
      let end = b
      while (end + 1 < first + BEATS_PER_BAR && path[end + 1] === path[b]) end++
      const mean = probs[b]!.map((_, i) => {
        let sum = 0
        for (let x = b; x <= end; x++) sum += probs[x]![i]!
        return sum / (end - b + 1)
      })
      const order = [...mean.keys()]
        .filter((i) => i !== path[b])
        .sort((x, y) => mean[y]! - mean[x]!)
      segments.push({
        beat: b - first,
        chords: [path[b]!, ...order.slice(0, 2)].map((i) => ({
          ...CHORDS[i]!,
          confidence: mean[i]!,
        })),
      })
    }
    bars.push({ start: beats[first]!.start, segments, repeatOf: bar })
  }

  // repeats: each bar joins the first group whose first bar its beats' chromas match
  const shape = (bar: number) =>
    beats.slice(bar * BEATS_PER_BAR, (bar + 1) * BEATS_PER_BAR).flatMap((b) => b.chroma)
  const heads: number[] = []
  for (const [i, bar] of bars.entries()) {
    const v = shape(i)
    const head = heads.find((h) => correlation(v, shape(h)) >= REPEAT)
    if (head === undefined) heads.push(i)
    else bar.repeatOf = head
  }
  return bars
}

/** Every step from a song's chroma frames to its bars of suggestions, on `grid` in `key`. */
export const suggestChords = (
  frames: Float32Array,
  rate: number,
  grid: BeatGrid,
  duration: number,
  key: Key | null,
): BarSuggestion[] => {
  const beats = beatChroma(frames, rate, grid, duration)
  return decodeChords(beats, scoreBeats(beats), key)
}

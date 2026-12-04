// Key estimation for a song (P5-T3): sampled frames -> FFT -> a 12-bin chromagram -> correlation
// against major and minor key profiles. Pure: no DOM, no Tone; the FFT runs in a worker
// (src/state/key.worker.ts) because a song's frames take a moment. Written in-house, small.

import type { Key, KeyMode } from '../music/harmony.ts'

/** Samples per FFT frame: 0.37 s at 44.1 kHz, bins about 2.7 Hz apart, fine enough for a bass line. */
export const FRAME = 16384
/** Frames sampled from a song, spread evenly: the key shows from a spread, not every second. */
export const FRAMES = 120
/**
 * The pitches counted: the FFT's bins are about 2.7 Hz apart, so notes below 100 Hz (a semitone
 * there is under 6 Hz) smear into their neighbours, and above 2 kHz come overtones only.
 * shortcut: no tuning correction and an untuned low end, so a song far from A440 or bass-heavy can
 * lean a semitone; the manual check says whether to add a tuning estimate.
 */
const LOW_HZ = 100
const HIGH_HZ = 2000

/**
 * Krumhansl–Kessler key profiles (1990, published listening-test ratings of how well each pitch
 * class fits a key), tonic first.
 */
const PROFILES: Record<KeyMode, readonly number[]> = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
}

export interface KeyGuess extends Key {
  /** Correlation with the key's profile, -1 to 1: higher fits better. */
  score: number
}

/**
 * `FRAMES` frames of `FRAME` mono samples, taken evenly across the song and joined (a song shorter
 * than that gets fewer, a clip shorter than one frame none). Mono is the channels' mean.
 */
export function sampleFrames(channels: readonly Float32Array[], frames = FRAMES): Float32Array {
  const length = channels[0]?.length ?? 0
  const count = Math.min(frames, Math.floor(length / FRAME))
  const out = new Float32Array(count * FRAME)
  const spread = length - FRAME
  for (let f = 0; f < count; f++) {
    const start = count > 1 ? Math.floor((f * spread) / (count - 1)) : 0
    for (let i = 0; i < FRAME; i++) {
      let sum = 0
      for (const c of channels) sum += c[start + i]!
      out[f * FRAME + i] = sum / channels.length
    }
  }
  return out
}

/** In-place radix-2 FFT; the length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j]!, re[i]!]
      ;[im[i], im[j]] = [im[j]!, im[i]!]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const wr = Math.cos(angle * k)
        const wi = Math.sin(angle * k)
        const a = start + k
        const b = a + size / 2
        const tr = re[b]! * wr - im[b]! * wi
        const ti = re[b]! * wi + im[b]! * wr
        re[b] = re[a]! - tr
        im[b] = im[a]! - ti
        re[a]! += tr
        im[a]! += ti
      }
    }
  }
}

/**
 * The pitch-class energy of joined frames (see `sampleFrames`): each frame's FFT magnitudes from
 * 100 Hz to 2 kHz, summed per pitch class and scaled to total 1 so a loud passage doesn't outweigh
 * a quiet one. Silent frames count for nothing; all-silent gives twelve zeros.
 */
export function chromagram(frames: Float32Array, rate: number): number[] {
  const chroma = new Array<number>(12).fill(0)
  const re = new Float64Array(FRAME)
  const im = new Float64Array(FRAME)
  // the bin to pitch class map is the same for every frame
  const pcs = new Int8Array(FRAME / 2).fill(-1)
  for (let k = 1; k < FRAME / 2; k++) {
    const hz = (k * rate) / FRAME
    if (hz >= LOW_HZ && hz <= HIGH_HZ)
      pcs[k] = ((Math.round(69 + 12 * Math.log2(hz / 440)) % 12) + 12) % 12
  }
  for (let f = 0; f < frames.length / FRAME; f++) {
    for (let i = 0; i < FRAME; i++) {
      // a Hann window keeps a note's energy near its own bin
      re[i] = frames[f * FRAME + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME))
      im[i] = 0
    }
    fft(re, im)
    const frame = new Array<number>(12).fill(0)
    let total = 0
    for (let k = 1; k < FRAME / 2; k++) {
      const pc = pcs[k]!
      if (pc < 0) continue
      const mag = Math.hypot(re[k]!, im[k]!)
      frame[pc]! += mag
      total += mag
    }
    if (total > 1e-6) for (let p = 0; p < 12; p++) chroma[p]! += frame[p]! / total
  }
  const sum = chroma.reduce((a, b) => a + b, 0)
  return sum > 0 ? chroma.map((c) => c / sum) : chroma
}

const correlation = (a: readonly number[], b: readonly number[]) => {
  const mean = (v: readonly number[]) => v.reduce((x, y) => x + y, 0) / v.length
  const [ma, mb] = [mean(a), mean(b)]
  let ab = 0
  let aa = 0
  let bb = 0
  for (let i = 0; i < a.length; i++) {
    ab += (a[i]! - ma) * (b[i]! - mb)
    aa += (a[i]! - ma) ** 2
    bb += (b[i]! - mb) ** 2
  }
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0
}

/**
 * The best-fitting keys for a chromagram, best first (3 by default); none for silence. A song's
 * relative major or minor often scores close behind, which is why the user picks.
 */
export function rankKeys(chroma: readonly number[], top = 3): KeyGuess[] {
  if (!chroma.some((c) => c > 0)) return []
  const all: KeyGuess[] = []
  for (const mode of ['major', 'minor'] as const) {
    for (let tonic = 0; tonic < 12; tonic++) {
      // the profile turned so its tonic sits on this key's tonic
      const turned = chroma.map((_, pc) => PROFILES[mode][(pc - tonic + 12) % 12]!)
      all.push({ tonic, mode, score: correlation(chroma, turned) })
    }
  }
  return all.sort((a, b) => b.score - a.score).slice(0, top)
}

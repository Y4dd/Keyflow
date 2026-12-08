// The input ChordMini's chord model (MIT, huggingface musetric/chordmini-onnx; P9-T3 measured it,
// P9-T4 runs it in songChordModel.worker.ts) was trained on, librosa 0.11's recursive constant-Q transform (hop 2048, 144 bins from C1, 24 to an
// octave at 22050 Hz) as log(|CQT| + 1e-6), and the model's 170 labels read back as chords. The
// transform runs from the plan the model ships (cqt-plan.bin, baked from librosa: its resampling
// filter and each octave's sparse FFT basis), its format read from musetric's MIT decoder. Pure:
// no DOM, no Tone, no React.

import { fft } from './key.ts'

/** The model's frames: hop 2048 at 22050 Hz. */
export const MODEL_RATE = 22050
export const MODEL_HOP = 2048
/** The model's static input: 16 windows of 108 frames of 144 bins a run. */
export const WINDOWS = 16
export const SEQ = 108
export const BINS = 144
export const LABELS = 170
/** ChordMini's smoothing: logits summed over 9 frames, within a window. */
const SMOOTH_RADIUS = 4

export interface CqtPlan {
  earlyDownsamples: number
  octaves: { index: number; hop: number; fftSize: number; binStart: number; binCount: number }[]
  /** Each bin's coefficients: rowOffsets[b] to rowOffsets[b + 1] in fftBins and coefficients. */
  rowOffsets: Uint32Array
  fftBins: Uint32Array
  /** Interleaved re, im. */
  coefficients: Float32Array
  /** The symmetric FIR's taps from its centre out. */
  half: Float32Array
}

const MAGIC = 0x5451434d
const HEADER = 128

/** Reads cqt-plan.bin; throws on a file that isn't one, or a plan for another input. */
export function decodePlan(buffer: ArrayBuffer): CqtPlan {
  const d = new DataView(buffer)
  if (buffer.byteLength < HEADER || d.getUint32(0, true) !== MAGIC)
    throw new Error('Not a CQT plan')
  if (HEADER + d.getUint32(60, true) !== buffer.byteLength) throw new Error('CQT plan truncated')
  const u32 = (at: number) => d.getUint32(at, true)
  const nBins = u32(28)
  if (
    d.getFloat64(16, true) !== MODEL_RATE ||
    u32(24) !== MODEL_HOP ||
    nBins !== BINS ||
    u32(12) !== 1
  )
    throw new Error('CQT plan for another input')
  const [octaveCount, taps, count] = [u32(48), u32(52), u32(56)]
  const octaves = Array.from({ length: octaveCount }, (_, i) => {
    const at = u32(72) + i * 32
    const o = {
      index: u32(at),
      hop: u32(at + 12),
      fftSize: u32(at + 16),
      binStart: u32(at + 20),
      binCount: u32(at + 24),
    }
    if (o.fftSize & (o.fftSize - 1)) throw new Error('CQT plan FFT size not a power of two')
    return o
  })
  // slice copies, so the arrays are aligned whatever the buffer
  return {
    earlyDownsamples: u32(36),
    octaves,
    rowOffsets: new Uint32Array(buffer.slice(u32(76), u32(76) + (nBins + 1) * 4)),
    fftBins: new Uint32Array(buffer.slice(u32(80), u32(80) + count * 4)),
    coefficients: new Float32Array(buffer.slice(u32(84), u32(84) + count * 8)),
    half: new Float32Array(buffer.slice(u32(92), u32(92) + ((taps + 1) / 2) * 4)),
  }
}

/**
 * Halves the rate through the plan's symmetric low-pass FIR, centred, zeros past the ends (as
 * librosa's resampler, scaled by `gain`: √2 inside the CQT, 1 to bring 44.1 kHz audio to 22.05).
 * shortcut: direct convolution, about a second for a six-minute song; FFT convolution if it shows.
 */
export function halve(x: Float32Array, half: Float32Array, gain: number): Float32Array {
  const out = new Float32Array(Math.ceil(x.length / 2))
  const delay = half.length - 1
  for (let i = 0; i < out.length; i++) {
    const c = 2 * i
    let v = half[0]! * x[c]!
    for (let k = 1; k <= delay; k++) {
      const a = c - k >= 0 ? x[c - k]! : 0
      const b = c + k < x.length ? x[c + k]! : 0
      v += half[k]! * (a + b)
    }
    out[i] = v * gain
  }
  return out
}

/** log(|CQT| + 1e-6) of mono 22050 Hz audio: frames × BINS, frame f centred on f × MODEL_HOP. */
export function logCqt(
  pcm: Float32Array,
  plan: CqtPlan,
): { frames: number; features: Float32Array } {
  // each octave's signal: the early downsample, then one more halving an octave
  const levels: Float32Array[] = []
  let y = pcm
  for (let i = 0; i < plan.earlyDownsamples; i++) y = halve(y, plan.half, Math.SQRT2)
  for (let o = 0; o < plan.octaves.length; o++) {
    if (o > 0) y = halve(y, plan.half, Math.SQRT2)
    levels.push(y)
  }
  const frames = Math.min(
    ...plan.octaves.map((o) => 1 + Math.floor(levels[o.index]!.length / o.hop)),
  )
  const features = new Float32Array(frames * BINS)
  for (const o of plan.octaves) {
    const x = levels[o.index]!
    const n = o.fftSize
    const re = new Float64Array(n)
    const im = new Float64Array(n)
    for (let f = 0; f < frames; f++) {
      // a frame centred on its hop, zeros past the ends (librosa's constant padding)
      const start = f * o.hop - n / 2
      for (let k = 0; k < n; k++) {
        const at = start + k
        re[k] = at >= 0 && at < x.length ? x[at]! : 0
        im[k] = 0
      }
      fft(re, im)
      for (let b = o.binStart; b < o.binStart + o.binCount; b++) {
        let sr = 0
        let si = 0
        for (let c = plan.rowOffsets[b]!; c < plan.rowOffsets[b + 1]!; c++) {
          const k = plan.fftBins[c]!
          const cr = plan.coefficients[2 * c]!
          const ci = plan.coefficients[2 * c + 1]!
          sr += cr * re[k]! - ci * im[k]!
          si += cr * im[k]! + ci * re[k]!
        }
        features[f * BINS + b] = Math.log(Math.hypot(sr, si) + 1e-6)
      }
    }
  }
  return { frames, features }
}

/** The model's runs: features cut into windows of SEQ frames, zero-padded to whole runs of WINDOWS. */
export function runsOf(features: Float32Array, frames: number): Float32Array[] {
  const size = WINDOWS * SEQ * BINS
  const runs = Math.max(1, Math.ceil(frames / (WINDOWS * SEQ)))
  return Array.from({ length: runs }, (_, r) => {
    const run = new Float32Array(size)
    run.set(features.subarray(r * size, Math.min((r + 1) * size, frames * BINS)))
    return run
  })
}

/**
 * Each frame's `k` best labels, best first (frames × k): logits (whole runs × LABELS, padding
 * included) summed over 9 frames within the frame's window, as musetric's smoothArgmax shader does.
 * With `probs` (frames × k) it also gets their probabilities: a softmax of the mean logits.
 */
export function smoothTop(
  logits: Float32Array,
  frames: number,
  k = 1,
  probs?: Float32Array,
): Int32Array {
  const out = new Int32Array(frames * k)
  const sums = new Float64Array(LABELS)
  const order = Array.from({ length: LABELS }, (_, l) => l)
  for (let f = 0; f < frames; f++) {
    const w = f - (f % SEQ)
    sums.fill(0)
    let count = 0
    for (let g = Math.max(w, f - SMOOTH_RADIUS); g <= Math.min(w + SEQ - 1, f + SMOOTH_RADIUS); g++)
      if (g * LABELS < logits.length) {
        count++
        for (let l = 0; l < LABELS; l++) sums[l]! += logits[g * LABELS + l]!
      }
    // stable: a tie keeps the lower label, as an argmax does
    order.sort((x, y) => sums[y]! - sums[x]! || x - y)
    out.set(order.slice(0, k), f * k)
    if (!probs) continue
    const top = sums[order[0]!]! / count
    let total = 0
    for (let l = 0; l < LABELS; l++) total += Math.exp(sums[l]! / count - top)
    for (let i = 0; i < k; i++) probs[f * k + i] = Math.exp(sums[order[i]!]! / count - top) / total
  }
  return out
}

const ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
/** The vocabulary's 14 qualities a root, in order, as chord symbols (tonal reads them). */
const QUALITIES = [
  'm',
  '',
  'dim',
  'aug',
  'm6',
  '6',
  'm7',
  'mMaj7',
  'maj7',
  '7',
  'dim7',
  'm7b5',
  'sus2',
  'sus4',
]

/** A label as a chord symbol ("C#m7"), or null for the model's unknown and no-chord labels. */
export const chordOfLabel = (label: number): string | null =>
  label < 168 ? ROOTS[Math.floor(label / 14)]! + QUALITIES[label % 14]! : null

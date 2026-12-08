import { describe, expect, it } from 'vitest'
import {
  BINS,
  LABELS,
  MODEL_HOP,
  MODEL_RATE,
  SEQ,
  WINDOWS,
  chordOfLabel,
  decodePlan,
  halve,
  logCqt,
  runsOf,
  smoothTop,
} from './cqt.ts'

/**
 * A plan in cqt-plan.bin's layout: one octave at 11025 Hz (after one early downsample), every bin
 * reading one FFT bin with coefficient 1, and a 3-tap FIR [0.25, 0.5, 0.25].
 */
function toyPlan(fftBin: number): ArrayBuffer {
  const count = BINS
  const at = { octaves: 128, rows: 160, bins: 160 + (BINS + 1) * 4 }
  const coefs = at.bins + count * 4
  const down = coefs + count * 8
  const end = down + 2 * 4
  const buf = new ArrayBuffer(end)
  const d = new DataView(buf)
  const u = (o: number, v: number) => d.setUint32(o, v, true)
  u(0, 0x5451434d)
  u(12, 1)
  d.setFloat64(16, MODEL_RATE, true)
  u(24, MODEL_HOP)
  u(28, BINS)
  u(36, 1) // early downsamples
  ;[48, 52, 56, 60].forEach((o, i) => u(o, [1, 3, count, end - 128][i]!))
  ;[72, 76, 80, 84, 92].forEach((o, i) => u(o, [at.octaves, at.rows, at.bins, coefs, down][i]!))
  u(at.octaves + 12, MODEL_HOP / 2) // octave 0: hop, FFT size, its bins from 0
  u(at.octaves + 16, 512)
  u(at.octaves + 24, BINS)
  for (let b = 0; b <= BINS; b++) u(at.rows + b * 4, b)
  for (let c = 0; c < count; c++) {
    u(at.bins + c * 4, fftBin)
    d.setFloat32(coefs + c * 8, 1, true)
  }
  d.setFloat32(down, 0.5, true)
  d.setFloat32(down + 4, 0.25, true)
  return buf
}

describe('the chord model input (P9-T3)', () => {
  it('reads a plan and refuses what is not one', () => {
    const plan = decodePlan(toyPlan(8))
    expect(plan.octaves).toEqual([
      { index: 0, hop: 1024, fftSize: 512, binStart: 0, binCount: BINS },
    ])
    expect([...plan.half]).toEqual([0.5, 0.25])
    expect(() => decodePlan(new ArrayBuffer(256))).toThrow('Not a CQT plan')
    expect(() => decodePlan(toyPlan(8).slice(0, 300))).toThrow()
  })

  it('halves the rate through the filter, zeros past the ends', () => {
    const out = halve(new Float32Array([1, 1, 1, 1, 1]), new Float32Array([0.5, 0.25]), 2)
    expect([...out]).toEqual([1.5, 2, 1.5])
  })

  it('projects each frame onto its FFT bins: a sine at the bin reads loud, silence reads 1e-6', () => {
    // FFT bin 8 of 512 at 11025 Hz
    const hz = (8 * 11025) / 512
    const pcm = Float32Array.from({ length: MODEL_RATE }, (_, i) =>
      Math.sin((2 * Math.PI * hz * i) / MODEL_RATE),
    )
    const { frames, features } = logCqt(pcm, decodePlan(toyPlan(8)))
    expect(frames).toBe(1 + Math.floor(MODEL_RATE / 2 / 1024))
    // a mid frame: a full-scale sine's bin holds about 512 / 2 × the FIR's gain at that frequency
    expect(features[5 * BINS]).toBeGreaterThan(Math.log(100))
    expect(logCqt(new Float32Array(MODEL_RATE), decodePlan(toyPlan(8))).features[0]).toBeCloseTo(
      Math.log(1e-6),
    )
  })

  it('cuts features into zero-padded runs and smooths within a window', () => {
    const frames = WINDOWS * SEQ + 3
    const runs = runsOf(new Float32Array(frames * BINS).fill(1), frames)
    expect(runs.map((r) => r.length)).toEqual([WINDOWS * SEQ * BINS, WINDOWS * SEQ * BINS])
    expect(runs[1]![3 * BINS - 1]).toBe(1)
    expect(runs[1]![3 * BINS]).toBe(0)
    // one frame shouts label 5 at the end of window 0; window 1 never hears it
    const logits = new Float32Array(2 * SEQ * LABELS)
    logits[(SEQ - 1) * LABELS + 5] = 9
    const labels = smoothTop(logits, 2 * SEQ)
    expect(labels[SEQ - 5]).toBe(5)
    expect(labels[SEQ - 6]).toBe(0)
    expect(labels[SEQ]).toBe(0)
    logits[(SEQ - 2) * LABELS + 7] = 4
    expect([...smoothTop(logits, 2 * SEQ, 3).subarray(3 * (SEQ - 3), 3 * (SEQ - 2))]).toEqual([
      5, 7, 0,
    ])
    // probabilities: a softmax of the mean logits over the 7 frames there (9 / 7 for 5, 4 / 7 for 7)
    const probs = new Float32Array(2 * SEQ * 3)
    smoothTop(logits, 2 * SEQ, 3, probs)
    const [p5, p7] = probs.subarray(3 * (SEQ - 3), 3 * (SEQ - 2))
    const total = Math.exp(9 / 7) + Math.exp(4 / 7) + (LABELS - 2)
    expect(p5).toBeCloseTo(Math.exp(9 / 7) / total, 5)
    expect(p7).toBeCloseTo(Math.exp(4 / 7) / total, 5)
  })

  it('reads labels as chords', () => {
    expect([0, 1, 11, 14 * 4 + 8, 14 * 10 + 9, 168, 169].map(chordOfLabel)).toEqual([
      'Cm',
      'C',
      'Cm7b5',
      'Emaj7',
      'A#7',
      null,
      null,
    ])
  })
})

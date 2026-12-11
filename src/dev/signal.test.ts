import { describe, expect, it } from 'vitest'
import {
  dropouts,
  noteShape,
  OCTAVES,
  onsetTime,
  pitchHz,
  spectrum,
  windowStats,
  kWeighting,
  loudnessLufs,
} from './signal.ts'

const RATE = 1000
const sine = (hz: number, amp: number, seconds: number) =>
  Float32Array.from(
    { length: seconds * RATE },
    (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / RATE),
  )

describe('windowStats', () => {
  it('measures peak and RMS', () => {
    const s = windowStats(sine(10, 0.5, 1), RATE, 0, 1)
    expect(s.peak).toBeCloseTo(0.5, 2)
    expect(s.rmsDb).toBeCloseTo(20 * Math.log10(0.5 / Math.SQRT2), 1)
  })

  it('reads -Infinity dB and 0 hf for silence', () => {
    expect(windowStats(new Float32Array(100), RATE, 0, 0.1)).toEqual({
      peak: 0,
      rmsDb: -Infinity,
      hf: 0,
    })
  })

  it('hf rises with frequency', () => {
    const low = windowStats(sine(10, 0.5, 1), RATE, 0, 1).hf
    const high = windowStats(sine(100, 0.5, 1), RATE, 0, 1).hf
    expect(high).toBeGreaterThan(low * 5)
  })

  it('looks only inside the window, clamped to the buffer', () => {
    const x = new Float32Array(1000)
    x[900] = 0.9
    expect(windowStats(x, RATE, 0, 0.5).peak).toBe(0)
    expect(windowStats(x, RATE, 0.5, 5).peak).toBeCloseTo(0.9)
  })
})

describe('onsetTime', () => {
  it('finds the first sample above the threshold', () => {
    const x = new Float32Array(1000)
    x[250] = -0.01
    expect(onsetTime(x, RATE, 0.001)).toBe(0.25)
    expect(onsetTime(new Float32Array(10), RATE, 0.001)).toBeNull()
  })
})

describe('pitchHz', () => {
  const rate = 48000
  const tone = (hz: number, shape: (phase: number) => number) =>
    Float32Array.from({ length: rate / 2 }, (_, i) => shape(((hz * i) / rate) % 1))

  it('finds the fundamental of a sine and a sawtooth within a few cents', () => {
    for (const hz of [220, 246.94]) {
      for (const shape of [(p: number) => Math.sin(2 * Math.PI * p), (p: number) => 2 * p - 1]) {
        const found = pitchHz(tone(hz, shape), rate, 0.1, 0.3, 180, 300)
        expect(Math.abs(1200 * Math.log2(found! / hz))).toBeLessThan(5)
      }
    }
  })

  it('returns null for silence or a window too short to search', () => {
    expect(pitchHz(new Float32Array(rate), rate, 0, 0.5, 180, 300)).toBeNull()
    expect(pitchHz(tone(220, Math.sin), rate, 0, 0.001, 180, 300)).toBeNull()
  })
})

describe('dropouts', () => {
  const run = (...parts: [number, number][]) =>
    Float32Array.from(parts.flatMap(([value, n]) => Array<number>(n).fill(value)))
  it('counts short gaps of exact silence between sounds', () => {
    expect(dropouts(run([0.5, 10], [0, 6], [0.5, 10], [0, 6], [0.5, 1]), RATE)).toBe(2)
  })
  it('ignores silence before the first sound and after the last, and rests', () => {
    expect(dropouts(run([0, 6], [0.5, 10], [0, 6]), RATE)).toBe(0)
    expect(dropouts(run([0.5, 10], [0, 114], [0.5, 10]), RATE)).toBe(0)
  })
})

describe('spectrum (P7-T4)', () => {
  const R = 48000
  const tone = (hz: number, amp: number, seconds = 1) =>
    Float32Array.from({ length: seconds * R }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / R))

  it('puts a sine in its octave band, at its RMS level', () => {
    const s = spectrum(tone(1000, 0.5), R, 0, 1)
    const band = OCTAVES.indexOf(1000)
    expect(s.bandsDb[band]).toBeCloseTo(20 * Math.log10(0.5 / Math.SQRT2), 0)
    for (const [i, d] of s.bandsDb.entries())
      if (i !== band) expect(d).toBeLessThan(s.bandsDb[band]! - 30) // the window's cut edges leak a little
    expect(s.centroidHz).toBeCloseTo(1000, -1)
  })

  it('sums its bands to the window’s RMS: a hit at its very start, a partial under the lowest band', () => {
    const sum = (bandsDb: number[]) =>
      10 * Math.log10(bandsDb.reduce((t, d) => t + 10 ** (d / 10), 0))
    const hit = Float32Array.from({ length: R / 2 }, (_, i) =>
      i < 1500 ? Math.sin((2 * Math.PI * 3000 * i) / R) * Math.exp(-i / 300) : 0,
    )
    for (const [x, label] of [
      [hit, 'a 30 ms hit'],
      [tone(35, 0.5), 'a 35 Hz sine'],
    ] as const)
      expect(sum(spectrum(x, R, 0, x.length / R).bandsDb), label).toBeCloseTo(
        windowStats(x, R, 0, x.length / R).rmsDb,
        0,
      )
  })

  it('adds two sounds’ bands as powers, and reads silence as empty', () => {
    const low = tone(125, 0.3)
    const both = low.map((x, i) => x + 0.3 * Math.sin((2 * Math.PI * 4000 * i) / R))
    const s = spectrum(both, R, 0, 1)
    expect(s.bandsDb[OCTAVES.indexOf(125)]).toBeCloseTo(s.bandsDb[OCTAVES.indexOf(4000)]!, 0)
    expect(s.centroidHz!).toBeGreaterThan(1500)
    expect(spectrum(new Float32Array(R), R, 0, 1)).toEqual({
      bandsDb: OCTAVES.map(() => -Infinity),
      centroidHz: null,
    })
  })
})

describe('noteShape (P7-T4)', () => {
  const R = 1000
  // a 100 ms linear attack to 0.8, held, cut at 1 s, then a 200 ms linear fade
  const shaped = Float32Array.from({ length: 2 * R }, (_, i) => {
    const t = i / R
    const level = t < 0.1 ? 8 * t : t < 1 ? 0.8 : Math.max(0, 0.8 * (1 - (t - 1) / 0.2))
    return level * (i % 2 ? 1 : -1)
  })

  it('reads attack, the drop while held and the release', () => {
    const s = noteShape(shaped, R, 0, 1, 2)
    expect(s.attack!).toBeGreaterThan(0.07)
    expect(s.attack!).toBeLessThan(0.1)
    expect(s.heldDropDb).toBeCloseTo(0, 1)
    expect(s.release!).toBeGreaterThan(0.18)
    expect(s.release!).toBeLessThanOrEqual(0.2)
  })

  it('reads a pluck’s fall while held, and nothing for silence', () => {
    const pluck = Float32Array.from({ length: R }, (_, i) => Math.exp(-i / 100) * (i % 2 ? 1 : -1))
    expect(noteShape(pluck, R, 0, 0.5, 1).heldDropDb!).toBeGreaterThan(15)
    expect(noteShape(new Float32Array(R), R, 0, 0.5, 1)).toEqual({
      attack: null,
      heldDropDb: null,
      release: null,
    })
  })
})

describe('loudness (BS.1770, P12-T6)', () => {
  it('derives the standard’s K-weighting at 48 kHz', () => {
    const [shelf, highpass] = kWeighting(48000)
    const published = [
      [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
      [1, -2, 1, -1.99004745483398, 0.99007225036621],
    ]
    for (const [i, c] of [shelf, highpass].entries())
      c.forEach((x, j) => expect(x).toBeCloseTo(published[i]![j]!, 4))
  })

  it('reads a full-scale 997 Hz sine in one side as −3.01 LUFS, in both as 0', () => {
    for (const rate of [44100, 48000]) {
      const sine = Float32Array.from({ length: rate * 2 }, (_, i) =>
        Math.sin((2 * Math.PI * 997 * i) / rate),
      )
      const silent = new Float32Array(sine.length)
      expect(loudnessLufs([sine, silent], rate, 0, 2)).toBeCloseTo(-3.01, 1)
      expect(loudnessLufs([sine, sine], rate, 0, 2)).toBeCloseTo(0, 1)
      expect(loudnessLufs([silent, silent], rate, 0, 2)).toBeNull()
    }
  })
})

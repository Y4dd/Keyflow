import { describe, expect, it } from 'vitest'
import { beatChroma, chromaFrames, downmix, type BeatChroma } from './chords.ts'
import { barPhase, gridFit } from './downbeat.ts'
import { estimateTempo, onsetEnvelope, type BeatGrid } from './tempo.ts'

const RATE = 22050

/**
 * A synthetic band: a kick on 1 and 3, a snare on 2 and 4, hats on every eighth, and a chord
 * with its root in the bass changing on every bar (Am Dm F E). `pickup` beats of drums alone come
 * before bar 1. The tempo moves evenly from `from` to `to` BPM across the beats, so `to !== from`
 * drifts. Returns the samples and every beat's time, bar 1 at index `pickup`.
 */
function band(from: number, to: number, bars: number, pickup = 2) {
  const count = pickup + bars * 4
  const beats = [0.3]
  for (let k = 1; k <= count; k++) {
    const bpm = from + ((to - from) * (k - 1)) / (count - 1)
    beats.push(beats[k - 1]! + 60 / bpm)
  }
  const out = new Float32Array(Math.ceil((beats[count]! + 1) * RATE))
  let seed = 3
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2
  const hit = (t: number, len: number, level: number, wave: (i: number) => number) => {
    const start = Math.round(t * RATE)
    for (let i = 0; i < len * RATE && start + i < out.length; i++)
      out[start + i]! += level * Math.exp(-i / (len * RATE * 0.25)) * wave(i)
  }
  const sine = (hz: number) => (i: number) => Math.sin((2 * Math.PI * hz * i) / RATE)
  const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)
  const chords = [
    [57, 60, 64],
    [62, 65, 69],
    [65, 69, 72],
    [64, 68, 71],
  ]
  for (let k = 0; k < count; k++) {
    const [t, next] = [beats[k]!, beats[k + 1]!]
    const inBar = (((k - pickup) % 4) + 4) % 4
    if (inBar === 0 || inBar === 2) hit(t, 0.15, 0.7, sine(60))
    else hit(t, 0.08, 0.4, noise)
    hit(t, 0.03, 0.1, noise)
    hit((t + next) / 2, 0.03, 0.1, noise)
    if (k < pickup) continue
    const chord = chords[Math.floor((k - pickup) / 4) % 4]!
    const [a, b] = [Math.round(t * RATE), Math.round(next * RATE)]
    for (let i = a; i < b && i < out.length; i++) {
      let v = 0.5 * Math.sin((2 * Math.PI * hz(chord[0]! - 24) * i) / RATE)
      for (const m of chord) v += Math.sin((2 * Math.PI * hz(m) * i) / RATE)
      out[i]! += 0.08 * v
    }
  }
  return { samples: out, beats, downbeat: pickup, duration: out.length / RATE }
}

/** What the Song view does with a song: tempo.ts's grid, then bar 1 from the chords' chroma. */
function listen(samples: Float32Array, duration: number) {
  const guess = estimateTempo(onsetEnvelope([samples], RATE), RATE)
  const mixed = downmix([samples], RATE)
  const frames = chromaFrames(mixed.samples, mixed.rate)
  const phase = barPhase(beatChroma(frames, mixed.rate, guess, duration))
  const grid: BeatGrid = { ...guess, offset: guess.offset + (phase * 60) / guess.bpm }
  return { guess, grid }
}

const flat = (n: number, pc: number): BeatChroma => {
  const chroma = new Array<number>(12).fill(0)
  chroma[pc] = 1
  return { start: n, chroma, bass: [...chroma] }
}

describe('barPhase', () => {
  it('puts bar 1 on the beat where the harmony changes', () => {
    // a chord every four beats, changing on the grid's second beat
    const beats = Array.from({ length: 32 }, (_, b) => flat(b, Math.floor((b + 3) / 4) % 3))
    expect(barPhase(beats)).toBe(1)
  })

  it('keeps the grid’s first beat when nothing changes', () => {
    expect(barPhase(Array.from({ length: 32 }, (_, b) => flat(b, 0)))).toBe(0)
    expect(barPhase([])).toBe(0)
  })
})

describe('gridFit', () => {
  const beats = Array.from({ length: 40 }, (_, k) => 0.5 + k * 0.6) // 100 BPM

  it('reads a grid on the beats with bar 1 right', () => {
    const fit = gridFit({ bpm: 100, offset: 0.5 + 2 * 2.4 }, beats, 0)
    expect(fit.bar1).toBe(true)
    expect(fit.firstMs).toBeCloseTo(0)
    expect(fit.maxMs).toBeCloseTo(0)
    expect(fit.heldS).toBeCloseTo(beats.at(-1)! - 0.5)
  })

  it('says when bar 1 is a beat off, and when the grid slides off the beats', () => {
    expect(gridFit({ bpm: 100, offset: 1.1 }, beats, 0).bar1).toBe(false)
    // bar 1 counted right though the grid is off it: firstMs says by how much
    const late = gridFit({ bpm: 100, offset: 0.55 }, beats, 0)
    expect(late.bar1).toBe(true)
    expect(late.firstMs).toBeCloseTo(50)
    const slow = gridFit({ bpm: 99, offset: 0.5 }, beats, 0) // 6 ms more a beat
    expect(slow.bar1).toBe(true)
    expect(slow.maxMs).toBeGreaterThan(200)
    expect(slow.heldS).toBeCloseTo(4 * 0.6) // the 6th beat is 30 ms out
  })
})

// The baseline P9-T5 measures a beat model against: tempo.ts holds one tempo for the whole song.
describe('synthetic songs (P9-T5)', () => {
  it('a steady song: bar 1 found after a pickup, the grid on every beat', () => {
    const song = band(100, 100, 24)
    const { grid } = listen(song.samples, song.duration)
    const fit = gridFit(grid, song.beats, song.downbeat)
    expect(fit.bar1).toBe(true)
    expect(fit.maxMs).toBeLessThan(30)
  })

  it('a drifting song: bar 1 counted right; tempo.ts slides off the beats (reported)', () => {
    const song = band(96, 106, 48)
    const { grid } = listen(song.samples, song.duration)
    const fit = gridFit(grid, song.beats, song.downbeat)
    expect(fit.bar1).toBe(true)
    // the measure a beat model must beat: one tempo can't follow a 10% drift
    console.log(
      `[P9-T5] tempo.ts on a 96 to 106 BPM drift: ${fit.firstMs.toFixed(0)} ms off bar 1, largest miss ${fit.maxMs.toFixed(0)} ms, within 30 ms for ${fit.heldS.toFixed(1)} of ${(song.beats.at(-1)! - song.beats[song.downbeat]!).toFixed(1)} s`,
    )
    expect(fit.maxMs).toBeGreaterThan(30)
  })
})

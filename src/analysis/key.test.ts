import { describe, expect, it } from 'vitest'
import { chromagram, FRAME, fft, rankKeys, sampleFrames } from './key.ts'

const RATE = 22050

/** A progression of chords (MIDI notes each), one second per chord, notes with three overtones. */
function song(chords: number[][], seconds = 1): Float32Array {
  const out = new Float32Array(chords.length * seconds * RATE)
  chords.forEach((notes, c) => {
    for (const note of notes) {
      const hz = 440 * 2 ** ((note - 69) / 12)
      for (let h = 1; h <= 3; h++) {
        for (let i = 0; i < seconds * RATE; i++) {
          out[c * seconds * RATE + i]! +=
            Math.sin((2 * Math.PI * hz * h * i) / RATE) / h / notes.length
        }
      }
    }
  })
  return out
}

const triad = (root: number, minor = false) => [root, root + (minor ? 3 : 4), root + 7]
/** The progression's top guess as [tonic, mode]. */
const best = (audio: Float32Array) => {
  const [g] = rankKeys(chromagram(sampleFrames([audio], 12), RATE))
  return [g?.tonic, g?.mode]
}

describe('fft', () => {
  it('puts a sine in its own bin', () => {
    const re = new Float64Array(64)
    const im = new Float64Array(64)
    for (let i = 0; i < 64; i++) re[i] = Math.sin((2 * Math.PI * 5 * i) / 64)
    fft(re, im)
    const mags = Array.from(re, (r, i) => Math.hypot(r, im[i]!))
    expect(mags.indexOf(Math.max(...mags.slice(0, 32)))).toBe(5)
    expect(mags[5]).toBeCloseTo(32, 5)
    expect(mags[6]).toBeLessThan(1e-9)
  })
})

describe('sampleFrames', () => {
  it('joins evenly spaced mono frames, fewer for a short song and none under one frame', () => {
    const left = new Float32Array(FRAME * 10).fill(1)
    const right = new Float32Array(FRAME * 10).fill(0)
    const frames = sampleFrames([left, right], 4)
    expect(frames.length).toBe(4 * FRAME)
    expect(frames[0]).toBe(0.5)
    expect(sampleFrames([left], 99).length).toBe(10 * FRAME)
    expect(sampleFrames([new Float32Array(FRAME - 1)]).length).toBe(0)
    expect(sampleFrames([]).length).toBe(0)
  })
})

describe('chromagram', () => {
  it('lands a note on its pitch class and sums to 1', () => {
    const chroma = chromagram(sampleFrames([song([[57]])], 3), RATE) // A3
    expect(chroma.indexOf(Math.max(...chroma))).toBe(9)
    expect(chroma.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
  })

  it('is twelve zeros for silence, and no key comes of it', () => {
    const chroma = chromagram(new Float32Array(FRAME * 3), RATE)
    expect(chroma).toEqual(new Array(12).fill(0))
    expect(rankKeys(chroma)).toEqual([])
  })
})

describe('rankKeys', () => {
  // I–IV–V–I in the key, close-voiced from the tonic's octave
  it.each([
    ['C major', 60, false, [0, 'major']],
    ['E major', 64, false, [4, 'major']],
    ['B♭ major', 58, false, [10, 'major']],
    ['A minor', 57, true, [9, 'minor']],
    ['D minor', 62, true, [2, 'minor']],
    ['F♯ minor', 54, true, [6, 'minor']],
  ] as const)('finds %s from its chords', (_, tonic, minor, key) => {
    const chords = [
      triad(tonic, minor),
      triad(tonic + 5, minor),
      triad(tonic + 7),
      triad(tonic, minor),
    ]
    expect(best(song(chords))).toEqual(key)
  })

  // P5-T11: a real E minor soul song came out A major, A minor, D major, its loudest partials on A
  // outweighing the E minor heard across the rest of the spectrum. This missed the same way (E
  // minor fourth) with linear magnitudes and Krumhansl–Kessler profiles.
  it('offers E minor under a lead held on A', () => {
    const chords = [[52, 55, 59, 62], triad(50), triad(45, true), triad(52, true)] // Em7 D Am Em
    const audio = song(chords)
    const lead = song(chords.map(() => [69]))
    audio.forEach((_, i) => (audio[i]! += 0.5 * lead[i]!))
    const guesses = rankKeys(chromagram(sampleFrames([audio], 12), RATE))
    expect(guesses.map((g) => [g.tonic, g.mode])).toContainEqual([4, 'minor'])
  })

  it('gives three candidates, best first, each with a score', () => {
    const guesses = rankKeys(
      chromagram(sampleFrames([song([triad(60), triad(65), triad(67), triad(60)])], 6), RATE),
    )
    expect(guesses).toHaveLength(3)
    expect(guesses[0]).toMatchObject({ tonic: 0, mode: 'major' })
    expect(guesses[0]!.score).toBeGreaterThanOrEqual(guesses[1]!.score)
    expect(guesses[1]!.score).toBeGreaterThanOrEqual(guesses[2]!.score)
  })
})

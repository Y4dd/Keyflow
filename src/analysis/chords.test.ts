import { describe, expect, it } from 'vitest'
import { numeralOf } from '../grooves/chart.ts'
import {
  beatChroma,
  chromaFrames,
  CHORDS,
  downmix,
  QUALITIES,
  suggestChords,
  type BarSuggestion,
} from './chords.ts'

const RATE = 22050
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)

/**
 * A synthetic song: each step a chord (root MIDI, quality) for some beats, voiced from the root
 * up with four overtones a note, a bass on the root two octaves down, and a click on every beat.
 */
function song(steps: [number, string, number][], bpm: number, offset: number): Float32Array {
  const beat = 60 / bpm
  const beats = steps.reduce((a, s) => a + s[2], 0)
  const out = new Float32Array(Math.ceil((offset + beats * beat + 0.5) * RATE))
  let at = offset
  for (const [root, quality, n] of steps) {
    const [from, to] = [Math.round(at * RATE), Math.round((at + n * beat) * RATE)]
    const notes = QUALITIES[quality]!.map((s) => root + s)
    for (let i = from; i < to; i++) {
      const t = i / RATE
      let v = 0
      for (const m of notes)
        for (let h = 1; h <= 4; h++) v += Math.sin(2 * Math.PI * hz(m) * h * t) / (h * notes.length)
      v += 0.8 * Math.sin(2 * Math.PI * hz(root - 24) * t)
      out[i] = 0.2 * v
    }
    at += n * beat
  }
  for (let b = 0; b < beats; b++) {
    const s = Math.round((offset + b * beat) * RATE)
    for (let i = 0; i < 0.02 * RATE; i++)
      out[s + i]! += 0.5 * Math.exp(-i / (0.004 * RATE)) * Math.sin((2 * Math.PI * 1000 * i) / RATE)
  }
  return out
}

function suggest(
  steps: [number, string, number][],
  key: { tonic: number; mode: 'major' | 'minor' } | null,
  { bpm = 100, offset = 0.333 } = {},
): BarSuggestion[] {
  const { samples, rate } = downmix([song(steps, bpm, offset)], RATE)
  const duration = samples.length / rate
  return suggestChords(chromaFrames(samples, rate), rate, { bpm, offset }, duration, key)
}
/** Each bar's chords as "root quality@beat". */
const read = (bars: BarSuggestion[]) =>
  bars.map((b) => b.segments.map((s) => `${s.chords[0]!.root} ${s.chords[0]!.quality}@${s.beat}`))

const C = { tonic: 0, mode: 'major' as const }

describe('chord suggestions', () => {
  it('names each bar of a progression, seventh or triad, off the frame boundaries', () => {
    const bars = suggest(
      [
        [60, 'maj7', 4],
        [57, 'm7', 4],
        [62, 'm7', 4],
        [55, '7', 4],
        [60, 'M', 4],
      ],
      C,
    )
    expect(read(bars)).toEqual([['0 maj7@0'], ['9 m7@0'], ['2 m7@0'], ['7 7@0'], ['0 M@0']])
    for (const b of bars) {
      const [top, ...alts] = b.segments[0]!.chords
      expect(alts).toHaveLength(2)
      expect(top!.confidence).toBeGreaterThan(alts[0]!.confidence)
      expect(top!.confidence).toBeLessThanOrEqual(1)
    }
  })

  it('splits a two-chord bar at the beat it changes', () => {
    const bars = suggest(
      [
        [60, 'M', 4],
        [65, 'M', 2],
        [67, 'M', 2],
        [60, 'M', 4],
      ],
      C,
    )
    expect(read(bars)).toEqual([['0 M@0'], ['5 M@0', '7 M@2'], ['0 M@0']])
  })

  it('names a chord played outside the key, and works with no key', () => {
    const steps: [number, string, number][] = [
      [60, 'M', 4],
      [64, 'M', 4],
      [57, 'm', 4],
    ]
    expect(read(suggest(steps, C))).toEqual([['0 M@0'], ['4 M@0'], ['9 m@0']])
    expect(read(suggest(steps, null))).toEqual([['0 M@0'], ['4 M@0'], ['9 m@0']])
  })

  it('tells C6 from Am7 by the bass, and finds sus chords', () => {
    const bars = suggest(
      [
        [60, '6', 4],
        [57, 'm7', 4],
        [62, 'sus4', 4],
      ],
      C,
      { bpm: 120, offset: 0.05 },
    )
    expect(read(bars)).toEqual([['0 6@0'], ['9 m7@0'], ['2 sus4@0']])
  })

  it('groups bars that repeat', () => {
    const loop: [number, string, number][] = [
      [60, 'M', 4],
      [57, 'm', 4],
      [65, 'M', 4],
      [67, '7', 4],
    ]
    const bars = suggest([...loop, ...loop], C)
    expect(bars.map((b) => b.repeatOf)).toEqual([0, 1, 2, 3, 0, 1, 2, 3])
  })

  it('pools every full bar from the grid, and silence gives no bars or flat ones', () => {
    const frames = chromaFrames(new Float32Array(2 * 11025), 11025) // 2 s of silence
    expect(beatChroma(frames, 11025, { bpm: 120, offset: 0.1 }, 1)).toEqual([])
    const silent = suggestChords(frames, 11025, { bpm: 120, offset: 0 }, 2, null)
    expect(silent).toHaveLength(1)
    expect(chromaFrames(new Float32Array(10), 11025)).toHaveLength(0)
  })

  it('suggests only chords the chart can write as a numeral, in any key', () => {
    for (const mode of ['major', 'minor'] as const)
      for (let tonic = 0; tonic < 12; tonic++)
        for (const { root, quality } of CHORDS)
          expect(numeralOf(root, quality, { tonic, mode }), `${root} ${quality}`).not.toBeNull()
  })

  it('downmixes channels to about 11 kHz', () => {
    const { samples, rate } = downmix(
      [Float32Array.of(1, 1, 1, 1), Float32Array.of(0, 0, 0, 0)],
      44100,
    )
    expect(rate).toBe(11025)
    expect([...samples]).toEqual([0.5])
  })
})

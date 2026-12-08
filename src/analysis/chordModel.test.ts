import { describe, expect, it } from 'vitest'
import { guessOf, modelBars, type FrameTops } from './chordModel.ts'
import { QUALITIES, type BarSuggestion } from './chords.ts'
import { LABELS, MODEL_HOP, MODEL_RATE } from './cqt.ts'

const FRAME = MODEL_HOP / MODEL_RATE
/** Frames covering `seconds`, each offering `labels` best first, 0.5 down to 0.1. */
function tops(seconds: number, labelsAt: (t: number) => number[]): FrameTops {
  const k = 4
  const frames = Math.ceil(seconds / FRAME)
  const labels = new Int32Array(frames * k).fill(169) // no chord where none is given
  const probs = new Float32Array(frames * k)
  for (let f = 0; f < frames; f++)
    labelsAt(f * FRAME).forEach((l, i) => {
      labels[f * k + i] = l
      probs[f * k + i] = 0.5 - 0.1 * i
    })
  return { labels, probs, k }
}
/** Labels: root × 14 + the model's quality index (0 m, 1 major, 8 maj7, 9 7, 13 sus4). */
const L = (root: number, q: number) => root * 14 + q
const bar = (start: number, repeatOf = 0): BarSuggestion => ({
  start,
  segments: [{ beat: 0, chords: [{ root: 0, quality: 'M', confidence: 0.2 }] }],
  repeatOf,
})

describe('the chord model as bars (P9-T4)', () => {
  it('reads every label as a QUALITIES chord, or null for unknown and no chord', () => {
    for (let l = 0; l < LABELS; l++) {
      const g = guessOf(l, 0.5)
      if (l >= 168) expect(g).toBeNull()
      else {
        expect(g!.root).toBe(Math.floor(l / 14))
        expect(Object.keys(QUALITIES)).toContain(g!.quality)
      }
    }
    expect(guessOf(L(4, 1), 0.9)).toEqual({ root: 4, quality: 'M', confidence: 0.9 })
    expect(guessOf(L(9, 7), 0.9)!.quality).toBe('m') // mMaj7 as its triad
  })

  it('offers three chords a part, one per root and third', () => {
    // Emaj7, then E (same root and third), Esus4, C#m7
    const t = tops(2, () => [L(4, 8), L(4, 1), L(4, 13), L(1, 6)])
    const [b] = modelBars(t, [bar(0)], 120)
    expect(b!.segments).toEqual([
      {
        beat: 0,
        chords: [
          { root: 4, quality: 'maj7', confidence: 0.5 },
          { root: 4, quality: 'sus4', confidence: 0.30000001192092896 },
          { root: 1, quality: 'm7', confidence: 0.20000000298023224 },
        ],
      },
    ])
  })

  it('splits a bar where the best chord changes, keeping starts and repeats', () => {
    // 120 BPM: a bar of 2 s from 1 s, A7 for its first half, D after
    const t = tops(4, (s) => [s < 2 ? L(9, 9) : L(2, 1)])
    const [b] = modelBars(t, [bar(1, 7)], 120)
    expect(b!.start).toBe(1)
    expect(b!.repeatOf).toBe(7)
    expect(b!.segments.map((s) => [s.beat, s.chords[0]!.root, s.chords[0]!.quality])).toEqual([
      [0, 9, '7'],
      [2, 2, 'M'],
    ])
  })

  it('fills a short list from the in-house chords, and starts every bar on beat 1', () => {
    // only E then no chord; and nothing at all on beat 1
    const t = tops(2, (s) => (s < 0.5 ? [] : [L(4, 1)]))
    const inHouse: BarSuggestion = {
      start: 0,
      segments: [
        {
          beat: 0,
          chords: [
            { root: 4, quality: '7', confidence: 0.4 }, // E's root and third: already offered
            { root: 1, quality: 'm', confidence: 0.3 },
            { root: 9, quality: 'M', confidence: 0.2 },
          ],
        },
      ],
      repeatOf: 0,
    }
    const [b] = modelBars(t, [inHouse], 120)
    expect(b!.segments).toHaveLength(1)
    expect(b!.segments[0]!.beat).toBe(0)
    expect(b!.segments[0]!.chords.map((c) => [c.root, c.quality])).toEqual([
      [4, 'M'],
      [1, 'm'],
      [9, 'M'],
    ])
  })

  it('keeps the in-house bar where the model hears no chord', () => {
    const t = tops(2, () => [169, 168])
    expect(modelBars(t, [bar(0)], 120)).toEqual([bar(0)])
  })
})

import { expect, test } from '@playwright/test'
import { chordAccuracy, type Candidate } from './chordAccuracy.ts'

// The accuracy scorer (P9-T1, P9-T3's too) against suggestions whose answer is known; no page.

const CHORDS: Record<string, Candidate> = {
  C: { root: 0, quality: 'M' },
  G: { root: 7, quality: 'M' },
  Am: { root: 9, quality: 'm' },
  F: { root: 5, quality: 'M' },
}

test('finds a rotated, shifted chart and reads each bar inside its first slot', () => {
  const chart = ['C G', 'Am', 'F'].map((b) => b.split(' '))
  // the song starts on the chart's second bar, a beat after the grid's first bar line (120 BPM)
  const suggestAt = (t: number): Candidate[] => {
    const p = t / 0.5 - 1
    if (p < 0) return []
    const bar = chart[(Math.floor(p / 4) + 1) % 3]!
    const chord = bar[Math.floor((p % 4) / (4 / bar.length))]!
    return [CHORDS[chord]!, CHORDS.F!, CHORDS.C!]
  }
  const a = chordAccuracy(
    '| C G | Am | F |',
    { bpm: 120, start: 0, duration: 13, align: true },
    suggestAt,
  )
  expect(a).toEqual({ bars: 6, top1: 1, top3: 1, shift: '1+1' })
})

test('skips % and numerals, and matches on root and third', () => {
  const suggestAt = (): Candidate[] => [{ root: 0, quality: 'sus2' }, CHORDS.Am!, CHORDS.C!]
  const a = chordAccuracy(
    '| Csus4 | % | I | Cmaj7/E |',
    { bpm: 120, start: 0, duration: 8, align: false },
    suggestAt,
  )
  // Csus4 hits as sus2 (no third); Cmaj7/E is C major's third, found only in the top 3
  expect(a).toEqual({ bars: 2, top1: 0.5, top3: 1, shift: '0+0' })
})

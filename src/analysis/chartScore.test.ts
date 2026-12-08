import { describe, expect, it } from 'vitest'
import { bestShift, scoreChart, type Timed } from './chartScore.ts'

// 120 BPM from 1 s: a beat every 0.5 s, a bar every 2 s
const grid = { bpm: 120, offset: 1 }
/** One label a beat from the grid's downbeat. */
const beats = (...chords: (string | null)[]): Timed[] =>
  chords.map((chord, k) => ({ t: 1 + k * 0.5, chord }))

describe('scoring heard chords against a chart (P9-T3)', () => {
  it('counts root, third and the exact chord, spelling aside', () => {
    // Am7 a bar, then G two beats and C two
    const heard = beats('G#m7', 'Am', 'A7', 'Am7', 'G', 'Gsus4', 'C', 'C')
    const s = scoreChart(heard, '| Am7 | G C |', grid, 1 + 8 * 0.5)
    expect(s.beats).toBe(8)
    expect(s.root).toBeCloseTo(7 / 8)
    expect(s.third).toBeCloseTo(5 / 8) // A7 and Gsus4 miss the third
    expect(s.exact).toBeCloseTo(4 / 8)
    expect(scoreChart(beats('Dbmaj7'), '| C#maj7 |', grid, 1.5).exact).toBe(1)
    // three chords split a bar in thirds: beat 2's middle is already the second
    expect(scoreChart(beats('C', 'F', 'F', 'G'), '| C F G |', grid, 3).root).toBe(1)
  })

  it('loops the chart, holds "%", and counts nothing before the downbeat or a no-chord as right', () => {
    const heard: Timed[] = [{ t: 0, chord: 'F' }, ...beats('F', 'F', 'F', 'F', 'G', null, 'F', 'F')]
    const s = scoreChart(heard, 'F | % |', grid, 1 + 12 * 0.5)
    expect(s.beats).toBe(12)
    expect(s.root).toBeCloseTo(10 / 12) // the G and the no-chord miss; the last F holds to the end
  })

  it('finds the chart a bar late', () => {
    const heard = beats(...['C', 'F', 'G', 'C'].flatMap((c) => [c, c, c, c]))
    const late = bestShift(heard, '| F | G | C | C |', grid, 1 + 16 * 0.5)
    expect(scoreChart(heard, '| F | G | C | C |', grid, 1 + 16 * 0.5).root).toBeCloseTo(4 / 16)
    expect(late).toMatchObject({ shift: 4, root: 1 })
  })
})

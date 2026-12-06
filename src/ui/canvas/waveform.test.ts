import { describe, expect, it } from 'vitest'
import { markHeight, timeAt, xAt } from './waveform.ts'

describe('waveform geometry', () => {
  it('maps time to x and back across the width, clamped to the song', () => {
    expect(xAt(30, 120, 800)).toBe(200)
    expect(timeAt(200, 120, 800)).toBe(30)
    expect(xAt(-1, 120, 800)).toBe(0)
    expect(xAt(500, 120, 800)).toBe(800)
    expect(timeAt(900, 120, 800)).toBe(120)
    expect(timeAt(-5, 120, 800)).toBe(0)
  })

  it('draws every 4th bar full height, the other bars and the beats as edge ticks', () => {
    const marks = (every: number) =>
      Array.from({ length: 17 }, (_, n) => markHeight(n, every, 110)).join(' ')
    expect(marks(1)).toBe('110 8 8 8 16 8 8 8 16 8 8 8 16 8 8 8 110')
    // thinned to bars, then every 2nd bar: the 4-bar lines stay full height
    expect(marks(4)).toBe('110 0 0 0 16 0 0 0 16 0 0 0 16 0 0 0 110')
    // past bars, a full line every 4th mark: a 10-minute song's lines stay apart
    expect(marks(8)).toBe('110 0 0 0 0 0 0 0 16 0 0 0 0 0 0 0 16')
    expect(markHeight(32, 8, 110)).toBe(110)
    expect(markHeight(16, 16, 110)).toBe(16)
    expect(markHeight(64, 16, 110)).toBe(110)
    expect(markHeight(-4, 1, 110)).toBe(16) // a bar before the grid's first beat 1
  })

  it('is 0 with no song or no width', () => {
    expect(xAt(10, 0, 800)).toBe(0)
    expect(timeAt(10, 120, 0)).toBe(0)
  })
})

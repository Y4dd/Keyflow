import { describe, expect, it } from 'vitest'
import { timeAt, xAt } from './waveform.ts'

describe('waveform geometry', () => {
  it('maps time to x and back across the width, clamped to the song', () => {
    expect(xAt(30, 120, 800)).toBe(200)
    expect(timeAt(200, 120, 800)).toBe(30)
    expect(xAt(-1, 120, 800)).toBe(0)
    expect(xAt(500, 120, 800)).toBe(800)
    expect(timeAt(900, 120, 800)).toBe(120)
    expect(timeAt(-5, 120, 800)).toBe(0)
  })

  it('is 0 with no song or no width', () => {
    expect(xAt(10, 0, 800)).toBe(0)
    expect(timeAt(10, 120, 0)).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import { peaks } from './waveform.ts'

describe('peaks', () => {
  it('gives each slice its lowest and highest sample over every channel', () => {
    const left = new Float32Array([0.1, -0.5, 0.2, 0.9, 0, 0])
    const right = new Float32Array([0.3, 0, -0.8, 0.1, 0, 0.25])
    const f = Math.fround // the samples are 32-bit floats
    expect([...peaks([left, right], 3)]).toEqual([-0.5, f(0.3), f(-0.8), f(0.9), 0, 0.25])
  })

  it('handles more slices than samples, silence and no audio', () => {
    expect([...peaks([new Float32Array([0.5, -0.5])], 4)]).toEqual([
      0, 0.5, 0, 0.5, -0.5, 0, -0.5, 0,
    ])
    expect([...peaks([new Float32Array(10)], 2)]).toEqual([0, 0, 0, 0])
    expect([...peaks([], 2)]).toEqual([0, 0, 0, 0])
  })
})

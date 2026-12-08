import { describe, expect, it } from 'vitest'
import { mix, type Rgb } from './keys.ts'
import { THEME } from './palette.ts'
import {
  BAND_ALPHA,
  GRID_ALPHA,
  LENS_RULE,
  markHeight,
  PLAYHEAD_WIDTH,
  timeAt,
  xAt,
} from './waveform.ts'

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

// P5-T12: the grid keeps its own contrast in a loop and over played and unplayed bars, and the
// playhead stays the strongest mark. WCAG contrast of what each mark actually sits against.
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const luminance = ([r, g, b]: Rgb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}

describe('waveform marks', () => {
  const band = mix(THEME.well, THEME.bone, BAND_ALPHA)
  const light = (under: Rgb) => mix(under, THEME['bone-muted'], GRID_ALPHA)
  // a mark off the bars is light, on the well or the loop band; on a bar it is cut in well
  const grid: [string, Rgb, Rgb][] = [
    ['off the bars', light(THEME.well), THEME.well],
    ['in a loop', light(band), band],
    ['on a played bar', THEME.well, THEME.bone],
    ['on a bar in a loop', THEME.well, THEME['bone-muted']],
    ['on an unplayed bar', THEME.well, THEME.line],
  ]

  it('gives the grid 3:1 or more on everything it crosses', () => {
    for (const [where, mark, under] of grid)
      expect(contrast(mark, under), where).toBeGreaterThanOrEqual(3)
  })

  it('keeps the playhead the strongest mark: wider, and no less contrast than any grid mark', () => {
    expect(PLAYHEAD_WIDTH).toBeGreaterThan(1)
    // bone against its own well keyline, whatever lies beyond it
    const head = contrast(THEME.bone, THEME.well)
    for (const [where, mark, under] of grid)
      expect(head, where).toBeGreaterThanOrEqual(contrast(mark, under))
    // the chart editor's lens (P9-T2): bone-muted rules along the edges, no wider than the playhead
    expect(head).toBeGreaterThan(contrast(THEME['bone-muted'], THEME.well))
    expect(LENS_RULE).toBeLessThanOrEqual(PLAYHEAD_WIDTH)
  })
})

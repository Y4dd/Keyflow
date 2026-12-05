import { beforeEach, describe, expect, it, vi } from 'vitest'

// the song store pulls in the groove and the audio engine; the grid only follows its buffer
const song = vi.hoisted(() => ({ rate: 1 }))
vi.mock('./song.ts', () => ({ useSongStore: { subscribe: () => () => {}, getState: () => song } }))
const { songTempo, useSongTempoStore } = await import('./songTempo.ts')

const guess = { bpm: 120, offset: 0.3 }
beforeEach(() => {
  song.rate = 1
  useSongTempoStore.setState({ guess, grid: guess, taps: [] })
})
const grid = () => useSongTempoStore.getState().grid!

describe('songTempo', () => {
  it('takes the taps’ tempo from the fourth tap, keeping the downbeat', () => {
    for (const t of [0, 600, 1200]) songTempo.tap(t)
    expect(grid().bpm).toBe(120)
    songTempo.tap(1800)
    expect(grid()).toEqual({ bpm: 100, offset: 0.3 })
  })

  it('reads taps at the song’s own tempo while it plays slowed', () => {
    song.rate = 0.75
    for (const t of [0, 800, 1600, 2400]) songTempo.tap(t) // 75 as heard
    expect(grid().bpm).toBe(100)
  })

  it('leaves the downbeat unwrapped on a tempo change, so changing back restores the grid', () => {
    songTempo.shiftDownbeat(-1) // 0.3 − 0.5 wraps to 1.8, the bar's last beat
    songTempo.setBpm(140) // a bar of 1.71 s: 1.8 stays
    songTempo.setBpm(120)
    expect(grid().offset).toBeCloseTo(1.8, 9)
  })

  it('starts a new count after a two-second gap', () => {
    for (const t of [0, 600, 1200, 1800]) songTempo.tap(t)
    songTempo.tap(5000)
    expect(useSongTempoStore.getState().taps).toEqual([5000])
  })

  it('moves beat 1 a beat at a time, kept within the first bar', () => {
    songTempo.shiftDownbeat(1)
    expect(grid().offset).toBeCloseTo(0.8, 9)
    songTempo.shiftDownbeat(-2)
    expect(grid().offset).toBeCloseTo(1.8, 9) // 0.3 − 0.5 wraps to the bar's last beat
  })

  it('nudges the grid and goes back to the estimate', () => {
    songTempo.nudge(-0.01)
    expect(grid().offset).toBeCloseTo(0.29, 9)
    songTempo.reset()
    expect(grid()).toEqual(guess)
  })

  it('keeps a typed tempo in range', () => {
    songTempo.setBpm(900)
    expect(grid().bpm).toBe(300)
    songTempo.setBpm(Number.NaN)
    expect(grid().bpm).toBe(300)
  })
})

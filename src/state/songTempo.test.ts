import { beforeEach, describe, expect, it, vi } from 'vitest'

// the song store pulls in the groove and the audio engine; the grid only follows its buffer
const song = vi.hoisted(() => ({ rate: 1 }))
vi.mock('./song.ts', () => ({ useSongStore: { subscribe: () => () => {}, getState: () => song } }))
const { songTempo, useSongTempoStore } = await import('./songTempo.ts')

const guess = { bpm: 120, offset: 0.3 }
// a silent second read: it clears what an earlier test's chords placed
const silence = {
  numberOfChannels: 1,
  sampleRate: 22050,
  getChannelData: () => new Float32Array(22050),
}
beforeEach(() => {
  song.rate = 1
  songTempo.analyse(silence as unknown as AudioBuffer)
  useSongTempoStore.setState({ guess, heard: guess, grid: guess, taps: [] })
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

  it('moves bar 1 by the harmony’s beats, the grid with it only while it is the estimate (P9-T5)', () => {
    songTempo.placeBarOne(() => 2) // 0.3 + 2 beats of 0.5 s
    expect(grid()).toEqual({ bpm: 120, offset: 1.3 })
    expect(useSongTempoStore.getState().guess).toBe(grid())
    songTempo.nudge(0.01) // the user's correction stays
    const corrected = grid()
    songTempo.placeBarOne(() => 1)
    expect(grid()).toBe(corrected)
    expect(useSongTempoStore.getState().guess!.offset).toBeCloseTo(0.8, 9)
  })

  it('places bar 1 again on Half and Double from the heard downbeat, never on an off-beat (P9-T5)', () => {
    const phase = (g: { bpm: number }) => (g.bpm === 120 ? 1 : 0)
    songTempo.placeBarOne(phase)
    expect(grid().offset).toBeCloseTo(0.8, 9) // beat 2 at 120: an off-beat at 60
    songTempo.scale(1 / 2)
    expect(grid()).toEqual({ bpm: 60, offset: 0.3 })
    songTempo.scale(2)
    expect(grid().offset).toBeCloseTo(0.8, 9)
    songTempo.nudge(0.01) // the user's grid: Half keeps its downbeat
    songTempo.scale(1 / 2)
    expect(grid()).toEqual({ bpm: 60, offset: 0.81 })
  })

  it('places bar 1 on a grid halved before the chords were read (P9-T5)', () => {
    songTempo.scale(1 / 2)
    expect(grid()).toEqual({ bpm: 60, offset: 0.3 })
    songTempo.placeBarOne((g) => (g.bpm === 60 ? 1 : 0))
    expect(grid()).toEqual({ bpm: 60, offset: 1.3 })
    expect(useSongTempoStore.getState().guess).toEqual(guess)
  })

  it('keeps a bar line a hair before 0:00 as bar 1, so a song on its downbeat keeps its first bar (P9-T7)', () => {
    // as heard on a song that starts on its downbeat: beat 2, three beats before the second bar line
    const heard = { bpm: 119.987, offset: 0.496 }
    useSongTempoStore.setState({ guess: heard, heard, grid: heard })
    songTempo.placeBarOne(() => 3)
    expect(grid().offset).toBeCloseTo(0.496 + 1.5 * (120 / 119.987) - 2 * (120 / 119.987), 9) // −4 ms
    // a pickup keeps its own bar, and a bar line 60 ms before 0:00 is before the song
    for (const [offset, kept] of [
      [0.246, 0.246],
      [0.996, 0.996],
      [-0.06, 1.94],
    ]) {
      const g = { bpm: 120, offset: offset! }
      useSongTempoStore.setState({ guess: g, heard: g, grid: g })
      songTempo.placeBarOne(() => 0)
      expect(grid().offset).toBeCloseTo(kept!, 9)
    }
    // a nudge just past 0:00 stays there rather than wrapping a bar on
    useSongTempoStore.setState({ grid: { bpm: 120, offset: 0 } })
    songTempo.nudge(-0.01)
    expect(grid().offset).toBeCloseTo(-0.01, 9)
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

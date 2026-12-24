import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// the song store pulls in the groove and the audio engine; the grid only follows its buffer
const song = vi.hoisted(() => ({ rate: 1, playing: false, time: 0 }))
vi.mock('./song.ts', () => ({
  useSongStore: { subscribe: () => () => {}, getState: () => song },
  song: { time: () => song.time },
}))
const { songTempo, useSongTempoStore } = await import('./songTempo.ts')

const guess = { bpm: 120, offset: 0.3 }
// the song read: clicks at 100 BPM from 0.4 s, softer ones between them, whatever the guess says
const RATE = 22050
const clicks = new Float32Array(30 * RATE)
for (let n = 0; 0.4 + n * 0.3 < 30; n++)
  for (let i = 0; i < 0.02 * RATE; i++)
    clicks[Math.round((0.4 + n * 0.3) * RATE) + i] =
      (n % 2 ? 0.4 : 0.9) *
      Math.exp(-i / (0.004 * RATE)) *
      Math.sin((2 * Math.PI * 1000 * i) / RATE)
const buffer = { numberOfChannels: 1, sampleRate: RATE, getChannelData: () => clicks }
beforeEach(() => {
  Object.assign(song, { rate: 1, playing: false, time: 0 })
  songTempo.analyse(buffer as unknown as AudioBuffer)
  useSongTempoStore.setState({ guess, heard: guess, grid: guess, taps: [] })
})
afterEach(() => vi.restoreAllMocks())
/** Taps a beat apart (ms), the song playing on from `from` s; `late` ms pass before each is dealt with. */
const tapAlong = (from: number, taps: number, gap: number, start = 0, late = 0) => {
  song.playing = true
  for (let i = 0; i < taps; i++) {
    const now = start + i * gap
    vi.spyOn(performance, 'now').mockReturnValue(now + late)
    song.time = from + ((i * gap + late) / 1000) * song.rate
    songTempo.tap(now)
  }
}
const grid = () => useSongTempoStore.getState().grid!
/** The grid is on the clicks: a beat within a hop and a half of 0.4 s (or of `first`). */
const onClicks = (bpm = 100, first = 0.4) => {
  expect(Math.abs(grid().bpm - bpm)).toBeLessThan(0.1)
  const beats = ((first - grid().offset) * grid().bpm) / 60
  expect(Math.abs(beats - Math.round(beats)) * (60 / bpm)).toBeLessThan(0.0125)
}

describe('songTempo', () => {
  it('takes the taps’ tempo from the fourth tap, and finds the beat again there (P14-T9)', () => {
    for (const t of [0, 610, 1220]) songTempo.tap(t)
    expect(grid().bpm).toBe(120)
    songTempo.tap(1830) // 98.4: a hand near 100
    onClicks()
    expect(songTempo.own()).toBe(false) // theirs, so it's remembered
  })

  it('finds the beat again at a typed tempo, kept as typed', () => {
    songTempo.setBpm(99.9)
    expect(grid().bpm).toBe(99.9)
    songTempo.setBpm(100)
    expect(grid().bpm).toBe(100)
    onClicks()
  })

  it('reads taps at the song’s own tempo while it plays slowed', () => {
    song.rate = 0.75
    for (const t of [0, 800, 1600, 2400]) songTempo.tap(t) // 75 as heard
    onClicks()
  })

  it('takes the beat from the taps while the song plays, off-beats too', () => {
    song.rate = 0.75
    tapAlong(4.93, 4, 800) // on the soft clicks, heard 30 ms late
    onClicks(100, 0.7)
  })

  it('keeps the beat the taps heard when the tempo is then typed, halved or doubled', () => {
    tapAlong(4.93, 4, 600)
    song.playing = false
    for (const again of [
      () => songTempo.setBpm(100),
      () => songTempo.scale(2),
      () => songTempo.scale(1 / 2),
      () => [0, 600, 1200, 1800].forEach((t) => songTempo.tap(9000 + t)), // with the song stopped
    ]) {
      again()
      onClicks(grid().bpm > 150 ? 200 : 100, 0.7)
    }
    songTempo.reset() // the taps are let go with their grid
    songTempo.setBpm(100)
    onClicks(100, 0.4)
  })

  it('takes the beat from the taps since the song jumped: a loop going round, a seek', () => {
    // a loop half a beat over whole beats goes round before one of the taps, so that gap is longer
    for (const jump of [5, 6, 7]) {
      songTempo.reset()
      tapAlong(4.9, jump, 600)
      tapAlong(1.9, 8 - jump, 600, jump * 600 + 300)
      onClicks(100, 0.7)
    }
  })

  it('counts a tap from when it came, not from when the page got to it', () => {
    tapAlong(4.9, 8, 600, 0, 300)
    onClicks(100, 0.7)
  })

  it('keeps the downbeat of a grid lined up by hand on a small change, and finds it again on a large one', () => {
    songTempo.shiftDownbeat(-1) // 0.3 − 0.5 wraps to 1.8, the bar's last beat
    songTempo.setBpm(123)
    songTempo.setBpm(120)
    expect(grid()).toEqual({ bpm: 120, offset: expect.closeTo(1.8, 9) })
    songTempo.setBpm(100)
    onClicks()
    // a grid back from the song's memory counts as lined up
    useSongTempoStore.setState({ grid: { bpm: 101, offset: 0.9 } })
    songTempo.setBpm(100)
    expect(grid()).toEqual({ bpm: 100, offset: 0.9 })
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

  it('finds the beat again on Half and Double, never on an off-beat (P9-T5, P14-T9)', () => {
    // heard at double, its bar 1 on a soft click: an off-beat at 100
    const heard = { bpm: 200, offset: 0.7 }
    useSongTempoStore.setState({ guess: heard, heard, grid: heard })
    songTempo.scale(1 / 2)
    onClicks()
    songTempo.scale(2)
    onClicks(200)
    songTempo.scale(1 / 2)
    songTempo.nudge(0.01) // lined up by hand: Double keeps its downbeat
    const { offset } = grid()
    songTempo.scale(2)
    expect(grid()).toEqual({ bpm: 200, offset })
  })

  it('places bar 1 on a beat found before the chords were read, and on each one after', () => {
    songTempo.setBpm(100)
    const beat = grid().offset
    songTempo.placeBarOne((g) => (g.bpm === 100 ? 1 : 0))
    expect(grid().offset).toBeCloseTo(beat + 0.6, 9)
    expect(useSongTempoStore.getState().guess).toEqual(guess)
    songTempo.setBpm(100.1)
    songTempo.setBpm(100)
    expect(grid().offset).toBeCloseTo(beat + 0.6, 9)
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

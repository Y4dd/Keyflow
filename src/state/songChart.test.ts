import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Key } from '../music/harmony.ts'

// What the Song view's keys show (P14-T8): the chart where it has a chord, else the key alone.
let at = 0 // the song's playhead, s
vi.mock('./song.ts', async () => {
  const { create } = await import('zustand')
  return { song: { time: () => at }, useSongStore: create(() => ({ buffer: null })) }
})
const { songAt, songChart, songHarmony } = await import('./songChart.ts')
const { useSongKeyStore } = await import('./songKey.ts')
const { useSongTempoStore } = await import('./songTempo.ts')

const G_MINOR: Key = { tonic: 7, mode: 'minor' }
const HOME = { rn: '', chordTones: [7, 10, 2] }
/** A bar is 2.4 s, bar 1 from 0.4 s. */
const bar = (n: number) => 0.4 + (n - 1) * 2.4 + 0.1

beforeEach(() => {
  at = 0
  useSongKeyStore.setState({ confirmed: G_MINOR })
  useSongTempoStore.setState({ grid: { bpm: 100, offset: 0.4 } })
  songChart.set('')
})

describe('the Song view’s keys', () => {
  it('show nothing until the key is confirmed, then its scale for the whole song', () => {
    useSongKeyStore.setState({ confirmed: null })
    expect(songHarmony()).toBeNull()
    useSongKeyStore.setState({ confirmed: G_MINOR })
    for (const grid of [{ bpm: 100, offset: 0.4 }, null]) {
      useSongTempoStore.setState({ grid })
      for (const t of [0, 1, 200]) {
        at = t
        expect(songHarmony()).toMatchObject(HOME)
        expect([...songHarmony()!.soloScale].sort((a, b) => a - b)).toEqual([0, 2, 5, 7, 10])
      }
    }
  })

  it('follow the chart from its first chord, and the key before it', () => {
    songChart.set('| | | Cm7 | D7 |')
    at = 0 // before the first bar line
    expect(songHarmony()).toMatchObject(HOME)
    at = bar(2)
    expect(songHarmony()).toMatchObject(HOME)
    at = bar(3)
    expect(songHarmony()).toMatchObject({ rn: 'iv7', chordRoot: 0 })
    at = bar(4)
    expect(songHarmony()).toMatchObject({ rn: 'V7', chordRoot: 2 })
    at = bar(5) // from the top again, its empty bars too
    expect(songHarmony()).toMatchObject(HOME)
  })

  it('show the key while a bar doesn’t read, and no chart for bars left empty', () => {
    songChart.set('| Cm7 | Hm7 |')
    at = bar(1)
    expect(songHarmony()).toMatchObject(HOME)
    songChart.set('| | % | |')
    expect(songChart.read()).toMatchObject({ bars: 0, chart: null })
    expect(songHarmony()).toMatchObject(HOME)
  })

  it('give the same chart while nothing changes, so the canvas doesn’t redraw each frame', () => {
    const { chart } = songAt()!
    at = 30
    expect(songAt()!.chart).toBe(chart)
  })
})

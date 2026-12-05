// The Song view's chord chart (P5-T5): the chords as the user types them, bar by bar from the beat
// grid's first downbeat (P5-T4), read in the key they confirmed (P5-T3) into the grooves' own
// timeline (src/grooves/chart.ts), which P5-T6 plays Jam's highlighting over. The text is kept as
// typed, so symbols wait for a key and numerals follow a key change. Nothing is stored, like the
// key, grid and loop: a new song starts over.
// shortcut: a reload loses the chart; store it with the song's key, grid and loop (one Dexie table
// keyed by the file's name and length, with a migration) when coming back to a song matters.

import { create } from 'zustand'
import { beatAt, type BeatGrid } from '../analysis/tempo.ts'
import { barsOf, chartOf, type Chart } from '../grooves/chart.ts'
import { PPQ } from '../grooves/groove.ts'
import type { Key } from '../music/harmony.ts'
import { useSongStore } from './song.ts'
import { useSongKeyStore } from './songKey.ts'

export interface SongChartState {
  /** The chart as typed: "| Fm7 | Bb7 |". */
  text: string
}

export const useSongChartStore = create<SongChartState>(() => ({ text: '' }))

export interface ReadChart {
  /** Bars typed. */
  bars: number
  /** The timeline, once the key is confirmed and every bar reads; it repeats past its last bar. */
  chart: Chart | null
  /** Each bar's problem, or null; all null until there's a key. */
  problems: (string | null)[]
}

let read: { text: string; key: Key | null; result: ReadChart } | null = null

export const songChart = {
  set: (text: string) => useSongChartStore.setState({ text }),
  /** The chart in the confirmed key, read again only when the text or key changes (the frame reads it). */
  read(): ReadChart {
    const { text } = useSongChartStore.getState()
    const key = useSongKeyStore.getState().confirmed
    if (read?.text !== text || read.key !== key) {
      const bars = barsOf(text)
      read = {
        text,
        key,
        result: key
          ? { bars: bars.length, ...chartOf(bars, key) }
          : { bars: bars.length, chart: null, problems: bars.map(() => null) },
      }
    }
    return read.result
  },
}

/** The chart's tick at a song time: 0 at the grid's first downbeat, negative before it. */
export const chartTick = (grid: BeatGrid, time: number): number => beatAt(grid, time) * PPQ

// a new song starts with no chart, as it does with no key
useSongStore.subscribe((s, prev) => {
  if (s.buffer !== prev.buffer) useSongChartStore.setState({ text: '' })
})

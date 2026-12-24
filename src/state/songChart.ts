// The Song view's chord chart (P5-T5): the chords as the user types them, bar by bar from the beat
// grid's first downbeat (P5-T4), read in the key they confirmed (P5-T3) into the grooves' own
// timeline (src/grooves/chart.ts), which P5-T6 plays Jam's highlighting over. The text is kept as
// typed, so symbols wait for a key and numerals follow a key change. A new song starts over; the
// same file again gets its chart back with its key, grid and loop (songMemory.ts).

import { create } from 'zustand'
import type { Loop } from '../analysis/loop.ts'
import { beatAt, type BeatGrid } from '../analysis/tempo.ts'
import { barsOf, chartOf, type Chart } from '../grooves/chart.ts'
import { harmonyAt, PPQ } from '../grooves/groove.ts'
import type { HarmonyAt, Key } from '../music/harmony.ts'
import { song, useSongStore } from './song.ts'
import { useSongTempoStore } from './songTempo.ts'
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
  /** The key alone (P14-T8): its home chord and pentatonic, shown where the chart has no say. */
  home: Chart | null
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
      const typed = barsOf(text)
      const bars = typed.some((b) => /[^\s%]/.test(b)) ? typed : [] // no chord yet is no chart
      read = {
        text,
        key,
        result: key
          ? {
              bars: bars.length,
              ...chartOf(bars, key, true),
              home: chartOf([''], key, true).chart,
            }
          : { bars: bars.length, chart: null, home: null, problems: bars.map(() => null) },
      }
    }
    return read.result
  },
}

/** The chart editor's strip of bars and its selected bar (s), while it's open (P9-T2): the
 *  waveform's frame reads them to mark them. */
export const chartLens: { current: { strip: Loop; bar: Loop } | null } = { current: null }

/** The chart's tick at a song time: 0 at the grid's first downbeat, negative before it. */
export const chartTick = (grid: BeatGrid, time: number): number => beatAt(grid, time) * PPQ

/**
 * What the Song view's keys show now: the song's chart and its tick there (P5-T6), else the key
 * alone (P14-T8), before the grid's first downbeat or without a grid or a chart that reads; null
 * until the key is confirmed. The same objects while nothing changes, as the canvas compares them.
 */
export function songAt(): { chart: Chart; tick: number } | null {
  const { chart, home } = songChart.read()
  const { grid } = useSongTempoStore.getState()
  const tick = chart && grid ? chartTick(grid, song.time()) : -1
  return chart && tick >= 0 ? { chart, tick } : home && { chart: home, tick: 0 }
}

/** The harmony the Song view's keys show now, over the key's pentatonic, or null (as songAt). */
export function songHarmony(): HarmonyAt | null {
  const at = songAt()
  return at && harmonyAt(at.chart, at.tick)
}

// a new song starts with no chart, as it does with no key
useSongStore.subscribe((s, prev) => {
  if (s.buffer !== prev.buffer) useSongChartStore.setState({ text: '' })
})

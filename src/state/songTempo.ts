// The Song view's tempo and beat grid (P5-T4): the song's tempo and first beat from its audio,
// then the user's corrections: a typed or tapped tempo, the grid nudged earlier or later, and the
// bar's first beat moved a beat at a time. The estimate is a suggestion; `grid` is what the
// waveform draws, the loop snaps to and P5-T5's bars read. A new song starts over; the same file
// again gets its grid back (songMemory.ts).

import { create } from 'zustand'
import { estimateTempo, onsetEnvelope, tapTempo, type BeatGrid } from '../analysis/tempo.ts'
import { BEATS_PER_BAR } from '../grooves/groove.ts'
import { useSongStore } from './song.ts'

/** The tempos the field takes. */
export const BPM_RANGE = [30, 300] as const
/** A gap this long between taps starts a new count. */
const TAP_RESET_MS = 2000
/** Taps counted: the latest eight, so a count can drift onto a new tempo. */
const TAPS = 8

export interface SongTempoState {
  /** The estimate, null until the song is read. */
  guess: BeatGrid | null
  /** The grid in use: the estimate until the user corrects it. Its offset is a downbeat (a nudge brings it into the first bar). */
  grid: BeatGrid | null
  /** Tap tempo's taps, performance ms. */
  taps: number[]
}

export const useSongTempoStore = create<SongTempoState>(() => ({
  guess: null,
  grid: null,
  taps: [],
}))

const set = useSongTempoStore.setState
const get = useSongTempoStore.getState
/** The grid with its downbeat moved into the first bar, so the bar before the song never counts. */
const tidy = ({ bpm, offset }: BeatGrid): BeatGrid => {
  const bar = (BEATS_PER_BAR * 60) / bpm
  return { bpm, offset: offset - Math.floor(offset / bar) * bar }
}
const change = (f: (g: BeatGrid) => BeatGrid) => {
  const { grid } = get()
  if (grid) set({ grid: tidy(f(grid)) })
}

export const songTempo = {
  /**
   * Reads a decoded song's tempo: about a tenth of a second for a four-minute song, so not in a worker.
   * shortcut: blocks the main thread (about 1 s for a 30-minute file); move it to a worker if long files are loaded.
   */
  analyse(buffer: AudioBuffer) {
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i),
    )
    const guess = tidy(estimateTempo(onsetEnvelope(channels, buffer.sampleRate), buffer.sampleRate))
    set({ guess, grid: guess, taps: [] })
  },
  /**
   * A tempo typed in; the downbeat stays where it is, unwrapped, so changing the tempo and back
   * leaves the grid where it was.
   */
  setBpm(bpm: number) {
    const { grid } = get()
    if (grid && Number.isFinite(bpm))
      set({ grid: { ...grid, bpm: Math.min(BPM_RANGE[1], Math.max(BPM_RANGE[0], bpm)) } })
  },
  /** One tap in time with the song; from the fourth, the taps set the tempo. */
  tap(now = performance.now()) {
    const { taps } = get()
    const last = taps.at(-1)
    const next =
      last !== undefined && now - last < TAP_RESET_MS ? [...taps, now].slice(-TAPS) : [now]
    set({ taps: next })
    const bpm = tapTempo(next)
    // taps keep time with the song as heard: slowed to 75%, a 100 BPM song taps at 75
    if (bpm !== null) songTempo.setBpm(bpm / useSongStore.getState().rate)
  },
  /** The whole grid moved, s: negative is earlier. */
  nudge(seconds: number) {
    change((g) => ({ ...g, offset: g.offset + seconds }))
  },
  /** The bar's first beat moved by whole beats: negative is earlier. */
  shiftDownbeat(beats: number) {
    change((g) => ({ ...g, offset: g.offset + (beats * 60) / g.bpm }))
  },
  /** Back to the estimate. */
  reset() {
    set({ grid: get().guess, taps: [] })
  },
}

// The grid follows the song, like its key: a new one is read at once, none clears it.
useSongStore.subscribe((s, prev) => {
  if (s.buffer === prev.buffer) return
  if (s.buffer) songTempo.analyse(s.buffer)
  else set({ guess: null, grid: null, taps: [] })
})

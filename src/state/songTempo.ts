// The Song view's tempo and beat grid (P5-T4): the song's tempo and first beat from its audio,
// then the user's corrections: a typed or tapped tempo, the grid nudged earlier or later, and the
// bar's first beat moved a beat at a time. The estimate is a suggestion; `grid` is what the
// waveform draws, the loop snaps to and P5-T5's bars read. A new song starts over; the same file
// again gets its grid back (songMemory.ts).

import { create } from 'zustand'
import {
  BPM_RANGE,
  estimateTempo,
  onsetEnvelope,
  tapTempo,
  type BeatGrid,
} from '../analysis/tempo.ts'
import { BEATS_PER_BAR } from '../grooves/groove.ts'
import { useSongStore } from './song.ts'

export { BPM_RANGE }
/** A gap this long between taps starts a new count. */
const TAP_RESET_MS = 2000
/** Taps counted: the latest eight, so a count can drift onto a new tempo. */
const TAPS = 8

export interface SongTempoState {
  /** The estimate, null until the song is read. */
  guess: BeatGrid | null
  /** The estimate as tempo.ts read it, before bar 1 is placed from the harmony (P9-T5). */
  heard: BeatGrid | null
  /** The grid in use: the estimate until the user corrects it. Its offset is a downbeat (a nudge brings it into the first bar, or up to 50 ms before 0:00). */
  grid: BeatGrid | null
  /** Tap tempo's taps, performance ms. */
  taps: number[]
}

export const useSongTempoStore = create<SongTempoState>(() => ({
  guess: null,
  heard: null,
  grid: null,
  taps: [],
}))

const set = useSongTempoStore.setState
const get = useSongTempoStore.getState
/** A bar line this close before 0:00 is the song's first downbeat, heard a hair early (P9-T7). */
const EARLY_S = 0.05
/**
 * The grid with its downbeat moved into the first bar, so the bar before the song never counts;
 * a bar line up to EARLY_S before 0:00 stays bar 1, as a negative offset, so a song that starts on
 * its downbeat keeps its first bar.
 */
const tidy = ({ bpm, offset }: BeatGrid): BeatGrid => {
  const bar = (BEATS_PER_BAR * 60) / bpm
  const first = offset - Math.floor(offset / bar) * bar
  return { bpm, offset: first > bar - EARLY_S ? first - bar : first }
}
/** Where the harmony puts bar 1 on a grid, in its beats; none until the chords are read. */
let phaseOf: ((g: BeatGrid) => number) | null = null
/** The grid bar 1 was last placed on by Half or Double, still the app's own and not the user's. */
let placed: BeatGrid | null = null
/** The heard downbeat at a tempo, bar 1 moved to where the harmony puts it. */
const place = (bpm: number, heard: BeatGrid): BeatGrid => {
  const base = { bpm, offset: heard.offset }
  return tidy({ bpm, offset: base.offset + ((phaseOf?.(base) ?? 0) * 60) / bpm })
}
/** `next`, or `now` itself when they're the same grid, so a grid that doesn't move isn't a change. */
const keep = (next: BeatGrid, now: BeatGrid) =>
  next.bpm === now.bpm && next.offset === now.offset ? now : next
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
    phaseOf = placed = null
    set({ guess, heard: guess, grid: guess, taps: [] })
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
  /**
   * Half or Double. While the grid is still the app's own (the estimate, or placed by an earlier
   * press), bar 1 is placed again at the new tempo from the heard downbeat: kept as it was, a bar
   * placed at double tempo could land on an off-beat once halved.
   */
  scale(factor: number) {
    const { guess, heard, grid } = get()
    if (!grid) return
    const own = heard && (grid === guess || grid === placed)
    songTempo.setBpm(grid.bpm * factor)
    if (own) set({ grid: (placed = place(get().grid!.bpm, heard)) })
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
  /**
   * Bar 1 from the song's harmony (P9-T5), once the chords are read: `phase` gives a grid's bar 1
   * in its beats. The estimate moves, and the grid with it only while it is still the app's own,
   * so a saved grid or the user's correction stays.
   */
  placeBarOne(phase: (g: BeatGrid) => number) {
    const { guess, heard, grid } = get()
    if (!guess || !heard) return
    phaseOf = phase
    const next = keep(place(heard.bpm, heard), guess)
    if (grid === guess) set({ guess: next, grid: next })
    else if (grid && grid === placed)
      set({ guess: next, grid: (placed = keep(place(grid.bpm, heard), grid)) })
    else set({ guess: next })
  },
  /** Whether the grid is still the app's own (the estimate, or placed by Half or Double), not the user's. */
  own() {
    const { guess, grid } = get()
    return grid === guess || grid === placed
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
  else set({ guess: null, heard: null, grid: null, taps: [] })
})

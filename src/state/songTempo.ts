// The Song view's tempo and beat grid (P5-T4): the song's tempo and first beat from its audio,
// then the user's corrections: a typed or tapped tempo, at which the beat is found again (P14-T9),
// the grid nudged earlier or later, and the bar's first beat moved a beat at a time. The estimate is a suggestion; `grid` is what the
// waveform draws, the loop snaps to and P5-T5's bars read. A new song starts over; the same file
// again gets its grid back (songMemory.ts).

import { create } from 'zustand'
import {
  BPM_RANGE,
  estimateTempo,
  findBeat,
  NEAR,
  onsetEnvelope,
  tapPlace,
  tapTempo,
  type BeatGrid,
} from '../analysis/tempo.ts'
import { BEATS_PER_BAR } from '../grooves/groove.ts'
import { song, useSongStore } from './song.ts'

export { BPM_RANGE }
/** A gap this long between taps starts a new count. */
const TAP_RESET_MS = 2000
/** Taps counted: the latest eight, so a count can drift onto a new tempo. */
const TAPS = 8
/** The song this far (s) from where the last tap says it should be jumped between them. */
const JUMP_S = 0.1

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
/** The song's onsets, kept to find the beat again at another tempo. */
let onsets: { env: Float32Array; rate: number } | null = null
/** The grid last found at a tempo the user gave, and its beat before bar 1 was placed. */
let found: { beat: BeatGrid; grid: BeatGrid } | null = null
/** The last tap, ms, and the song time it fell on; null while the song isn't playing. */
let lastTap: { ms: number; at: number } | null = null
/** The taps since the song last jumped (a loop going round, a seek, a new speed): only these agree on where its beat is. */
let run: number[] = []
/** Where in the song (s) the taps heard a beat, and their spacing: tempos tried after keep to it. */
let beatHeard: { at: number; beat: number } | null = null
/** A grid's bar 1 moved from its beat to where the harmony puts it. */
const place = (beat: BeatGrid): BeatGrid =>
  tidy({ bpm: beat.bpm, offset: beat.offset + ((phaseOf?.(beat) ?? 0) * 60) / beat.bpm })
/** The beat found again at a tempo the user gave: the grid before was another tempo's. */
const find = (bpm: number, spread?: number) => {
  if (!onsets) return
  const beat = findBeat(onsets.env, onsets.rate, inRange(bpm), spread, beatHeard)
  found = { beat, grid: place(beat) }
  set({ grid: found.grid })
}
const inRange = (bpm: number) => Math.min(BPM_RANGE[1], Math.max(BPM_RANGE[0], bpm))
/** Whether the user lined the grid up (or its memory did): its downbeat is theirs to keep. */
const byHand = () => {
  const { guess, grid } = get()
  return grid !== guess && grid !== found?.grid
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
    const rate = buffer.sampleRate
    onsets = { env: onsetEnvelope(channels, rate), rate }
    const guess = tidy(estimateTempo(onsets.env, rate))
    phaseOf = found = lastTap = beatHeard = null
    set({ guess, heard: guess, grid: guess, taps: [] })
  },
  /**
   * A tempo typed in, kept as typed, and the beat found again at it. On a grid lined up by hand, a
   * small change keeps the downbeat where it is, unwrapped, so changing back leaves it there.
   */
  setBpm(bpm: number) {
    const { grid } = get()
    if (!grid || !Number.isFinite(bpm)) return
    if (byHand() && Math.abs(bpm / grid.bpm - 1) < NEAR)
      set({ grid: { ...grid, bpm: inRange(bpm) } })
    else find(bpm)
  },
  /** Half or Double: the beat found again, or the downbeat of a grid lined up by hand kept. */
  scale(factor: number) {
    const { grid } = get()
    if (!grid) return
    if (byHand()) set({ grid: { ...grid, bpm: inRange(grid.bpm * factor) } })
    else find(grid.bpm * factor)
  },
  /**
   * One tap in time with the song; from the fourth, the taps set the tempo, and with the song
   * playing they say where its beat is. A hand is a percent or so off, so the song has the last
   * word near both. `now` is when the tap came (its event's time): reading a long song holds the
   * page up, and a tap that waits must not count as late.
   * shortcut: every tap from the fourth reads the whole song on the main thread (65 ms for a
   * four-minute one); move it to a worker with `analyse`.
   */
  tap(now = performance.now()) {
    const { taps } = get()
    const last = taps.at(-1)
    const next =
      last !== undefined && now - last < TAP_RESET_MS ? [...taps, now].slice(-TAPS) : [now]
    set({ taps: next })
    const { rate, playing } = useSongStore.getState()
    const at = song.time() - ((performance.now() - now) / 1000) * rate
    const ran = lastTap && at - lastTap.at - ((now - lastTap.ms) / 1000) * rate
    run = ran !== null && Math.abs(ran) < JUMP_S ? [...run, now].slice(-next.length) : [now]
    lastTap = playing ? { ms: now, at } : null
    const bpm = tapTempo(next)
    if (bpm === null) return
    if (playing)
      beatHeard = { at: at + (tapPlace(run, bpm) / 1000) * rate, beat: (60 / bpm) * rate }
    // taps keep time with the song as heard: slowed to 75%, a 100 BPM song taps at 75
    find(bpm / rate, NEAR)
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
   * in its beats. The estimate moves, and the grid with it while it is still where the app found
   * the beat, so a saved grid or one lined up by hand stays.
   */
  placeBarOne(phase: (g: BeatGrid) => number) {
    const { guess, heard, grid } = get()
    if (!guess || !heard) return
    phaseOf = phase
    const next = keep(place(heard), guess)
    if (grid === guess) set({ guess: next, grid: next })
    else if (found && grid === found.grid)
      set({ guess: next, grid: (found.grid = keep(place(found.beat), grid)) })
    else set({ guess: next })
  },
  /** Whether the grid is still the app's own estimate, not at a tempo or place the user gave. */
  own() {
    return get().grid === get().guess
  },
  /** Back to the estimate. */
  reset() {
    beatHeard = null
    set({ grid: get().guess, taps: [] })
  },
}

// The grid follows the song, like its key: a new one is read at once, none clears it.
useSongStore.subscribe((s, prev) => {
  if (s.buffer === prev.buffer) return
  if (s.buffer) songTempo.analyse(s.buffer)
  else set({ guess: null, heard: null, grid: null, taps: [] })
})

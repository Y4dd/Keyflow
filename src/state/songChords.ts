// The song's chord suggestions (P9-T1): a chroma every hop from the song's audio, in a worker of
// its own (the key's worker answers first and is dropped), then pooled into bars on the grid in use
// and decoded in the confirmed key whenever they're read, so a grid nudge or a key pick needs no
// new FFT. Suggestions only: P9-T2's editor shows them and the user writes the chart.

import { create } from 'zustand'
import { beatChroma, downmix, suggestChords, type BarSuggestion } from '../analysis/chords.ts'
import { barPhase } from '../analysis/downbeat.ts'
import type { ChordsRequest } from './key.worker.ts'
import { withModel } from './songChordModel.ts'
import { useSongStore } from './song.ts'
import { useSongKeyStore } from './songKey.ts'
import { songTempo, useSongTempoStore } from './songTempo.ts'

export interface SongChordsState {
  status: 'idle' | 'working' | 'done' | 'error'
  /** chords.ts's chromaFrames, and the rate they were read at; null until done. */
  frames: Float32Array | null
  rate: number
}

export const useSongChordsStore = create<SongChordsState>(() => ({
  status: 'idle',
  frames: null,
  rate: 0,
}))

const set = useSongChordsStore.setState
let worker: Worker | null = null
let runs = 0

function analyse(buffer: AudioBuffer) {
  const n = ++runs
  set({ status: 'working', frames: null })
  const { samples, rate } = downmix(
    Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)),
    buffer.sampleRate,
  )
  worker?.terminate() // a song still being read is no longer wanted
  worker = new Worker(new URL('./key.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  w.onmessage = (e: MessageEvent<Float32Array>) => {
    if (n === runs) {
      // bar 1 from where the harmony changes (P9-T5), on the estimate's beats
      const { duration } = useSongStore.getState()
      songTempo.placeBarOne((g) => barPhase(beatChroma(e.data, rate, g, duration)))
      set({ status: 'done', frames: e.data, rate })
    }
    w.terminate()
  }
  w.onerror = () => {
    if (n === runs) set({ status: 'error' })
    w.terminate()
  }
  const request: ChordsRequest = { kind: 'chords', samples, rate }
  w.postMessage(request, [samples.buffer])
}

// the last answer, kept while its inputs are the same objects
let last: { inputs: unknown[]; bars: BarSuggestion[] } | null = null

/**
 * Each bar's suggestions on the grid in use, in the confirmed key, or the chord model's once the
 * user has asked for it and it has answered (P9-T4); null until the song is read.
 */
export function chordSuggestions(): BarSuggestion[] | null {
  const { frames, rate } = useSongChordsStore.getState()
  const { grid } = useSongTempoStore.getState()
  const { confirmed } = useSongKeyStore.getState()
  const { duration } = useSongStore.getState()
  if (!frames || !grid) return null
  const inputs = [frames, grid, confirmed, duration]
  if (!last || inputs.some((x, i) => x !== last!.inputs[i]))
    last = { inputs, bars: suggestChords(frames, rate, grid, duration, confirmed) }
  return withModel(last.bars)
}

// The chords follow the song, as the key does.
useSongStore.subscribe((s, prev) => {
  if (s.buffer === prev.buffer) return
  if (s.buffer) analyse(s.buffer)
  else {
    runs++
    worker?.terminate()
    set({ status: 'idle', frames: null })
  }
})

// The chord model behind the song's suggestions (P9-T4): ChordMini, run in its own worker only
// when the user asks (`songChordModel.request()`), on the loaded song. Until it answers, or if it
// can't (offline, a failed fetch), the in-house suggestions (songChords.ts) stand. Its bars keep
// the in-house bars' starts and repeats, so the grid in use still decides where bars fall.

import { create } from 'zustand'
import { modelBars, type FrameTops } from '../analysis/chordModel.ts'
import type { BarSuggestion } from '../analysis/chords.ts'
import { SONG_RATE, useSongStore } from './song.ts'
import { useSongTempoStore } from './songTempo.ts'
import type { ModelAnswer, ModelRequest } from './songChordModel.worker.ts'

/** The weights' folder in public/: its name is their version (huggingface musetric/chordmini-onnx). */
const MODEL_DIR = 'models/chordmini-8ab85fc/'

export interface SongChordModelState {
  status: 'idle' | 'loading' | 'done' | 'error'
  tops: FrameTops | null
}

export const useSongChordModelStore = create<SongChordModelState>(() => ({
  status: 'idle',
  tops: null,
}))

const set = useSongChordModelStore.setState
let worker: Worker | null = null
let runs = 0

export const songChordModel = {
  /** Runs the model on the loaded song, once; again only after an error. */
  request() {
    const { buffer } = useSongStore.getState()
    const { status } = useSongChordModelStore.getState()
    if (!buffer || status === 'loading' || status === 'done') return
    // the song store decodes at SONG_RATE; the model's input halves it to 22050
    if (buffer.sampleRate !== SONG_RATE) throw new Error('The chord model reads 44.1 kHz audio')
    const n = ++runs
    set({ status: 'loading', tops: null })
    // the arithmetic mean of the channels, as librosa.load: the model is gain-sensitive (P9-T3)
    const samples = new Float32Array(buffer.length)
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const ch = buffer.getChannelData(c)
      for (let i = 0; i < samples.length; i++) samples[i]! += ch[i]! / buffer.numberOfChannels
    }
    worker = new Worker(new URL('./songChordModel.worker.ts', import.meta.url), { type: 'module' })
    const w = worker
    const done = (s: Partial<SongChordModelState>) => {
      if (n === runs) set(s)
      w.terminate()
    }
    w.onmessage = ({ data }: MessageEvent<ModelAnswer>) =>
      done('error' in data ? { status: 'error' } : { status: 'done', tops: data })
    w.onerror = () => done({ status: 'error' })
    const base = new URL(import.meta.env.BASE_URL + MODEL_DIR, location.href).href
    const request: ModelRequest = {
      model: base + 'chordnet.onnx',
      plan: base + 'cqt-plan.bin',
      samples,
    }
    w.postMessage(request, [samples.buffer])
  },
}

let last: { inputs: unknown[]; bars: BarSuggestion[] } | null = null

/** The model's bars over the in-house ones once it has answered; the in-house bars until then. */
export function withModel(bars: BarSuggestion[] | null): BarSuggestion[] | null {
  const { tops } = useSongChordModelStore.getState()
  const { grid } = useSongTempoStore.getState()
  if (!bars || !tops || !grid) return bars
  const inputs = [bars, tops, grid.bpm]
  if (!last || inputs.some((x, i) => x !== last!.inputs[i]))
    last = { inputs, bars: modelBars(tops, bars, grid.bpm) }
  return last.bars
}

// A new song starts without the model's answer; asking again runs it on that song.
useSongStore.subscribe((s, prev) => {
  if (s.buffer === prev.buffer) return
  runs++
  worker?.terminate()
  set({ status: 'idle', tops: null })
})

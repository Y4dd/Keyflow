// The Song view's key (P5-T3): the song's likely keys from its audio (a chromagram in a worker),
// and the key the user confirms or corrects. The estimate is only ever a suggestion; `confirmed`
// is what P5-T5's chart reads. A new song starts over; the same file again gets its confirmed key
// back (songMemory.ts).

import { create } from 'zustand'
import { rankKeys, sampleFrames, type KeyGuess } from '../analysis/key.ts'
import type { Key } from '../music/harmony.ts'
import { useSongStore } from './song.ts'
import type { KeyRequest } from './key.worker.ts'

export interface SongKeyState {
  status: 'idle' | 'working' | 'done' | 'error'
  /** The best fits, best first; empty for a silent song. */
  guesses: KeyGuess[]
  /** The key the user picked, or null until they do. */
  confirmed: Key | null
}

export const useSongKeyStore = create<SongKeyState>(() => ({
  status: 'idle',
  guesses: [],
  confirmed: null,
}))

const set = useSongKeyStore.setState
let worker: Worker | null = null
let runs = 0

export const songKey = {
  /** Estimates a decoded song's key; a newer call or a song that failed to load drops an older answer. */
  analyse(buffer: AudioBuffer) {
    const n = ++runs
    set({ status: 'working', guesses: [], confirmed: null })
    const frames = sampleFrames(
      Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)),
    )
    worker?.terminate() // a song still being read is no longer wanted
    worker = new Worker(new URL('./key.worker.ts', import.meta.url), { type: 'module' })
    const w = worker
    w.onmessage = (e: MessageEvent<number[]>) => {
      if (n === runs) set({ status: 'done', guesses: rankKeys(e.data) })
      w.terminate()
    }
    w.onerror = () => {
      if (n === runs) set({ status: 'error' })
      w.terminate()
    }
    const request: KeyRequest = { frames, rate: buffer.sampleRate }
    worker.postMessage(request, [frames.buffer])
  },
  /** The user's pick, or null to take it back. */
  confirm(key: Key | null) {
    set({ confirmed: key })
  },
}

// The key follows the song: a new one is read at once, and none (a load that failed) clears it, so
// an old answer never shows under a new song.
useSongStore.subscribe((s, prev) => {
  if (s.buffer === prev.buffer) return
  if (s.buffer) songKey.analyse(s.buffer)
  else {
    runs++
    set({ status: 'idle', guesses: [], confirmed: null })
  }
})

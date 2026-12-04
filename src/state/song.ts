// The Song view's song (P5-T1): a local audio file decoded for its waveform (and for P5-T3's key
// and P5-T4's tempo, which read `buffer`), played by a media element so `preservesPitch` slows it
// without changing its key. The file never leaves the browser and nothing is stored: a reload
// forgets it. Changes on a load, a click or the media element's own events, never per frame (the
// canvas reads `song.time()`).

import { create } from 'zustand'
import { peaks } from '../analysis/waveform.ts'
import { groove, useGrooveStore } from './groove.ts'

/** The speeds offered, as playback rates. */
export const SPEEDS = [1, 0.9, 0.75, 0.6, 0.5] as const
/** Waveform slices: about one per pixel of the widest card. */
const PEAKS = 1600
/** Decoding resamples to this rate: CD rate, which the analysis tasks (P5-T3, T4) can rely on. */
export const SONG_RATE = 44100

export interface SongState {
  status: 'empty' | 'loading' | 'ready' | 'error'
  /** The file's name, for the view; never stored. */
  name: string | null
  duration: number
  /**
   * The decoded audio, for analysis. shortcut: held whole in memory (a 5-minute stereo song is
   * about 100 MB of floats); keep only a mono mixdown if memory bites.
   */
  buffer: AudioBuffer | null
  peaks: Float32Array
  playing: boolean
  rate: number
}

export const useSongStore = create<SongState>(() => ({
  status: 'empty',
  name: null,
  duration: 0,
  buffer: null,
  peaks: new Float32Array(0),
  playing: false,
  rate: 1,
}))

const set = useSongStore.setState
let media: HTMLAudioElement | null = null
let url: string | null = null
let loads = 0

function element(): HTMLAudioElement {
  if (media) return media
  media = new Audio()
  media.preservesPitch = true
  media.onplay = () => set({ playing: true })
  media.onpause = () => set({ playing: false })
  media.onended = () => set({ playing: false })
  return media
}

// A groove and the song never play over each other.
useGrooveStore.subscribe((s, prev) => {
  if (s.playing && !prev.playing) song.pause()
})

export const song = {
  /** Decodes a file the user picked or dropped; a file that isn't audio shows an error instead. */
  async load(file: File) {
    const n = ++loads
    song.pause()
    set({ status: 'loading', name: file.name })
    try {
      // decoded off any live context, so loading a song starts no sound engine
      const decoded = await new OfflineAudioContext(1, 1, SONG_RATE).decodeAudioData(
        await file.arrayBuffer(),
      )
      if (n !== loads) return
      const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
        decoded.getChannelData(i),
      )
      if (url) URL.revokeObjectURL(url)
      url = URL.createObjectURL(file)
      const el = element()
      el.src = url
      el.playbackRate = useSongStore.getState().rate
      set({
        status: 'ready',
        duration: decoded.duration,
        buffer: decoded,
        peaks: peaks(channels, PEAKS),
        playing: false,
      })
    } catch {
      if (n === loads) set({ status: 'error', buffer: null, peaks: new Float32Array(0) })
    }
  },
  toggle() {
    const el = media
    if (!el || useSongStore.getState().status !== 'ready') return
    if (!el.paused) return el.pause()
    if (useGrooveStore.getState().playing) groove.stop()
    // a media element that can't play this format (or a blocked autoplay) leaves it paused
    el.play().catch(() => set({ playing: false }))
  },
  pause() {
    media?.pause()
  },
  seek(time: number) {
    if (media) media.currentTime = time
  },
  setRate(rate: number) {
    if (media) media.playbackRate = rate
    set({ rate })
  },
  /** Where playback is, s: the canvas reads it each frame. */
  time: () => media?.currentTime ?? 0,
  /** Dev tools: the media element's playback state. */
  media: () => media,
}

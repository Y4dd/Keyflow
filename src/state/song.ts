// The Song view's song (P5-T1): a local audio file decoded for its waveform (and for P5-T3's key
// and P5-T4's tempo, which read `buffer`), played by a media element so `preservesPitch` slows it
// without changing its key. The file never leaves the browser and its audio is never stored: a
// reload forgets it (a song take, P5-T6, keeps its name and chart text to replay over it), and
// loading the same file again brings back its key, grid, loop and chart (songMemory.ts). Changes on a load, a click or the media element's own events, never per frame (the
// canvas reads `song.time()`).

import { create } from 'zustand'
import { loopBack, type Loop } from '../analysis/loop.ts'
import { peaks } from '../analysis/waveform.ts'
import { groove, useGrooveStore } from './groove.ts'

/** The speeds offered, as playback rates. */
export const SPEEDS = [1, 0.9, 0.75, 0.6, 0.5] as const
/** Waveform slices: about one per pixel of the widest card. */
const PEAKS = 1600
/** Decoding resamples to this rate: CD rate, which the analysis tasks (P5-T3, T4) can rely on. */
export const SONG_RATE = 44100
/** A song file's name as the screen shows it, without its extension; the stored name keeps it (takes match on it). */
export const songTitle = (name: string | null) => (name ?? '').replace(/\.[^.\s]{1,5}$/, '')

export interface SongState {
  status: 'empty' | 'loading' | 'ready' | 'error'
  /** The file's name, for the view; stored in a song take (P5-T6) and the song's memory. */
  name: string | null
  /** The file's length in bytes: with its name, the song's memory key. */
  size: number
  duration: number
  /**
   * The decoded audio, for analysis. shortcut: held whole in memory (a 5-minute stereo song is
   * about 100 MB of floats); keep only a mono mixdown if memory bites.
   */
  buffer: AudioBuffer | null
  peaks: Float32Array
  playing: boolean
  rate: number
  /** The A/B loop (P5-T2), or null: playing back to its start each time it reaches its end. */
  loop: Loop | null
}

export const useSongStore = create<SongState>(() => ({
  status: 'empty',
  name: null,
  size: 0,
  duration: 0,
  buffer: null,
  peaks: new Float32Array(0),
  playing: false,
  rate: 1,
  loop: null,
}))

const set = useSongStore.setState
let media: HTMLAudioElement | null = null
let url: string | null = null
let loads = 0
/**
 * What a song take plays (P5-T6), or null. A seek, speed or loop change pauses it, so the take's
 * clock never jumps. Its times count on past each wrap of its loop, as if the song ran on.
 */
interface Pass {
  /** Where it pauses, s. */
  end: number
  /** Its own loop (P14-T8): a replay goes round its take's, whatever is set now. */
  loop: Loop | null
  /** Song time in the rounds before this one, s. */
  past: number
  /** Sent back to the loop's start, and not heard from there yet. */
  wrapping: boolean
  /** The loop is heard again: where its start is, and where the song is now, s. */
  onRound: (start: number, now: number) => void
}
let pass: Pass | null = null
/** An element this far from where it was put is playing, s: Chromium cuts a seek's time to the µs. */
const MOVED = 0.001
/** The loop playing now: a take's own, else the one set. */
const looping = () => (pass ? pass.loop : useSongStore.getState().loop)

function element(): HTMLAudioElement {
  if (media) return media
  media = new Audio()
  media.preservesPitch = true
  media.onplay = () => {
    set({ playing: true })
    // one watch at a time: a restart from `ended` plays again before the old one sees a pause
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(watch)
  }
  // a loop running to the song's end: the element stops first, so start it again from the loop;
  // the pause it says on the way isn't one, or it would end a take there
  media.onpause = () => {
    if (!(media!.ended && goesOn())) set({ playing: false })
  }
  media.onended = () => {
    if (goesOn()) {
      wrap(looping()!)
      run()
    } else {
      pass = null
      set({ playing: false })
    }
  }
  // Also on timeupdate (a few times a second), expected to keep firing where frames stop, as in a
  // hidden tab (not verified); there the wrap can overshoot by up to its interval.
  media.ontimeupdate = keepInLoop
  return media
}

/** Whether the song, at its own end, has a loop to go round again. */
const goesOn = () => {
  const loop = looping()
  return loop !== null && (!pass || pass.end > pass.past + loop.end)
}

/** Back to the loop's start. */
function wrap(loop: Loop) {
  media!.currentTime = loop.start
  if (!pass) return
  pass.past += loop.end - loop.start
  pass.wrapping = true
}

/** Back to the loop's start once playback reaches its end; a take's pass ends at its own. */
function keepInLoop() {
  if (!media || media.ended) return // at the song's end `onended` sends it round, once
  const loop = looping()
  const at = media.currentTime
  if (pass?.wrapping && loop) {
    // its clock is the song's again once the element has sought and moved
    if (media.seeking || at < loop.start + MOVED) return
    if (at >= loop.end) return wrap(loop) // a stall hid the whole round
    pass.wrapping = false
    pass.onRound(pass.past + loop.start, pass.past + at)
  }
  if (pass && pass.past + at >= pass.end) return endPass()
  if (loop && loopBack(at, loop) !== null) wrap(loop)
}

/** Plays from where the element is; one that can't (a format, a blocked autoplay) stays paused. */
function run() {
  media!.play().catch(() => {
    endPass()
    set({ playing: false })
  })
}

/** Ends a pass where it is, at once: the pause event comes later, maybe after a new pass began. */
function endPass() {
  pass = null
  media?.pause()
}

/**
 * Checks the loop every frame while playing. shortcut: a frame's lateness (about 16 ms) plus the
 * seek's own is the seam at the wrap; a sample-exact loop would need the song in a buffer source,
 * which loses preservesPitch. Upgrade if the seam is heard (P5-T2's manual check).
 */
let frame = 0
function watch() {
  if (!media || media.paused) return
  keepInLoop()
  frame = requestAnimationFrame(watch)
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
    set({ status: 'loading', name: file.name, size: file.size })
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
        loop: null,
      })
    } catch {
      if (n === loads) set({ status: 'error', buffer: null, peaks: new Float32Array(0) })
    }
  },
  toggle() {
    const el = media
    if (!el || useSongStore.getState().status !== 'ready') return
    const { loop } = useSongStore.getState()
    if (!el.paused && !el.ended) return endPass()
    pass = null
    if (useGrooveStore.getState().playing) groove.stop()
    // from the loop's start when outside it (or at the song's end)
    if (loop && (el.ended || el.currentTime < loop.start || el.currentTime >= loop.end))
      el.currentTime = loop.start
    run()
  },
  /**
   * Plays for a song take (P5-T6) from `from` s, or on from where it is, to `end` s or the song's
   * end; round `loop` (P14-T8), `onRound` hears each time it starts again. Resolves true once the
   * song moves, so its clock can be read, false if it couldn't start.
   */
  async playPass(
    from: number | null,
    end: number,
    loop: Loop | null = null,
    onRound: Pass['onRound'] = () => {},
  ): Promise<boolean> {
    const el = media
    if (!el || useSongStore.getState().status !== 'ready') return false
    if (useGrooveStore.getState().playing) groove.stop()
    if (from !== null) el.currentTime = from
    const was = el.currentTime
    const started: Pass = { end, loop, past: 0, wrapping: false, onRound }
    pass = started
    try {
      await el.play()
      while (pass === started && (el.seeking || Math.abs(el.currentTime - was) < MOVED))
        await new Promise((r) => setTimeout(r, 4))
      return pass === started // a pause before it started ended the pass
    } catch {
      endPass()
      set({ playing: false })
      return false
    }
  },
  pause: endPass,
  // shortcut: seeks that overlap (three within a frame) can leave Chromium's element stuck in waiting
  // as it plays (seen in e2e under load); wait for seeked before the next seek if a user hits it
  seek(time: number) {
    if (pass) endPass()
    if (media) media.currentTime = time
  },
  /** Sets or clears the loop; a playhead outside the new loop moves to its start. */
  setLoop(loop: Loop | null) {
    if (pass) endPass()
    set({ loop })
    if (media && loop && (media.currentTime < loop.start || media.currentTime >= loop.end))
      media.currentTime = loop.start
  },
  setRate(rate: number) {
    if (pass && rate !== useSongStore.getState().rate) endPass()
    if (media) media.playbackRate = rate
    set({ rate })
  },
  /** Where playback is, s: the canvas reads it each frame. */
  time: () => media?.currentTime ?? 0,
  /** Dev tools: the media element's playback state. */
  media: () => media,
}

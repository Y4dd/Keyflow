// A song's memory (the backlog's, from P5-T5): its confirmed key, beat grid, loop and chord chart,
// stored together under the file's name and length, never its audio. Loading the same file again
// puts them back over the fresh estimates; any change after that is saved.

import { loadSongMemory, saveSongMemory, songId, type SongMemory } from '../storage/db.ts'
import { song, useSongStore } from './song.ts'
import { songChart, useSongChartStore } from './songChart.ts'
import { useSongKeyStore } from './songKey.ts'
import { songTempo, useSongTempoStore } from './songTempo.ts'

/** Typing in the chart saves once it pauses this long. */
const SAVE_MS = 300

/**
 * The song whose memory has been read, or null: nothing is saved before its stored memory is
 * back, so a fresh estimate never overwrites it.
 */
let current: { id: string; buffer: AudioBuffer } | null = null
/** The latest change, waiting for typing to pause. */
let pending: SongMemory | null = null
let timer: ReturnType<typeof setTimeout> | undefined

/**
 * Writes the waiting change now.
 * shortcut: a reload within SAVE_MS of the last edit loses that edit; flush on pagehide if it bites.
 */
function flush() {
  clearTimeout(timer)
  // shortcut: a failed write is dropped silently; say so if it ever happens
  if (pending) void saveSongMemory(pending).catch(() => {})
  pending = null
}

useSongStore.subscribe((s, prev) => {
  if (s.buffer === prev.buffer) return
  flush() // the last song's last change, before this one's
  current = null
  const { buffer, name, size } = s
  if (!buffer || name === null) return
  const id = songId(name, size)
  loadSongMemory(id).then(
    (row) => {
      if (useSongStore.getState().buffer !== buffer) return // another song since
      if (row) {
        useSongKeyStore.setState({ confirmed: row.key })
        if (row.grid) useSongTempoStore.setState({ grid: row.grid })
        song.setLoop(row.loop)
        songChart.set(row.chart)
      }
      current = { id, buffer }
    },
    () => {}, // unread: nothing restored, and nothing saved over what may be stored
  )
})

/** Keeps the song's memory as it is now, written once changes pause. */
function save() {
  // the key, grid and chart stores clear on a new song before the listener above runs: the song
  // store already holds the new buffer then, so those clears never save under the old song's id
  if (!current || useSongStore.getState().buffer !== current.buffer) return
  pending = {
    id: current.id,
    key: useSongKeyStore.getState().confirmed,
    // the app's own grid isn't kept: the song is read again on opening, and Half places bar 1 again
    grid: songTempo.own() ? null : useSongTempoStore.getState().grid,
    loop: useSongStore.getState().loop,
    chart: useSongChartStore.getState().text,
  }
  clearTimeout(timer)
  timer = setTimeout(flush, SAVE_MS)
}
useSongKeyStore.subscribe((s, prev) => s.confirmed !== prev.confirmed && save())
useSongTempoStore.subscribe((s, prev) => s.grid !== prev.grid && save())
useSongStore.subscribe((s, prev) => s.loop !== prev.loop && save())
useSongChartStore.subscribe(save)

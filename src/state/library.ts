// The Learn view's library (P2-T10): the keys it marks on the canvas keyboard, and Hear it.
// Hear it plays through the input bus like any source, so the engine triggers each note with
// Tone.immediate() and the keyboard lights what sounds. Changes on a click, never per note.

import { create } from 'zustand'
import { GROOVES } from '../grooves/library.ts'
import { inputBus } from '../input/bus.ts'
import { createSimPlayer, type SimPlayer } from '../input/sim/player.ts'
import type { SimEvent } from '../input/sim/script.ts'
import type { LibraryKey, Pick } from '../practice/library.ts'
import type { Mark } from '../ui/canvas/keys.ts'
import { audio } from './audio.ts'

/** A groove in a key, by its tonic's pitch class. */
export interface GrooveIn {
  id: string
  tonic: number
}

export const useLibraryStore = create<{
  /** The groove being practised (P13-T12, today.groove), or null: then Jam's. The first until read. */
  practised: GrooveIn | null
  /** The groove picked in Learn in its place, which changes no other view's; kept across views. */
  groove: GrooveIn | null
  /** Everything but the groove's own chords and scale is unfolded (P13-T12); kept across views. */
  open: boolean
  /** Learn's key, null until one is picked (then the groove's key); kept across views. */
  key: LibraryKey | null
  /** What Learn shows, null for the groove's first chord; kept so it's there after Drill this and back. */
  pick: Pick | null
  /** The groove and tonic it was picked over: with no key picked, it goes when they change. */
  over: string | null
  /** The key the readout spells by, with the marks: the key above, or the groove's. */
  spell: LibraryKey | null
  /** Keys to mark (note → a note name over its degree, and the tag's colour), or null outside Learn. */
  marks: ReadonlyMap<number, Mark> | null
  /** The keys a voicing or progression sounding now marks in their place (P8-T9), or null. */
  sounding: ReadonlyMap<number, Mark> | null
  hearing: boolean
  /** Which button's Hear is playing, so only it reads Stop: Hear each's, or Hear it's (the default). */
  heard: 'each' | 'it'
  /** The pinned voicing the keys hold now (P8-T7), for the live label; null outside the compare.
   *  `alt`: held in its other form, a dominant's 13th for its 5th (P10-T8). */
  played: { item: string; label: string; chord: readonly number[]; alt?: true } | null
}>(() => ({
  practised: { id: GROOVES[0]!.id, tonic: GROOVES[0]!.key.tonic },
  groove: null,
  open: false,
  key: null,
  pick: null,
  over: null,
  spell: null,
  marks: null,
  sounding: null,
  hearing: false,
  heard: 'it',
  played: null,
}))

let player: SimPlayer | null = null
let run = 0

// shortcut: a take being recorded in Jam would capture Hear it's notes too; filter by source
// in takes.ts if recording ever spans views.
export const library = {
  /** Plays the events (stopping what plays now); resolves when they're done or stopped. */
  hear(events: readonly SimEvent[], heard: 'each' | 'it' = 'it') {
    library.stop()
    player ??= createSimPlayer(
      {
        now: () => performance.now(),
        setTimer: (fn, ms) => window.setTimeout(fn, ms),
        clearTimer: (handle) => window.clearTimeout(handle as number),
      },
      inputBus.emit,
    )
    const r = ++run
    const p = player
    useLibraryStore.setState({ hearing: true, heard })
    // audio.start may never settle without a gesture, so wait for it a moment at most
    void Promise.race([audio.start(), new Promise((ok) => setTimeout(ok, 400))])
      .then(() => (r === run ? p.play(events) : undefined))
      .finally(() => r === run && useLibraryStore.setState({ hearing: false }))
  },
  /** Stops Hear it and releases its notes. */
  stop() {
    run++
    player?.stop()
    useLibraryStore.setState({ hearing: false })
  },
}

/** Sets the keys' sounding marks (P8-T9), only when they change, so a held note's repeat draws nothing. */
export function sound(marks: ReadonlyMap<number, Mark> | null | undefined) {
  const key = (m: ReadonlyMap<number, Mark> | null | undefined) =>
    m ? [...m].map(([n, x]) => n + x.label).join() : ''
  if (key(marks) !== key(useLibraryStore.getState().sounding))
    useLibraryStore.setState({ sounding: marks ?? null })
}

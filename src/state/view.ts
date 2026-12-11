// How the canvas keyboard looks: whether it shows the computer-key letters, and the highlighting
// look (Tags or Spotlight, P1-T4b), and Today's minutes (P7-T2). All are saved with the settings.
// Changes on a click, never per note.

import { create } from 'zustand'
import type { Minutes } from '../practice/today.ts'
import type { Look } from '../ui/canvas/keys.ts'

export interface ViewState {
  /** The computer-key letters on the canvas keys. */
  keyLetters: boolean
  look: Look
  /** Name what is held in the readout (P2-T9). */
  chordName: boolean
  /** Today's minutes (P7-T2): the day's length, remembered. */
  todayMinutes: Minutes
}

export const useViewStore = create<ViewState>(() => ({
  keyLetters: true,
  look: 'tags',
  chordName: true,
  todayMinutes: 5,
}))

export const view = {
  setKeyLetters: (keyLetters: boolean) => useViewStore.setState({ keyLetters }),
  setLook: (look: Look) => useViewStore.setState({ look }),
  setChordName: (chordName: boolean) => useViewStore.setState({ chordName }),
  setTodayMinutes: (todayMinutes: Minutes) => useViewStore.setState({ todayMinutes }),
}

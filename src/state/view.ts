// How the canvas keyboard looks: whether it shows the computer-key letters, and the highlighting
// look (Tags or Spotlight, P1-T4b), Today's minutes (P7-T2) and its last solo block (P13-T9), and
// whether a pedal was ever pressed (P14-T4). All are saved with the settings.
// Changes on a click, never per note.

import { create } from 'zustand'
import type { LastSolo, Minutes } from '../practice/today.ts'
import type { Look } from '../ui/canvas/keys.ts'

export interface ViewState {
  /** The computer-key letters on the canvas keys. */
  keyLetters: boolean
  look: Look
  /** Name what is held in the readout (P2-T9). */
  chordName: boolean
  /** Today's minutes (P7-T2): the day's length, remembered. */
  todayMinutes: Minutes
  /** The solo block Today last opened or skipped, so the next one takes its turn (P13-T9). */
  lastSolo: LastSolo | null
  /** A pedal has been pressed, on this visit or an earlier one: Today may ask for it (P14-T4). */
  pedalSeen: boolean
}

export const useViewStore = create<ViewState>(() => ({
  keyLetters: true,
  look: 'tags',
  chordName: true,
  todayMinutes: 15,
  lastSolo: null,
  pedalSeen: false,
}))

export const view = {
  setKeyLetters: (keyLetters: boolean) => useViewStore.setState({ keyLetters }),
  setLook: (look: Look) => useViewStore.setState({ look }),
  setChordName: (chordName: boolean) => useViewStore.setState({ chordName }),
  setTodayMinutes: (todayMinutes: Minutes) => useViewStore.setState({ todayMinutes }),
  setLastSolo: (lastSolo: LastSolo | null) => useViewStore.setState({ lastSolo }),
  setPedalSeen: (pedalSeen: boolean) => useViewStore.setState({ pedalSeen }),
}

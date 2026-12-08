// How the canvas keyboard looks: whether it shows the computer-key letters, and the highlighting
// look (Tags or Spotlight, P1-T4b), and Today's minutes (P7-T2). All are saved with the settings.
// Changes on a click, never per note.

import { create } from 'zustand'
import type { Minutes } from '../practice/today.ts'
import type { Look } from '../ui/canvas/keys.ts'
import { loadPalette } from '../ui/canvas/palette.ts'

/**
 * P4-T7's audition of the tags' degree colours: Neon is :root's, the others `data-degrees` blocks
 * at the end of index.css. shortcut: kept in localStorage, outside the settings and the backup;
 * the pick becomes :root's and this goes with the other two.
 */
export const DEGREE_SETS = { neon: 'Neon', guide: 'Guide tones', chalk: 'Chalk' } as const
export type DegreeSet = keyof typeof DEGREE_SETS
const DEGREES_KEY = 'keyflow-degrees'

function storedDegrees(): DegreeSet {
  try {
    const d = localStorage.getItem(DEGREES_KEY)
    return d !== null && d in DEGREE_SETS ? (d as DegreeSet) : 'neon'
  } catch {
    return 'neon' // no storage (tests in node, a locked-down browser)
  }
}

export interface ViewState {
  /** The computer-key letters on the canvas keys. */
  keyLetters: boolean
  look: Look
  /** Name what is held in the readout (P2-T9). */
  chordName: boolean
  /** Today's minutes (P7-T2): the day's length, remembered. */
  todayMinutes: Minutes
  degrees: DegreeSet
}

export const useViewStore = create<ViewState>(() => ({
  keyLetters: true,
  look: 'tags',
  chordName: true,
  todayMinutes: 5,
  degrees: storedDegrees(),
}))

export const view = {
  setKeyLetters: (keyLetters: boolean) => useViewStore.setState({ keyLetters }),
  setLook: (look: Look) => useViewStore.setState({ look }),
  setChordName: (chordName: boolean) => useViewStore.setState({ chordName }),
  setTodayMinutes: (todayMinutes: Minutes) => useViewStore.setState({ todayMinutes }),
  /** Puts the degree colours on the root, reads them for the canvases, and redraws them. */
  setDegrees: (degrees: DegreeSet, keep = true) => {
    if (degrees === 'neon') delete document.documentElement.dataset.degrees
    else document.documentElement.dataset.degrees = degrees
    try {
      if (keep) localStorage.setItem(DEGREES_KEY, degrees)
    } catch {
      // not kept; the colours still change
    }
    loadPalette()
    useViewStore.setState({ degrees })
  },
}

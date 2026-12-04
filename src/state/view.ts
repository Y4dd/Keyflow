// How the canvas keyboard looks: whether it shows the computer-key letters, and the highlighting
// look (Tags or Spotlight, P1-T4b). Both are saved with the settings. Changes on a click, never
// per note.

import { create } from 'zustand'
import type { Look } from '../ui/canvas/keys.ts'
import { loadPalette } from '../ui/canvas/palette.ts'

/**
 * P3-T15's audition of the theme's ground: Espresso is :root's, the others `data-ground` blocks at
 * the end of index.css. shortcut: kept in localStorage, outside the settings and the backup; the
 * pick becomes :root's and this goes with the other two.
 */
export const GROUNDS = {
  espresso: 'Espresso',
  soot: 'Soot',
  midnight: 'Midnight',
} as const
export type Ground = keyof typeof GROUNDS
const GROUND_KEY = 'keyflow-ground'

function storedGround(): Ground {
  try {
    const g = localStorage.getItem(GROUND_KEY)
    return g !== null && g in GROUNDS ? (g as Ground) : 'espresso'
  } catch {
    return 'espresso' // no storage (tests in node, a locked-down browser)
  }
}

export interface ViewState {
  /** The computer-key letters on the canvas keys. */
  keyLetters: boolean
  look: Look
  /** Name what is held in the readout (P2-T9). */
  chordName: boolean
  ground: Ground
}

export const useViewStore = create<ViewState>(() => ({
  keyLetters: true,
  look: 'tags',
  chordName: true,
  ground: storedGround(),
}))

export const view = {
  setKeyLetters: (keyLetters: boolean) => useViewStore.setState({ keyLetters }),
  setLook: (look: Look) => useViewStore.setState({ look }),
  setChordName: (chordName: boolean) => useViewStore.setState({ chordName }),
  /** Puts the ground on the root, reads its tokens for the canvases, and redraws them. */
  setGround: (ground: Ground, keep = true) => {
    if (ground === 'espresso') delete document.documentElement.dataset.ground
    else document.documentElement.dataset.ground = ground
    try {
      if (keep) localStorage.setItem(GROUND_KEY, ground)
    } catch {
      // not kept; the ground still changes
    }
    loadPalette()
    useViewStore.setState({ ground })
  },
}

// How the canvas keyboard looks: whether it shows the computer-key letters, and the highlighting
// look (Tags or Spotlight, P1-T4b). Both are saved with the settings. Changes on a click, never
// per note.

import { create } from 'zustand'
import type { Look } from '../ui/canvas/keys.ts'
import { loadPalette } from '../ui/canvas/palette.ts'

/**
 * P3-T10's taste round: the look as it is and three directions, each a `data-theme` block in
 * index.css. shortcut: kept in localStorage, outside the settings and the backup, since the pick
 * replaces this with one theme and the choice goes with it.
 */
export const THEMES = {
  crate: 'Crate Dig, as it is',
  pushed: 'Crate Dig pushed',
  'after-hours': 'After hours',
  liner: 'Liner notes',
} as const
export type Theme = keyof typeof THEMES
const THEME_KEY = 'keyflow-theme'

function storedTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY)
    return t !== null && t in THEMES ? (t as Theme) : 'crate'
  } catch {
    return 'crate' // no storage (tests in node, a locked-down browser)
  }
}

export interface ViewState {
  /** The computer-key letters on the canvas keys. */
  keyLetters: boolean
  look: Look
  /** Name what is held in the readout (P2-T9). */
  chordName: boolean
  theme: Theme
}

export const useViewStore = create<ViewState>(() => ({
  keyLetters: true,
  look: 'tags',
  chordName: true,
  theme: storedTheme(),
}))

export const view = {
  setKeyLetters: (keyLetters: boolean) => useViewStore.setState({ keyLetters }),
  setLook: (look: Look) => useViewStore.setState({ look }),
  setChordName: (chordName: boolean) => useViewStore.setState({ chordName }),
  /** Puts the theme on the root, reads its tokens for the canvases, and redraws them. */
  setTheme: (theme: Theme, keep = true) => {
    if (theme === 'crate') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = theme
    try {
      if (keep) localStorage.setItem(THEME_KEY, theme)
    } catch {
      // not kept; the look still changes
    }
    loadPalette()
    useViewStore.setState({ theme })
  },
}

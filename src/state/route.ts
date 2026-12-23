// Which view shows (P2-T12): a hash route (`#/jam`…), so the back button works without a router
// dependency. Also the shell's one bit of open-drawer state. Changes on a click, never per note.

import { useSyncExternalStore, type MouseEvent } from 'react'
import { create } from 'zustand'
import type { ZoneId } from '../audio/zones.ts'
import { audio, useAudioStore } from './audio.ts'
import { calibration } from './calibration.ts'
import { compRun } from './comprun.ts'
import { drillOf, SCALE_BPM } from '../practice/drills.ts'
import { drills } from './drills.ts'
import { session, useSessionStore } from './session.ts'
import { song } from './song.ts'

// 'lab' (P6-T1) has no top-bar tab: the sound drawer opens it, where sounds are chosen.
export const ROUTES = [
  'jam',
  'comp',
  'practice',
  'learn',
  'song',
  'lab',
  'setup',
  'welcome',
] as const
export type Route = (typeof ROUTES)[number]

const parse = (hash: string): Route | null => {
  const r = hash.replace(/^#\/?/, '')
  return (ROUTES as readonly string[]).includes(r) ? (r as Route) : null
}

let current = parse(location.hash)
const listeners = new Set<() => void>()

/** Leaving a view ends what only makes sense inside it, so no mode outlives its screen. */
function leave(from: Route | null, to: Route | null) {
  if (from === to) return
  // A session's drill pauses while Practice is hidden (P2-T19: a look-up in Learn, or calibrating
  // Timing, mid-session); anything else open there closes, so nothing grades out of sight.
  if (from === 'practice') {
    if (useSessionStore.getState().status === 'on') drills.pause()
    else {
      session.leave()
      drills.stop()
    }
  }
  // Back to the paused drill. If none is waiting (Learn's Drill this replaced it), the session ends.
  if (to === 'practice' && !drills.resume() && useSessionStore.getState().status === 'on')
    session.leave()
  if (from === 'setup') calibration.cancel()
  if (from === 'comp') compRun.leave()
  if (from === 'song') song.pause()
  // Takes again on the next visit, as before the panel lived in a store
  if (from === 'jam') useShellStore.setState({ panel: 'takes' })
}

/**
 * A manual check's way in: `#try=ear:key:minor` opens that drill on Practice whatever the
 * curriculum has opened, and its attempts are recorded nowhere (no FSRS change, no log).
 */
function tryDrill(hash: string): boolean {
  const item = /^#try=(.+)$/.exec(hash)?.[1]
  if (item === undefined) return false
  try {
    const drill = drillOf(decodeURIComponent(item), { bpm: SCALE_BPM })
    session.leave()
    drills.start(drill, null, 'try')
  } catch {
    // an unknown item: Practice as it is, a session left running
  }
  location.replace('#/practice')
  return true
}

window.addEventListener('hashchange', () => {
  if (tryDrill(location.hash)) return
  const next = parse(location.hash)
  if (next === null) return void location.replace('#/jam') // an old or mistyped link
  leave(current, next)
  current = next
  for (const l of listeners) l()
})

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The current view, or null until `startRoute` has picked one for an empty hash. */
export const useRoute = () => useSyncExternalStore(subscribe, () => current)
/** The current view, read outside React (a frame's render). */
export const routeNow = () => current

/**
 * After the saved settings are applied: an empty hash opens the first-visit walk-through for
 * someone who has never started sound here, and Practice, with today's plan, for everyone else
 * (P13-T8). A mistyped link loaded afresh still opens Jam, as one typed into the running app does.
 */
export function startRoute() {
  if (current !== null || tryDrill(location.hash)) return
  const s = useAudioStore.getState() // sound started while settings loaded counts too
  const back = location.hash.replace(/^#\/?/, '') ? '#/jam' : '#/practice'
  location.replace(s.startedBefore || s.status === 'running' ? back : '#/welcome')
}

/** What the drawer over the keys holds: a zone's sounds, or the pedal (P2-T38). One at a time. */
export type Drawer = ZoneId | 'pedal'

/** Jam's panel. A store, not the view's own state, so a Today block can open Licks (P7-T3). */
export type JamPanel = 'takes' | 'licks' | 'chart' | 'mix'

export const useShellStore = create<{ drawer: Drawer | null; byKey: boolean; panel: JamPanel }>(
  () => ({
    drawer: null,
    byKey: false,
    panel: 'takes',
  }),
)
// a press still waiting for sound was for the panel left (Enter's step is the panel's)
useShellStore.subscribe((s, prev) => s.panel !== prev.panel && audio.drop())

/**
 * Opens a drawer over the keys, or closes it if it's already open. `byKey`: opened from the
 * keyboard (Enter or Space on its pill), so it takes focus (P2-T28).
 */
export const toggleDrawer = (drawer: Drawer, byKey = false) =>
  useShellStore.setState((s) => ({ drawer: s.drawer === drawer ? null : drawer, byKey }))

/**
 * A drawer pill's click. A click from a key press (no pointer clicks) opens the drawer with focus;
 * a pointer's lets go of the pill, so it never keeps the Enter that plays the groove or moves a
 * drill on (P2-T38).
 */
export const pillClick = (drawer: Drawer) => (e: MouseEvent<HTMLButtonElement>) => {
  const byKey = e.detail === 0
  if (!byKey) e.currentTarget.blur()
  toggleDrawer(drawer, byKey)
}

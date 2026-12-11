// Apply with today's material (P7-T3): a Today block's `opens` (src/practice/today.ts) sets its
// mode to the block's material and goes there, and the caller hears once how it ended:
// - 'recorded': the mode logged an attempt: an exercise run checked (P4-T2), a comp run rated
//   (P3-T11), a lick's from-memory pass rated (P6-T4);
// - 'played': a free jam, or Comp on a groove's own chords (unscored, so nothing is logged),
//   stopped after it played; or a Comp ladder's waiting step (Roots, Shells, Full voicing)
//   played to its end, so a new progression's smaller steps count for the day (P11-T7);
// - 'left': the view was left first.
// The modes record attempts as they always do; this only sets them up and listens. Practice and
// the lab end only by leaving: Today runs Core itself (P7-T2), and the lab is Free play.

import type { Opens } from '../practice/today.ts'
import { useCompRunStore } from './comprun.ts'
import { groove, useGrooveStore } from './groove.ts'
import { lab, MATCH_STEP } from './lab.ts'
import { licks, useLickStore } from './licks.ts'
import { useShellStore } from './route.ts'
import { asking, takes, useTakesStore } from './takes.ts'

export type ApplyEnd = 'recorded' | 'played' | 'left'

let stop: (() => void) | null = null
/** Ends the open block once, unsubscribed; null with none open. */
let ending: ((how: ApplyEnd) => void) | null = null

export const apply = {
  /**
   * Opens a block's mode set to its material. `onEnd` is called once; opening another block
   * first ends this one as left (so Today stops naming a block Learn's "as Comp" replaced).
   * `dark` (Today's blocks, P12-T1): Jam's and Comp's keys show no help until the block ends.
   */
  open(opens: Opens, onEnd: (end: ApplyEnd) => void = () => {}, dark = false) {
    ending?.('left')
    if (useGrooveStore.getState().playing) groove.stop()
    if (opens.route === 'jam' || opens.route === 'comp') {
      groove.setGroove(opens.grooveId) // the groove's own key, tempo and scale, then the block's
      groove.setTonic(opens.tonic)
    }
    if (opens.route === 'jam') {
      groove.setScale(opens.scale)
      takes.setExercise(opens.exercise)
      useShellStore.setState({ panel: opens.lick ? 'licks' : 'takes' })
      if (opens.lick) licks.show(opens.lick) // after the groove: a lick that doesn't fit is dropped
    }
    if (opens.route === 'comp') groove.setProg(opens.prog, opens.tonic)
    if (opens.route === 'lab' && opens.step === 'match') lab.open(MATCH_STEP)

    const subs: (() => void)[] = []
    if (dark && opens.route !== 'lab') {
      groove.setDark(true)
      subs.push(() => groove.setDark(false)) // free Jam after the block shows the saved level
    }
    const end = (how: ApplyEnd) => {
      stop?.()
      onEnd(how)
    }
    stop = () => {
      for (const u of subs) u()
      stop = null
      ending = null
    }
    ending = end
    const here = `#/${opens.route}`
    // a run whose question waits (P12-T3) is logged: closing it lets its `saved` end the block
    const onHash = () => location.hash !== here && (asking() ? takes.unask() : end('left'))
    window.addEventListener('hashchange', onHash)
    subs.push(() => window.removeEventListener('hashchange', onHash))
    // each mode bumps its `saved` once an attempt is logged
    type Saved = { saved: number }
    const logged = (subscribe: (l: (s: Saved, prev: Saved) => void) => () => void) =>
      subs.push(subscribe((s, prev) => s.saved > prev.saved && end('recorded')))
    if (opens.route === 'jam' && opens.exercise) logged(useTakesStore.subscribe)
    else if (opens.route === 'jam' && opens.lick) logged(useLickStore.subscribe)
    else if (opens.route === 'comp' && opens.prog) {
      logged(useCompRunStore.subscribe)
      subs.push(useCompRunStore.subscribe((s, prev) => s.passes > prev.passes && end('played')))
    } else if (opens.route === 'jam' || opens.route === 'comp')
      subs.push(useGrooveStore.subscribe((s, prev) => prev.playing && !s.playing && end('played')))
    if (location.hash !== here) location.hash = here
  },
}

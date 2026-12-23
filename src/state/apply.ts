// Apply with today's material (P7-T3): a Today block's `opens` (src/practice/today.ts) sets its
// mode to the block's material and goes there. The caller hears each run that played to its end
// (`onRun`, P13-T6): an exercise run checked (P4-T2), a comp run rated (P3-T11) or a Comp
// ladder's waiting step (Roots, Shells, Full voicing) played through (P11-T7), a lick's pass
// played along or from memory (P6-T4), of which only the last is rated. It hears once how the
// block ended:
// - 'practised': closed (Today's Next) or its view left, after such a run;
// - 'played': a free jam, or Comp on a groove's own chords (unscored, so nothing is logged),
//   stopped after it played;
// - 'left': the view was left with no run.
// The modes record attempts themselves; this only sets them up and listens. Practice and the lab
// end only by leaving: Today runs Core itself (P7-T2), and the lab is Free play.

import { RATING } from '../practice/grading.ts'
import type { Opens } from '../practice/today.ts'
import { blockRuns } from './blockRuns.ts'
import { useCompRunStore } from './comprun.ts'
import { groove, useGrooveStore } from './groove.ts'
import { lab, MATCH_STEP } from './lab.ts'
import { licks, useLickStore } from './licks.ts'
import { useShellStore } from './route.ts'
import { takes, useTakesStore } from './takes.ts'

export type ApplyEnd = 'practised' | 'played' | 'left'

export interface ApplyOptions {
  /** A run played to its end, and whether it met the block's goal: may come many times. */
  onRun?: (met: boolean) => void
  /** How the block ended, once. */
  onEnd?: (end: ApplyEnd) => void
  /**
   * One of Today's practice blocks: Jam's and Comp's keys show no help until it ends (P12-T1),
   * and an item's later runs in it are logged as repeats (P13-T6).
   */
  practice?: boolean
}

let stop: (() => void) | null = null
/** Ends the open block once, unsubscribed; null with none open. */
let ending: ((how: ApplyEnd) => void) | null = null

export const apply = {
  /**
   * Opens a block's mode set to its material. Opening another block first closes this one (so
   * Today stops naming a block Learn's "as Comp" replaced).
   */
  open(opens: Opens, { onRun, onEnd, practice = false }: ApplyOptions = {}) {
    apply.close()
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
    if (practice && opens.route !== 'lab') {
      groove.setDark(true)
      subs.push(() => groove.setDark(false)) // free Jam after the block shows the saved level
      blockRuns.start()
      subs.push(blockRuns.end)
      // free Jam after it has no exercise, or its Enter would start a rated run nobody chose (P13-T7)
      if (opens.route === 'jam' && opens.exercise)
        subs.push(() => {
          if (useTakesStore.getState().recording) groove.stop() // left mid-run: unrated, as in Comp
          takes.setExercise(null)
        })
    }
    // free Comp after a block has no tempo ramp, unless it's turned on there (P13-T10)
    if (opens.route === 'comp')
      subs.push(() => {
        const { ramp, playing } = useGrooveStore.getState()
        if (!ramp) return
        if (playing) groove.stop() // left mid-run: unrated
        groove.setRamp(false)
      })
    let runs = 0
    const ran = (met: boolean) => {
      runs++
      onRun?.(met)
    }
    const end = (how: ApplyEnd) => {
      stop?.()
      onEnd?.(how === 'left' && runs > 0 ? 'practised' : how)
    }
    stop = () => {
      for (const u of subs) u()
      stop = null
      ending = null
    }
    ending = end
    const here = `#/${opens.route}`
    const onHash = () => {
      if (location.hash === here) return
      takes.unask() // a drill's keys would answer it
      licks.settle() // a pass just played counts in the block it was played in
      end('left')
    }
    window.addEventListener('hashchange', onHash)
    subs.push(() => window.removeEventListener('hashchange', onHash))
    // each mode sets its result as a run ends, and clears it as the next one starts
    if (opens.route === 'jam' && opens.exercise)
      subs.push(
        useTakesStore.subscribe(
          (s, prev) => s.result && s.result !== prev.result && ran(s.result.met),
        ),
      )
    else if (opens.route === 'jam' && opens.lick)
      subs.push(
        useLickStore.subscribe(
          // each pass played to its end, along or from memory: a new lick's ladder may not reach
          // its rated pass in the block, and Next has to come all the same (P13-T9)
          (s, prev) => s.grade && s.grade !== prev.grade && ran((s.rated ?? 0) >= RATING.good),
        ),
      )
    else if (opens.route === 'comp' && opens.prog)
      subs.push(
        useCompRunStore.subscribe(
          (s, prev) =>
            s.result && s.result !== prev.result && ran((s.result.rating ?? 0) >= RATING.good),
        ),
      )
    else if (opens.route === 'jam' || opens.route === 'comp')
      subs.push(useGrooveStore.subscribe((s, prev) => prev.playing && !s.playing && end('played')))
    if (location.hash !== here) location.hash = here
  },

  /** Ends the open block where it is, if one is open (Today's Next). */
  close: () => ending?.('left'),
}

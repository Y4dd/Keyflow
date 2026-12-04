// Today's session (P2-T6): builds the queue from the stored items and recent ratings
// (src/practice/session.ts), or a Practice more session once that is empty (P2-T22), shows its
// drills one by one through the drill store, and once done offers a jam with the scale practised. The builder is imported on demand, since it loads
// the FSRS scheduler, which the app doesn't need at start.

import { create } from 'zustand'
import { GROOVES } from '../grooves/library.ts'
import type { Drill } from '../practice/drills.ts'
import type { Jam, Plan } from '../practice/session.ts'
import { PHRASE } from '../practice/ear/phrase.ts'
import { loadItems, loadRecentRatings, loadReviewLogsFrom } from '../storage/db.ts'
import { drills, useDrillStore } from './drills.ts'
import { groove } from './groove.ts'

export interface SessionState {
  /**
   * off: no session; building: loading the items; failed: the build failed; on: drilling;
   * done: the queue is finished.
   */
  status: 'off' | 'building' | 'failed' | 'on' | 'done'
  /** The drill showing (1-based) and how many the session has. */
  at: number
  total: number
  /** A Practice more session (P2-T22): nothing was due and nothing new opened. */
  extra: boolean
  /** The jam to offer once done, or null. */
  jam: Jam | null
  /** How the drills went so far: right without a hint, right with one, moved on from unanswered. */
  tally: { alone: number; helped: number; skipped: number }
}

const NONE = { alone: 0, helped: 0, skipped: 0 }

export const useSessionStore = create<SessionState>(() => ({
  status: 'off',
  at: 0,
  total: 0,
  extra: false,
  jam: null,
  tally: NONE,
}))

/** True while a drill or the session's end has the stage, so Practice hides its start screen. */
export const useDrillStage = () => {
  const open = useDrillStore((s) => s.drill !== null)
  const done = useSessionStore((s) => s.status === 'done')
  return open || done
}

/** "7 drills: 5 right on your own, 2 with hints." for the session's end. */
export function summary({ alone, helped, skipped }: SessionState['tally']): string {
  const n = alone + helped + skipped
  const parts = [
    alone && `${alone} right on your own`,
    helped && `${helped} with hints`,
    skipped && `${skipped} skipped`,
  ].filter(Boolean)
  return `${n} ${n === 1 ? 'drill' : 'drills'}: ${parts.join(', ')}.`
}

export type StartPlan = Plan & {
  jam: Jam | null
  /** When the next review comes, said from now ("tomorrow"), or null. */
  when: string | null
}

/** What Start would play now (the start row reads it), with the builder loaded on demand. */
async function plan(previous: string | null): Promise<StartPlan> {
  const { planSession, jamOf, dueWhen, SESSION } = await import('../practice/session.ts')
  const [items, ratings, phrases] = await Promise.all([
    loadItems().catch(() => []), // database unavailable: a new learner's session
    loadRecentRatings(SESSION.window).catch(() => []),
    loadReviewLogsFrom(PHRASE).catch(() => []), // a phrase then starts at its shortest
  ])
  const now = new Date()
  const p = planSession(items, ratings, now, previous, phrases)
  return { ...p, jam: jamOf(p.drills, GROOVES), when: p.nextDue && dueWhen(p.nextDue, now) }
}

let queue: Drill[] = []
let run = 0 // the session a pending build belongs to
let endedAt = 0 // when the last drill was moved on from

export const session = {
  /** When the session's end showed (performance time), so a late Enter isn't read as Jam. */
  endedAt: () => endedAt,
  /** What Start would play now: today's session, or Practice more once that is empty. */
  plan: () => plan(null),
  /** Builds today's session (or Practice more) and shows its first drill. */
  async start() {
    const r = ++run
    useSessionStore.setState({
      status: 'building',
      at: 0,
      total: 0,
      extra: false,
      jam: null,
      tally: NONE,
    })
    try {
      const p = await plan(useDrillStore.getState().drill?.item ?? null)
      if (r !== run) return
      queue = p.drills
      useSessionStore.setState({ total: queue.length, extra: p.kind === 'more', jam: p.jam })
    } catch (err) {
      // a chunk gone after a deploy, or a row the builder can't read: Practice says so
      console.error('Keyflow: could not build the session', err)
      if (r === run) useSessionStore.setState({ status: 'failed' })
      return
    }
    session.next()
  },
  /** The session's next drill; past the last, the session is done. */
  next() {
    const { status } = useSessionStore.getState()
    if (status === 'on') {
      const d = useDrillStore.getState()
      const key = !d.done && !d.retry ? 'skipped' : d.helped ? 'helped' : 'alone'
      useSessionStore.setState((s) => ({ tally: { ...s.tally, [key]: s.tally[key] + 1 } }))
    }
    const d = queue.shift()
    if (!d) {
      // an empty session leaves a drill opened from the library alone
      if (useSessionStore.getState().at > 0) drills.stop()
      endedAt = performance.now()
      return useSessionStore.setState({ status: 'done' })
    }
    useSessionStore.setState((s) => ({ status: 'on', at: s.at + 1 }))
    drills.start(d, session.next)
  },
  /** Leaves the session; the drill showing, if any, stays. */
  leave() {
    run++
    queue = []
    useSessionStore.setState({
      status: 'off',
      at: 0,
      total: 0,
      extra: false,
      jam: null,
      tally: NONE,
    })
  },
  /** Sets the groove up with the session's scale and ends the session. */
  jam() {
    const jam = useSessionStore.getState().jam
    if (!jam) return
    groove.setGroove(jam.grooveId)
    groove.setTonic(jam.tonic)
    groove.setScale(jam.scale)
    session.leave()
    location.hash = '#/jam' // the transport sits over the keys there
  },
}

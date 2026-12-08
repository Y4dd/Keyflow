// Today's session (P2-T6): builds the queue from the stored items and recent ratings
// (src/practice/session.ts), or a Practice more session once that is empty (P2-T22), shows its
// drills one by one through the drill store, and once done offers a jam with the scale practised. The builder is imported on demand, since it loads
// the FSRS scheduler, which the app doesn't need at start.

import { create } from 'zustand'
import { GROOVES } from '../grooves/library.ts'
import type { Drill } from '../practice/drills.ts'
import type { comeBack, comesBack, Fresh, Jam, Plan } from '../practice/session.ts'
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
  /** Once done, the new items answered today, by name ("E minor"), for the end's line. */
  learned: string[]
}

const NONE = { alone: 0, helped: 0, skipped: 0 }

export const useSessionStore = create<SessionState>(() => ({
  status: 'off',
  at: 0,
  total: 0,
  extra: false,
  jam: null,
  tally: NONE,
  learned: [],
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
  /** Its new items, each with a name and a place to use it. */
  fresh: Fresh[]
  /** When the next review comes, said from now ("tomorrow"), or null. */
  when: string | null
}

/** What Start would play now (the start row reads it), with the builder loaded on demand. */
async function plan(previous: string | null, more = false): Promise<StartPlan> {
  const { planSession, jamOf, freshOf, dueWhen, SESSION } = await import('../practice/session.ts')
  const [items, ratings, phrases] = await Promise.all([
    loadItems().catch(() => []), // database unavailable: a new learner's session
    loadRecentRatings(SESSION.window).catch(() => []),
    loadReviewLogsFrom(PHRASE).catch(() => []), // a phrase then starts at its shortest
  ])
  const now = new Date()
  const p = planSession(items, ratings, now, previous, phrases, more)
  return {
    ...p,
    jam: jamOf(p.drills, GROOVES),
    fresh: freshOf(p.drills, items, GROOVES),
    when: p.nextDue && dueWhen(p.nextDue, now),
  }
}

let queue: Drill[] = []
let fresh: Fresh[] = [] // the session's new items
let tries = new Map<string, number>() // each item's tries this session (P11-T2)
let back: typeof comeBack | null = null // the builder's repeat rule, once loaded
let comes: typeof comesBack | null = null // and whether a try brings its item back (P11-T6)
let learned: Fresh[] = [] // the ones answered, right or after the answer was shown
let run = 0 // the session a pending build belongs to
let endedAt = 0 // when the last drill was moved on from

export const session = {
  /** When the session's end showed (performance time), so a late Enter isn't read as Jam. */
  endedAt: () => endedAt,
  /** What Start would play now: today's session, or Practice more once that is empty. */
  plan: () => plan(null),
  /** Builds today's session (or Practice more, always when `more`) and shows its first drill. */
  async start(more = false) {
    const r = ++run
    useSessionStore.setState({
      status: 'building',
      at: 0,
      total: 0,
      extra: false,
      jam: null,
      tally: NONE,
      learned: [],
    })
    learned = []
    tries = new Map()
    try {
      const p = await plan(useDrillStore.getState().drill?.item ?? null, more)
      const builder = await import('../practice/session.ts')
      back = builder.comeBack
      comes = builder.comesBack
      if (r !== run) return
      queue = p.drills
      fresh = p.fresh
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
      // a new item given up on wasn't learned: the end names only what was answered
      const f = key !== 'skipped' && fresh.find((f) => f.item === d.drill?.item)
      if (f && !learned.includes(f)) learned.push(f)
      // not played unaided: it comes back later in the session (P11-T2)
      const was = d.drill
      if (was && back) {
        const n = queue.length
        const isNew = fresh.some((f) => f.item === was.item)
        queue = back(queue, was, drills.settle(), tries.get(was.item) ?? 1, isNew)
        if (queue.length > n) useSessionStore.setState((s) => ({ total: s.total + 1 }))
      }
    }
    const d = queue.shift()
    if (!d) {
      // an empty session leaves a drill opened from the library alone
      if (useSessionStore.getState().at > 0) drills.stop()
      endedAt = performance.now()
      // what was new and answered, and one place to use it: the last of them that has one
      // (learning-design.md checklist, rule 12), else the session's scale jam
      return useSessionStore.setState((s) => ({
        status: 'done',
        learned: learned.map((f) => f.name),
        jam: learned.findLast((f) => f.jam)?.jam ?? s.jam,
      }))
    }
    useSessionStore.setState((s) => ({ status: 'on', at: s.at + 1 }))
    const n = (tries.get(d.item) ?? 0) + 1
    tries.set(d.item, n)
    // only the first try is rated: a repeat is logged as practice (P11-T2)
    const isNew = fresh.some((f) => f.item === d.item)
    const rule = comes
    drills.start(d, session.next, n > 1 ? 'repeat' : 'rate', {
      isNew,
      back: rule ? (rating) => rule(rating, n, isNew) : undefined,
    })
  },
  /** Leaves the session; the drill showing, if any, stays. */
  leave() {
    run++
    queue = []
    tries = new Map()
    useSessionStore.setState({
      status: 'off',
      at: 0,
      total: 0,
      extra: false,
      jam: null,
      tally: NONE,
      learned: [],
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

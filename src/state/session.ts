// Today's session (P2-T6): builds the queue from the stored items and recent ratings
// (src/practice/session.ts), or a Practice more session once that is empty (P2-T22), shows its
// drills one by one through the drill store, and once done offers a jam with the scale practised. The builder is imported on demand, since it loads
// the FSRS scheduler, which the app doesn't need at start.

import { create } from 'zustand'
import { GROOVES } from '../grooves/library.ts'
import type { Drill } from '../practice/drills.ts'
import type { comeBack, comesBack, endOf, Fresh, Jam, Plan, Try } from '../practice/session.ts'
import { PHRASE } from '../practice/ear/phrase.ts'
import { loadItems, loadRecentRatings, loadReviewLogsFrom } from '../storage/db.ts'
import { drills, useDrillStore } from './drills.ts'
import { groove } from './groove.ts'
import { keepStorage } from './persist.ts'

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
  /** Once done, how it went: each item by its first try, then the ones that came back (endOf). */
  summary: string
  /** Once done, the new items answered today, by name ("E minor"), for the end's line. */
  learned: string[]
}

export const useSessionStore = create<SessionState>(() => ({
  status: 'off',
  at: 0,
  total: 0,
  extra: false,
  jam: null,
  summary: '',
  learned: [],
}))

/** True while a drill or the session's end has the stage, so Practice hides its start screen. */
export const useDrillStage = () => {
  const open = useDrillStore((s) => s.drill !== null)
  const done = useSessionStore((s) => s.status === 'done')
  return open || done
}

export type StartPlan = Plan & {
  jam: Jam | null
  /** Its new items, each with a name and a place to use it. */
  fresh: Fresh[]
  /** When the next review comes, said from now ("tomorrow"), or null. */
  when: string | null
}

/** What Start would play now (the start row reads it), with the builder loaded on demand. */
async function plan(previous: string | null, more?: boolean, places?: number): Promise<StartPlan> {
  const { planSession, jamOf, freshOf, dueWhen, SESSION } = await import('../practice/session.ts')
  const [items, ratings, phrases] = await Promise.all([
    loadItems().catch(() => []), // database unavailable: a new learner's session
    loadRecentRatings(SESSION.window).catch(() => []),
    loadReviewLogsFrom(PHRASE).catch(() => []), // a phrase then starts at its shortest
  ])
  const now = new Date()
  const p = planSession(items, ratings, now, previous, phrases, more, places)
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
let end: typeof endOf | null = null // and the end's line
let log: Try[] = [] // every try this session, repeats included, for the end's line
let learned: Fresh[] = [] // the ones answered, right or after the answer was shown
let run = 0 // the session a pending build belongs to
let endedAt = 0 // when the last drill was moved on from

export const session = {
  /** When the session's end showed (performance time), so a late Enter isn't read as Jam. */
  endedAt: () => endedAt,
  /** What Start would play now in `places` drills' time, or Practice more once that is empty. */
  plan: (places?: number) => plan(null, false, places),
  /** Builds that session (always Practice more when `more`) and shows its first drill. */
  async start(more = false, places?: number) {
    const r = ++run
    useSessionStore.setState({
      status: 'building',
      at: 0,
      total: 0,
      extra: false,
      jam: null,
      summary: '',
      learned: [],
    })
    learned = []
    tries = new Map()
    log = []
    try {
      const p = await plan(useDrillStore.getState().drill?.item ?? null, more, places)
      const builder = await import('../practice/session.ts')
      back = builder.comeBack
      comes = builder.comesBack
      end = builder.endOf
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
      const how = !d.done && !d.retry ? 'skipped' : d.helped ? 'helped' : 'alone'
      // a new item given up on wasn't learned: the end names only what was answered
      const f = how !== 'skipped' && fresh.find((f) => f.item === d.drill?.item)
      if (f && !learned.includes(f)) learned.push(f)
      // not played unaided: it comes back later in the session (P11-T2)
      const was = d.drill
      if (was) {
        const rating = drills.settle()
        log.push({ drill: was, how, rating })
        if (back) {
          const n = queue.length
          const isNew = fresh.some((f) => f.item === was.item)
          queue = back(queue, was, rating, tries.get(was.item) ?? 1, isNew)
          if (queue.length > n) useSessionStore.setState((s) => ({ total: s.total + 1 }))
        }
      }
    }
    const d = queue.shift()
    if (!d) {
      // an empty session leaves a drill opened from the library alone
      if (useSessionStore.getState().at > 0) {
        drills.stop()
        // progress is saved (unless every drill was skipped) and nothing is running: a moment to
        // ask the browser to keep it. shortcut: only drills ask; add a take's save if someone
        // only ever jams.
        if (log.some((t) => t.rating !== null)) void keepStorage()
      }
      endedAt = performance.now()
      // what was new and answered, and one place to use it: the last of them that has one
      // (learning-design.md checklist, rule 12), else the session's scale jam
      return useSessionStore.setState((s) => ({
        status: 'done',
        summary: end?.(log) ?? '',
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
    log = []
    useSessionStore.setState({
      status: 'off',
      at: 0,
      total: 0,
      extra: false,
      jam: null,
      summary: '',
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

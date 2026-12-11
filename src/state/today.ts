// Today (P7-T2): Practice's start screen runs a day, the blocks src/practice/today.ts plans for
// the minutes chosen, one at a time. The blocks are frozen at Start, so the day's own attempts
// can't reshuffle it. Core is today's session (src/state/session.ts); each Apply or Free play
// block opens its mode through apply.open (P7-T3). A recorded attempt ends its block and brings
// the day back to Practice, which says the mode's verdict; an unscored block (Comp on a groove's
// own chords, a free jam) ends once it played and stays in its mode, whose top line then offers
// the day's next block until you leave (P7-T12). Free play is always last, so the lab and Match
// end by leaving, with nothing left to offer. Leaving a mode first leaves the day at that block, except Free
// play, which ends by leaving. Ending the session early leaves Core next, too.
// shortcut: a day left open past midnight stays until a reload or the next Start; date it if
// that ever confuses.

import { create } from 'zustand'
import { GROOVES } from '../grooves/library.ts'
import type { Block, Minutes, Opens } from '../practice/today.ts'
import { loadItems, loadReviewLogsSince } from '../storage/db.ts'
import { apply, type ApplyEnd } from './apply.ts'
import { useAudioStore } from './audio.ts'
import { useCompRunStore } from './comprun.ts'
import { useGrooveStore } from './groove.ts'
import { useLickStore } from './licks.ts'
import { allLicks } from './mylicks.ts'
import { session, useSessionStore } from './session.ts'
import { useTakesStore } from './takes.ts'
import { useViewStore } from './view.ts'

/** The attempts the plan reads: today.ts's TODAY.days, which only loads with the planner. */
const LOG_DAYS = 14

export interface TodayPlan {
  blocks: Block[]
}

export interface TodayState {
  /** off: no day; planning: Start pressed; on: the day's blocks, one at a time; done: it ended. */
  status: 'off' | 'planning' | 'on' | 'done'
  blocks: Block[]
  /** How each block ended, in order: the next block is blocks[ends.length]. */
  ends: ('done' | 'skipped')[]
  /** The block just ended's result, its mode's own line, said on the way back; null with none. */
  result: string | null
  /** Once the day ends, when the next review comes ("tomorrow"), or null. */
  when: string | null
  /** The mode an unscored block just counted in, while you're still there (P7-T12), or null. */
  stay: Opens['route'] | null
  /** The mode the next block is open in, until it ends or you leave it (P7-T8's backlog), or null. */
  open: Opens['route'] | null
}

export const useTodayStore = create<TodayState>(() => ({
  status: 'off',
  blocks: [],
  ends: [],
  result: null,
  when: null,
  stay: null,
  open: null,
}))

const set = useTodayStore.setState
const get = useTodayStore.getState

/** Today's blocks for `minutes`, read afresh. */
async function plan(minutes: Minutes): Promise<TodayPlan> {
  const now = new Date()
  const [{ planToday }, core, items, logs] = await Promise.all([
    import('../practice/today.ts'), // with the session builder, on demand
    session.plan(),
    loadItems().catch(() => []), // database unavailable: a new learner's day
    loadReviewLogsSince(new Date(now.getTime() - LOG_DAYS * 86_400_000)).catch(() => []),
  ])
  return {
    blocks: planToday({ minutes, core, items, logs, now, grooves: GROOVES, licks: allLicks() }),
  }
}

/** The mode's own line for the attempt a block just recorded. */
function resultOf(b: Block): string | null {
  const o = b.opens
  if (o.route === 'comp') {
    const r = useCompRunStore.getState().result
    return r && `${r.count} ${r.verdict}`
  }
  if (o.route === 'jam' && o.lick) return useLickStore.getState().verdict
  if (o.route === 'jam') return useTakesStore.getState().result?.text ?? null
  return null
}

const toPractice = () => {
  if (location.hash !== '#/practice') location.hash = '#/practice'
}

function finish(end: 'done' | 'skipped', result: string | null = null) {
  const s = get()
  if (s.status !== 'on') return
  const ends = [...s.ends, end]
  const over = ends.length >= s.blocks.length
  set({ ends, result, status: over ? 'done' : 'on', stay: null, open: null })
  if (over)
    session
      .plan()
      // with reviews still due (Core skipped), no "next review" line: it would be false
      .then((p) => get().status === 'done' && p.due === 0 && set({ when: p.when }))
      .catch(() => undefined) // the line then just ends the day
}

function onEnd(b: Block, end: ApplyEnd) {
  if (end === 'recorded') {
    finish('done', resultOf(b))
    toPractice()
  }
  // an unscored block counts once it played, but stays: Comp's own controls stop the groove too
  else if (end === 'played') {
    finish('done')
    stayIn(b.opens.route)
  } else if (b.kind === 'free')
    finish('done') // Free play ends by leaving
  else set({ open: null }) // left: the day waits at this block
}

/** The mode's top line offers the day's next step until the view is left. */
function stayIn(route: Opens['route']) {
  set({ stay: route })
  const off = () => {
    if (location.hash === `#/${route}`) return
    window.removeEventListener('hashchange', off)
    if (get().stay === route) set({ stay: null })
  }
  window.addEventListener('hashchange', off)
}

// Core ends when today's session does (its end screen then offers the next block)
useSessionStore.subscribe((s, prev) => {
  const t = get()
  if (s.status === 'done' && prev.status !== 'done' && t.blocks[t.ends.length]?.kind === 'core')
    finish('done')
})

export const today = {
  /** What Start would run for `minutes`, for the start screen. */
  plan,
  /** Plans the day for the remembered minutes and runs its first block. */
  async start() {
    if (get().status === 'planning') return
    set({
      status: 'planning',
      blocks: [],
      ends: [],
      result: null,
      when: null,
      stay: null,
      open: null,
    })
    try {
      const { blocks } = await plan(useViewStore.getState().todayMinutes)
      set({ status: blocks.length ? 'on' : 'done', blocks })
    } catch (err) {
      // a chunk gone after a deploy: the session's own Start says so
      console.error('Keyflow: could not plan today', err)
      set({ status: 'off' })
      return void session.start()
    }
    today.run()
  },
  /** Runs the next block: Core here, the rest in their modes. */
  run() {
    const { status, blocks, ends } = get()
    const b = blocks[ends.length]
    if (status !== 'on' || !b) return
    set({ result: null, stay: null })
    if (b.kind === 'core') return void session.start()
    if (useSessionStore.getState().status !== 'off') session.leave() // from the session's end
    // first, as it ends a block still open as left; a practice block's keys start dark, Free
    // play's jam keeps the saved level (P12-T1)
    apply.open(b.opens, (end) => onEnd(b, end), b.kind === 'apply')
    set({ open: b.opens.route })
  },
  /** Back to no day: a finished day's list gives way to the plan for the minutes chosen. */
  reset: () =>
    set({ status: 'off', blocks: [], ends: [], result: null, when: null, stay: null, open: null }),
  /** Moves past the next block without running it. */
  skip: () => finish('skipped'),
  /**
   * Whether `route`'s top line says the day (P7-T12): an unscored block counted there, the
   * groove is stopped and sound is on (else the mode's own line says to start it).
   */
  says: (route: string): boolean =>
    get().stay === route &&
    !useGrooveStore.getState().playing &&
    !useTakesStore.getState().recording &&
    useTakesStore.getState().replaying === null &&
    useAudioStore.getState().status === 'running',
  /** The next block that top line offers as its step, while the day goes on. */
  offer: (route: string): Block | null => (today.says(route) ? today.next() : null),
  /** The next block, while a day runs. */
  next: (): Block | null => {
    const { status, blocks, ends } = get()
    return status === 'on' ? (blocks[ends.length] ?? null) : null
  },
}

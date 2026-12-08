// Today (P7-T2): Practice's start screen runs a day, the blocks src/practice/today.ts plans for
// the minutes chosen, one at a time. The blocks are frozen at Start, so the day's own attempts
// can't reshuffle it. Core is today's session (src/state/session.ts); each Apply or Free play
// block opens its mode through apply.open (P7-T3). A recorded attempt ends its block and brings
// the day back to Practice, which says the mode's verdict; an unscored block ends once it played,
// and you go back when you like. Leaving a mode first leaves the day at that block, except Free
// play, which ends by leaving. Ending the session early leaves Core next, too.
// shortcut: a day left open past midnight stays until a reload or the next Start; date it if
// that ever confuses.

import { create } from 'zustand'
import { GROOVES } from '../grooves/library.ts'
import type { Block, Minutes } from '../practice/today.ts'
import { loadItems, loadReviewLogsSince } from '../storage/db.ts'
import { apply, type ApplyEnd } from './apply.ts'
import { useCompRunStore } from './comprun.ts'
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
}

export const useTodayStore = create<TodayState>(() => ({
  status: 'off',
  blocks: [],
  ends: [],
  result: null,
  when: null,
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
  set({ ends, result, status: over ? 'done' : 'on' })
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
  else if (end === 'played' || b.kind === 'free') finish('done')
  // left: the day waits at this block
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
    set({ status: 'planning', blocks: [], ends: [], result: null, when: null })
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
    set({ result: null })
    if (b.kind === 'core') return void session.start()
    if (useSessionStore.getState().status !== 'off') session.leave() // from the session's end
    apply.open(b.opens, (end) => onEnd(b, end))
  },
  /** Back to no day: a finished day's list gives way to the plan for the minutes chosen. */
  reset: () => set({ status: 'off', blocks: [], ends: [], result: null, when: null }),
  /** Moves past the next block without running it. */
  skip: () => finish('skipped'),
  /** The next block, while a day runs. */
  next: (): Block | null => {
    const { status, blocks, ends } = get()
    return status === 'on' ? (blocks[ends.length] ?? null) : null
  },
}

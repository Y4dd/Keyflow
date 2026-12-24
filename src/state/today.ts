// Today (P7-T2): Practice's start screen runs a day, the blocks src/practice/today.ts plans for
// the minutes chosen, one at a time. The blocks are frozen at Start, so the day's own attempts
// can't reshuffle it. Core is the day's drills (src/state/session.ts); each Apply or Free play
// block opens its mode through apply.open (P7-T3). A scored block lasts until you've practised
// (P13-T6, reversing P7-T2's return to Practice after one run): each run's result shows in the
// mode with Again and Next beside it, Again the step (Enter) until the goal is met and a third of
// the block's minutes have passed (P13-T10), or they are up. It ends at Next, or by leaving after a
// run. An unscored block (Comp on a groove's own chords, a free jam) ends once it played and stays
// in its mode, whose top line then offers the day's next block until you leave (P7-T12). Free play is always last, so the lab and Match
// end by leaving, with nothing left to offer. Leaving a mode before a run leaves the day at that
// block, except Free play, which ends by leaving. Ending the session early leaves Core next, too.
// shortcut: a day left open past midnight stays until a reload or the next Start; date it if
// that ever confuses.

import { create } from 'zustand'
import { ELECTRO_FUNK_VAMP, GROOVES } from '../grooves/library.ts'
import { nextIsStep } from '../practice/blockStep.ts'
import type { Block, Minutes, Opens } from '../practice/today.ts'
import { loadItems, loadReviewLogsOf, loadReviewLogsSince } from '../storage/db.ts'
import { apply, type ApplyEnd } from './apply.ts'
import { useAudioStore } from './audio.ts'
import { groove, useGrooveStore } from './groove.ts'
import { licks, useLickStore } from './licks.ts'
import { allLicks, myLicks } from './mylicks.ts'
import { useShellStore } from './route.ts'
import { session, useSessionStore } from './session.ts'
import { takes, useTakesStore } from './takes.ts'
import { useViewStore, view } from './view.ts'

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
  /** Once the day ends, when the next review comes ("tomorrow"), or null. */
  when: string | null
  /** The mode an unscored block just counted in, while you're still there (P7-T12), or null. */
  stay: Opens['route'] | null
  /** The mode the next block is open in, until it ends or you leave it (P7-T8's backlog), or null. */
  open: Opens['route'] | null
  /** Once a run ended in the open block (P13-T6), which button is its step; null before one. */
  step: 'again' | 'next' | null
}

export const useTodayStore = create<TodayState>(() => ({
  status: 'off',
  blocks: [],
  ends: [],
  when: null,
  stay: null,
  open: null,
  step: null,
}))

const set = useTodayStore.setState
const get = useTodayStore.getState

/** Today's blocks for `minutes`, read afresh. */
async function plan(minutes: Minutes): Promise<TodayPlan> {
  const now = new Date()
  const { planToday, FIRST_GOALS, TODAY } = await import('../practice/today.ts') // on demand
  const [core, items, logs, goals] = await Promise.all([
    session.plan(TODAY.core[minutes]),
    loadItems().catch(() => []), // database unavailable: a new learner's day
    loadReviewLogsSince(new Date(now.getTime() - LOG_DAYS * 86_400_000)).catch(() => []),
    loadReviewLogsOf(FIRST_GOALS).catch(() => []),
    myLicks.load().catch(() => undefined), // for allLicks; unreadable, the shipped ones still plan
  ])
  return {
    blocks: planToday({
      ...{ minutes, core, items, logs, goals, now, grooves: GROOVES, licks: allLicks() },
      lastSolo: useViewStore.getState().lastSolo,
      pedal: useViewStore.getState().pedalSeen,
    }),
  }
}

/**
 * Remembers a solo block as it opens or is skipped, so the next day's takes its turn (P13-T9), and
 * that a comp block came after it (P13-T10).
 */
function noteTurn(b: Block | undefined) {
  if (b?.kind !== 'apply') return
  const { lastSolo } = useViewStore.getState()
  if (b.pillar === 'comping' && lastSolo) view.setLastSolo({ ...lastSolo, comped: true })
  if (b.pillar !== 'solo' || b.opens.route !== 'jam') return
  const id = b.opens.exercise ?? b.opens.lick // the planner's soloId; it loads on demand
  if (id) view.setLastSolo({ id, at: Date.now() })
}

const toPractice = () => {
  if (location.hash !== '#/practice') location.hash = '#/practice'
}

function finish(end: 'done' | 'skipped') {
  const s = get()
  if (s.status !== 'on') return
  const ends = [...s.ends, end]
  const over = ends.length >= s.blocks.length
  set({ ends, status: over ? 'done' : 'on', stay: null, open: null, step: null })
  if (over)
    session
      .plan()
      // with reviews still due (Core skipped), no "next review" line: it would be false
      .then((p) => get().status === 'done' && p.due === 0 && set({ when: p.when }))
      .catch(() => undefined) // the line then just ends the day
}

function onEnd(b: Block, end: ApplyEnd) {
  if (end === 'practised') finish('done')
  // an unscored block counts once it played, but stays: Comp's own controls stop the groove too
  else if (end === 'played') {
    finish('done')
    stayIn(b.opens.route)
  } else if (b.kind === 'free')
    finish('done') // Free play ends by leaving
  else set({ open: null, step: null }) // left: the day waits at this block
}

/** Sound is on and nothing plays, records or replays. */
export const idle = () => {
  const t = useTakesStore.getState()
  return (
    !useGrooveStore.getState().playing &&
    !t.recording &&
    t.replaying === null &&
    !useLickStore.getState().passing &&
    useAudioStore.getState().status === 'running'
  )
}
/** The Jam panel the block's result shows in. */
const panelOf = (o: Opens | undefined) => (o?.route === 'jam' && o.lick ? 'licks' : 'takes')
const asking = () => useTakesStore.getState().asking
/** A run ended in the open block, nothing plays and, in Jam, the panel its result is on shows. */
const waiting = (route: string) => {
  const s = get()
  const o = s.blocks[s.ends.length]?.opens
  return (
    s.open === route &&
    s.step !== null &&
    (o?.route !== 'jam' || useShellStore.getState().panel === panelOf(o)) &&
    idle()
  )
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

// Core ends when the day's drills do (their end screen then offers the next block)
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
      when: null,
      stay: null,
      open: null,
      step: null,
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
    set({ stay: null })
    if (b.opens.route === 'practice') return void session.start(false, b.opens.places)
    noteTurn(b)
    if (useSessionStore.getState().status !== 'off') session.leave() // from the session's end
    const opened = performance.now()
    let met = false // in any run so far
    // first, as it closes a block still open; a practice block's keys start dark, Free play's jam
    // keeps the saved level (P12-T1)
    apply.open(b.opens, {
      onRun: (now) => {
        met ||= now
        const ms = performance.now() - opened
        set({ step: nextIsStep(met, ms, b.minutes) ? 'next' : 'again' })
      },
      onEnd: (end) => onEnd(b, end),
      practice: b.kind === 'apply',
    })
    set({ open: b.opens.route, step: null })
  },
  /** Again (P13-T6): the open block's run once more, as its mode plays it. */
  again() {
    const o = get().blocks[get().ends.length]?.opens
    if (o?.route === 'comp') groove.play()
    else if (o?.route === 'jam') (o.lick ? licks.play : () => takes.record(true))()
  },
  /** Next (P13-T6): ends the open block and runs the one after it, or ends the day in Practice. */
  goOn() {
    apply.close()
    if (today.next()) today.run()
    else toPractice()
  },
  /** Back to no day: a finished day's list gives way to the plan for the minutes chosen. */
  reset: () =>
    set({ status: 'off', blocks: [], ends: [], when: null, stay: null, open: null, step: null }),
  /** Moves past the next block without running it. */
  skip() {
    noteTurn(get().blocks[get().ends.length])
    finish('skipped')
  },
  /**
   * Whether `route`'s top line says the day (P7-T12): an unscored block counted there, the
   * groove is stopped and sound is on (else the mode's own line says to start it).
   */
  says: (route: string): boolean => get().stay === route && idle(),
  /** The next block that top line offers as its step, while the day goes on. */
  offer: (route: string): Block | null => (today.says(route) ? today.next() : null),
  /**
   * Whether the open block's run has ended in `route` and its two buttons show (P13-T6): nothing
   * plays, and Three-note solo's question (P12-T3), which comes first, was answered or has gone.
   */
  ready: (route: string): boolean =>
    waiting(route) && !asking() && !useTakesStore.getState().checking,
  /**
   * The practice block open in `route`: what isn't its material is hidden there (P13-T7). Free play
   * hides nothing.
   */
  blockIn(route: string, s = get()): Block | null {
    const b = s.blocks[s.ends.length]
    return s.open === route && b?.kind === 'apply' ? b : null
  },
  /** The open Jam block's step, for the panel its result shows in; null in the other, or before a run. */
  stepIn: (panel: 'takes' | 'licks', s = get()) =>
    s.open === 'jam' && panelOf(s.blocks[s.ends.length]?.opens) === panel ? s.step : null,
  /** What Enter does for the day in `route`, or null while the mode's own step is Enter's. */
  enter(route: string): (() => void) | null {
    if (today.offer(route)) return today.run
    // a run just ended: its verdict says which button is the step
    if (get().open === route && useTakesStore.getState().checking) return () => {}
    if (!waiting(route)) return null
    if (asking()) return takes.unask // skips the question: the two buttons come
    return get().step === 'next' ? today.goOn : today.again
  },
  /**
   * The groove being practised, for Learn to open on (P13-T12): the set the blocks are on, or null
   * past the sets. A running day keeps its own once the vamp is no longer that set, so a goal met
   * halfway doesn't move it; before, a leads block on another groove doesn't either. Read only.
   */
  async groove(): Promise<{ id: string; tonic: number } | null> {
    const { blockSet, FIRST_GOALS } = await import('../practice/today.ts') // on demand
    const [items, goals] = await Promise.all([
      loadItems().catch(() => []), // database unavailable: a new learner's
      loadReviewLogsOf(FIRST_GOALS).catch(() => []),
    ])
    const set = blockSet({ items, goals })
    const { status, blocks, ends } = get()
    if (status === 'on' && set !== ELECTRO_FUNK_VAMP.id)
      for (const b of [blocks[ends.length], ...blocks])
        if (b && 'grooveId' in b.opens) return { id: b.opens.grooveId, tonic: b.opens.tonic }
    const g = GROOVES.find((x) => x.id === set)
    return g ? { id: g.id, tonic: g.key.tonic } : null
  },
  /** The next block, while a day runs. */
  next: (): Block | null => today.after(0),
  /** The block `n` after the next one, while a day runs: 1 is after the block open now. */
  after(n: number): Block | null {
    const { status, blocks, ends } = get()
    return status === 'on' ? (blocks[ends.length + n] ?? null) : null
  },
}

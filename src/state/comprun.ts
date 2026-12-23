// The comping run (P3-T11): with a progression chosen in Comp, Play starts a scored run. Your input
// goes into a take (src/analysis/take.ts) from the transport's start, so the calibration offset
// applies as for the Takes card; a timer scores the take so far and marks each span on the lane
// once its score is final (src/analysis/comping.ts), and the run's end scores the whole take,
// picks one suggestion, and rates and logs the attempt on the `prog:` item. The store changes
// when a span's mark or the result does, never per note: the bus subscriber only appends, and the ladder's handler only checks the keys
// down against the chord it waits for.
//
// With two hands (P3-T7), the keys below the split are the bass: scored for the root under each
// change (scoreBass), and left out of the voicing, so a bass note is no leap.
//
// With the tempo ramp on (P3-T6), a run that passes (src/practice/comprun.ts) sets the next
// run's tempo a step closer to the groove's own, and the result line says so. A Today block that
// opens at In time turns the ramp on where the last passing run left it (P13-T10).
//
// A run stopped before its end (Stop, Enter, leaving Comp, sound stopping) is not rated or
// logged: stopping is how you start again.
// shortcut: a run isn't kept as a take; save it to the takes table if replaying runs is wanted.
//
// Comp's ladder (P11-T3): a run is In time, the step above. Roots, Shells and Voicing play the
// same run, but the backing waits on a chord's last beat until its keys are down (the player's
// holdAt), and the end says how many chords came with no wait and offers the next step after a
// pass without one. Practice: nothing is recorded, rated or ramped. A progression opens at In
// time once it's been rated in any key, else at Roots.

import type { Grade } from 'ts-fsrs'
import {
  rightHand,
  scoreBass,
  scoreComping,
  settleMs,
  type ChordSpan,
  type RhythmPattern,
} from '../analysis/comping.ts'
import { heard } from '../analysis/stats.ts'
import { createTakeRecorder, TAKE_FORMAT, tickAt, type Take } from '../analysis/take.ts'
import { contextToPerfMs } from '../audio/latency.ts'
import { harmonyAt, PPQ } from '../grooves/groove.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import { createHeldNotes } from '../analysis/recognize.ts'
import { inputBus } from '../input/bus.ts'
import type { InputEvent } from '../input/types.ts'
import { loadItems } from '../storage/db.ts'
import { chordSymbol, noteNames } from '../music/spelling.ts'
import {
  firstStep,
  holdTick,
  ladderResult,
  markOf,
  rampStep,
  runResult,
  runSpans,
  stepPlayed,
  type CompStep,
  type Mark,
} from '../practice/comprun.ts'
import { create } from 'zustand'
import { audio, useAudioStore } from './audio.ts'
import { blockRuns } from './blockRuns.ts'
import { useCalibrationStore } from './calibration.ts'
import {
  groove,
  grooveOf,
  playTick,
  runItem,
  shownGroove,
  shownRhythm,
  shownWheels,
  twoHanded,
  useGrooveStore,
} from './groove.ts'

/** How often the take so far is scored while a run plays, ms. */
const SCORE_EVERY_MS = 100

export interface CompRunState {
  /** A scored run is playing. */
  running: boolean
  /** Each span of the run: its mark once final, else null. Empty with no run shown. */
  marks: (Mark | null)[]
  /** A waiting step's backing is waiting on a chord now (P11-T3). */
  waiting: boolean
  /** The finished run's rating (none for a waiting step), its count of the marks, one suggestion
   *  (the ramp's line after it) and each miss in words (P3-T16). */
  result: {
    rating: Grade | null
    count: string
    text: string
    misses: string[]
    /** The step a clean pass of a waiting one moved on to (a Today block's button names it). */
    next: CompStep | null
  } | null
  /** Runs logged this visit: bumped once each attempt is saved, so a due list can re-read. */
  saved: number
  /**
   * The rungs played or heard this visit, `<prog> <step>` (a rated progression's In time from
   * load): Hear it is offered before a rung's first run (P12-T4).
   * shortcut: kept for the visit, not saved; save it per item if Hear it is offered too often.
   */
  tried: ReadonlySet<string>
}

export const useCompRunStore = create<CompRunState>(() => ({
  running: false,
  waiting: false,
  marks: [],
  result: null,
  saved: 0,
  tried: new Set(),
}))

const set = useCompRunStore.setState

function tried(rung: string) {
  const { tried } = useCompRunStore.getState()
  if (!tried.has(rung)) set({ tried: new Set(tried).add(rung) })
}

let run: {
  item: string
  origin: number
  header: Omit<Take, 'events' | 'lengthMs' | 'createdAt'>
  spans: ChordSpan[]
  pattern: RhythmPattern | null
  /** With two hands, the split point as the run started (the layout can change mid-run). */
  split: number | null
  recorder: ReturnType<typeof createTakeRecorder>
  hint: number
  ramp: boolean
  timer: number
  unsubscribe: () => void
} | null = null

// A waiting step's pass (P11-T3): the next span to play, and whether the backing waited on each.
let ladder: {
  /** The transport's start, performance ms (e2e times its input from it). */
  origin: number
  step: CompStep
  spans: ChordSpan[]
  split: number | null
  next: number
  waits: boolean[]
} | null = null

// The keys down, tracked from load (compRun.handle) so a key already down when a pass starts
// counts. Keys only: notes the sustain pedal holds would play every later chord they're in.
const held = createHeldNotes(() => 'bend')

/**
 * A key went down: the next chord counts once its keys are down, from half a beat before its
 * change (when the keys show it), and a backing waiting on it goes on. Keys still down half a
 * beat before the backing would wait count too (holdAt's check).
 */
function played(l: NonNullable<typeof ladder>) {
  const s = l.spans[l.next]
  const tick = playTick()
  if (!s || tick === null || tick + PPQ / 2 < s.start) return
  if (!stepPlayed(l.step, s, held.notes(), l.split)) return
  // a wait decided but not yet begun isn't one: the backing never stopped
  if (!audio.engine()?.groove().resume()) l.waits[l.next] = false
  l.next++
  if (useCompRunStore.getState().waiting) set({ waiting: false })
}

function beginLadder(step: CompStep) {
  const engine = audio.engine()
  const start = groove.startedAt()
  if (!engine || start === null) return
  const spans = runSpans(shownGroove())
  const l = {
    origin: contextToPerfMs(engine.clock(), start),
    step,
    spans,
    split: twoHanded() ? useAudioStore.getState().layout.splitNote : null,
    next: 0,
    waits: spans.map(() => false),
  }
  ladder = l
  engine.groove().holdAt(spans.map(holdTick), (i, canHold) => {
    if (ladder !== l || l.next > i) return false
    l.next = i + 1 // unless it waits, the backing moves past this chord
    // keys held down through the chord play it too: a press a little early, or a bass held on
    if (stepPlayed(l.step, l.spans[i]!, held.notes(), l.split)) return false
    // not played: a wait, even one a stalled page checked too late to hold
    l.waits[i] = true
    if (!canHold) return false
    l.next = i
    set({ waiting: true })
    return true
  })
  set({ running: true, waiting: false, marks: [], result: null })
}

function endLadder(l: NonNullable<typeof ladder>) {
  ladder = null
  if (!groove.endedByItself()) {
    set({ running: false, waiting: false })
    return
  }
  const g = shownGroove()
  const { scale, ramp } = useGrooveStore.getState()
  const names = noteNames(g.key, scale)
  const symbols = l.spans.map((s) => chordSymbol(harmonyAt(g, s.start, scale), names))
  const r = ladderResult(l.step, l.waits, l.spans, symbols, names, g.shape)
  // the next step offered, before the result: a new step clears the last one's
  if (r.next === 'time' && !ramp) groove.setRamp(true)
  if (r.next) groove.setStep(r.next)
  set({
    running: false,
    waiting: false,
    result: { rating: null, count: r.count, text: r.text, misses: [], next: r.next },
  })
}

// Which step a progression opens at, read from storage; a step chosen meanwhile wins (`asked`).
let asked = 0
function openLadder(prog: string) {
  const ask = ++asked
  groove.setStep('roots')
  loadItems()
    .then((items) => {
      const known = items.some((i) => i.id.startsWith(`prog:${prog}:`) && i.card.reps > 0)
      if (known) tried(`${prog} time`)
      const g = useGrooveStore.getState()
      if (ask !== asked || g.prog !== prog || g.playing) return
      const step = firstStep(known)
      groove.setStep(step)
      if (step === 'time' && blockRuns.on()) groove.setRamp(true, g.ramps[runItem()!])
    })
    .catch(() => {}) // storage unavailable: it stays at Roots
}

const takeOf = (r: NonNullable<typeof run>, part: { events: Take['events']; lengthMs: number }) =>
  ({ ...r.header, createdAt: Date.now(), ...part }) satisfies Take

/** The take's spans scored, with each one's bass when two hands play. */
function scored(r: NonNullable<typeof run>, take: Take) {
  const voicing = r.split === null ? take : rightHand(take, r.split)
  return {
    scores: scoreComping(voicing, r.spans, r.pattern, r.split !== null),
    bass: r.split === null ? undefined : scoreBass(take, r.spans, r.split),
  }
}

function begin() {
  const engine = audio.engine()
  const start = groove.startedAt()
  const item = runItem()
  if (!engine || start === null || !item) return
  const clock = engine.clock()
  const g = useGrooveStore.getState()
  const c = useCalibrationStore.getState()
  const origin = contextToPerfMs(clock, start)
  const recorder = createTakeRecorder(origin)
  const spans = runSpans(shownGroove())
  run = {
    item,
    origin,
    header: {
      format: TAKE_FORMAT,
      grooveId: g.grooveId,
      tonic: g.tonic,
      bpm: g.bpm,
      scale: g.scale,
      countIn: true, // a run always has one (groove.ts settings)
      offsetMs: c.offsetMs,
      offsetLeadMs: c.outputTimestampLeadMs,
      leadMs: clock.outputTimestampLeadMs,
    },
    spans,
    pattern: shownRhythm(),
    split: twoHanded() ? useAudioStore.getState().layout.splitNote : null,
    recorder,
    hint: shownWheels(g), // a Today block's dark keys, or Show the keys (P12-T1)
    ramp: g.ramp,
    timer: window.setInterval(score, SCORE_EVERY_MS),
    unsubscribe: inputBus.subscribe(recorder.add),
  }
  set({ running: true, marks: spans.map(() => null), result: null })
}

/** Marks the spans whose score is final: the take, as heard, past their end by the hit windows. */
function score() {
  const r = run
  if (!r) return
  r.hint = Math.max(r.hint, shownWheels())
  const take = takeOf(r, r.recorder.snapshot(performance.now()))
  const msPerTick = 60_000 / (take.bpm * PPQ)
  const final = tickAt(take, heard(take, take.lengthMs)) - settleMs(take.bpm) / msPerTick
  const { marks } = useCompRunStore.getState()
  const next = r.spans.findIndex((s, i) => marks[i] === null && s.end <= final)
  if (next === -1) return
  const { scores, bass } = scored(r, take)
  set({
    marks: r.spans.map(
      (s, i) => marks[i] ?? (s.end <= final ? markOf(scores[i]!, bass?.[i]) : null),
    ),
  })
}

function end() {
  const r = run
  if (!r) return
  run = null
  window.clearInterval(r.timer)
  r.unsubscribe()
  if (!groove.endedByItself()) {
    set({ running: false, marks: [] })
    return
  }
  // the player ends a look-ahead before the last beat is heard: the take runs to the run's end
  const endMs = ((BAR_TICKS + r.spans.at(-1)!.end) / PPQ) * (60_000 / r.header.bpm)
  const now = performance.now()
  const take = takeOf(r, r.recorder.finish(Math.max(now, r.origin + endMs)))
  const { scores, bass } = scored(r, take)
  const g = shownGroove()
  const names = noteNames(g.key, r.header.scale)
  const symbols = r.spans.map((s) => chordSymbol(harmonyAt(g, s.start, r.header.scale), names))
  const base = grooveOf(r.header.grooveId)
  const repeat = blockRuns.repeats(r.item) // asked now: a Today block can close while it saves
  const result = runResult(
    scores,
    symbols,
    names,
    r.hint,
    r.ramp && r.header.bpm < base.tempo,
    bass,
    base,
    repeat,
  )
  const step = r.ramp ? rampStep(base.tempo, r.header.bpm, result.pass) : null
  set({
    running: false,
    marks: scores.map((s, i) => markOf(s, bass?.[i])),
    result: {
      rating: result.rating,
      count: result.count,
      text: [result.text, step?.text].filter(Boolean).join(' '),
      misses: result.misses,
      next: null,
    },
  })
  // the player has already let go of the run's events, so the tempo can change now
  if (step) groove.setBpm(step.bpm)
  if (result.pass) {
    const { bpm } = rampStep(base.tempo, r.header.bpm, true)
    groove.setRamps({ ...useGrooveStore.getState().ramps, [r.item]: bpm })
  }
  // on demand: state/items.ts loads the FSRS scheduler, which the app doesn't need at start
  import('./items.ts')
    .then((m) => m.recordRun(r.item, result.rating, result.attempt, repeat))
    .then(() => set((s) => ({ saved: s.saved + 1 })))
    .catch((err: unknown) => console.error('Keyflow: could not save the run', err))
}

export const compRun = {
  /**
   * Leaving Comp: a run playing stops unrated, and the groove's own chords come back, its chord
   * stabs too (a rhythm pattern mutes them), and its bass (two hands mute it).
   */
  leave() {
    if (run) groove.stop()
    if (useGrooveStore.getState().prog !== null) groove.setProg(null)
    if (useGrooveStore.getState().rhythm !== null) groove.setRhythm(null)
    if (useGrooveStore.getState().twoHand) groove.setTwoHand(false)
  },
  /** Every input event, after the audio engine's (main.tsx): the ladder's keys down. */
  handle(e: InputEvent) {
    held.apply(e)
    if (ladder && e.kind === 'noteOn') played(ladder)
  },
  /** A step chosen (Comp's chips): it wins over the one a progression opens at. */
  choose(step: CompStep) {
    asked++
    audio.drop()
    groove.setStep(step)
  },
  /** The run's transport start, performance ms, while one plays (e2e times its input from it). */
  origin: () => run?.origin ?? ladder?.origin ?? null,
}

useGrooveStore.subscribe((s, prev) => {
  if (s.prog !== prev.prog && s.prog !== null) openLadder(s.prog)
  if (s.playing && !prev.playing && s.prog !== null) {
    tried(`${s.prog} ${s.step}`)
    // Hear it (P12-T4) is never scored, waited on or logged: the run after it is
    if (s.hear) set({ marks: [], result: null })
    else if (s.step === 'time') begin()
    else beginLadder(s.step)
  } else if (!s.playing && prev.playing) {
    if (ladder) endLadder(ladder)
    else end()
  }
  // a new choice clears the last run's marks and result
  else if (
    !s.playing &&
    (s.prog !== prev.prog ||
      s.rhythm !== prev.rhythm ||
      s.twoHand !== prev.twoHand ||
      s.tonic !== prev.tonic ||
      s.step !== prev.step ||
      s.hear !== prev.hear ||
      s.grooveId !== prev.grooveId)
  )
    set({ marks: [], result: null })
})

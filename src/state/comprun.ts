// The comping run (P3-T11): with a progression chosen in Comp, Play starts a scored run. Your input
// goes into a take (src/analysis/take.ts) from the transport's start, so the calibration offset
// applies as for the Takes card; a timer scores the take so far and marks each span on the lane
// once its score is final (src/analysis/comping.ts), and the run's end scores the whole take,
// picks one suggestion, and rates and logs the attempt on the `prog:` item. The store changes
// when a span's mark or the result does, never per note: the bus subscriber only appends.
//
// With two hands (P3-T7), the keys below the split are the bass: scored for the root under each
// change (scoreBass), and left out of the voicing, so a bass note is no leap.
//
// With the tempo ramp on (P3-T6), a run that passes (src/practice/comprun.ts) sets the next
// run's tempo a step closer to the groove's own, and the result line says so.
//
// A run stopped before its end (Stop, Enter, leaving Comp, sound stopping) is not rated or
// logged: stopping is how you start again.
// shortcut: a run isn't kept as a take; save it to the takes table if replaying runs is wanted.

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
import { inputBus } from '../input/bus.ts'
import { chordSymbol, noteNames } from '../music/spelling.ts'
import { markOf, rampStep, runResult, runSpans, type Mark } from '../practice/comprun.ts'
import { create } from 'zustand'
import { audio, useAudioStore } from './audio.ts'
import { useCalibrationStore } from './calibration.ts'
import {
  groove,
  grooveOf,
  runItem,
  shownGroove,
  shownRhythm,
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
  /** The finished run's rating, its count of the marks, one suggestion (the ramp's line after it)
   *  and each miss in words (P3-T16). */
  result: {
    rating: Grade
    count: string
    text: string
    /** The suggestion alone, without the ramp's line (Today says it, P7-T2). */
    verdict: string
    misses: string[]
  } | null
  /** Runs logged this visit: bumped once each attempt is saved, so a due list can re-read. */
  saved: number
}

export const useCompRunStore = create<CompRunState>(() => ({
  running: false,
  marks: [],
  result: null,
  saved: 0,
}))

const set = useCompRunStore.setState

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
    hint: g.wheels,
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
  r.hint = Math.max(r.hint, useGrooveStore.getState().wheels)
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
  const result = runResult(
    scores,
    symbols,
    names,
    r.hint,
    r.ramp && r.header.bpm < base.tempo,
    bass,
    base,
  )
  const step = r.ramp ? rampStep(base.tempo, r.header.bpm, result.pass) : null
  set({
    running: false,
    marks: scores.map((s, i) => markOf(s, bass?.[i])),
    result: {
      rating: result.rating,
      count: result.count,
      text: [result.text, step?.text].filter(Boolean).join(' '),
      verdict: result.text,
      misses: result.misses,
    },
  })
  // the player has already let go of the run's events, so the tempo can change now
  if (step) groove.setBpm(step.bpm)
  // on demand: state/items.ts loads the FSRS scheduler, which the app doesn't need at start
  import('./items.ts')
    .then((m) => m.recordAttempt(r.item, result.rating, result.attempt))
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
  /** The run's transport start, performance ms, while one plays (e2e times its input from it). */
  origin: () => run?.origin ?? null,
}

useGrooveStore.subscribe((s, prev) => {
  if (s.playing && !prev.playing && s.prog !== null) begin()
  else if (!s.playing && prev.playing) end()
  // a new choice clears the last run's marks and result
  else if (
    !s.playing &&
    (s.prog !== prev.prog ||
      s.rhythm !== prev.rhythm ||
      s.twoHand !== prev.twoHand ||
      s.tonic !== prev.tonic ||
      s.grooveId !== prev.grooveId)
  )
    set({ marks: [], result: null })
})

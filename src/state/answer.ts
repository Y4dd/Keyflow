// Answer the groove's run (P12-T2), started and ended by src/state/takes.ts's exercise run: the
// calls play on the ear prompts' sound (engine.playCue), timed from the run's transport start as
// a lick's Listen is, never through the input bus, so the keys stay dark and the take holds only
// your answers. Each gap is graded half a beat after it ends (src/practice/answer.ts), and its
// line names the call. The store changes once an answer, never per note.

import { create } from 'zustand'
import { heard } from '../analysis/stats.ts'
import type { Take } from '../analysis/take.ts'
import { BEATS_PER_BAR, PPQ } from '../grooves/groove.ts'
import { inputBus } from '../input/bus.ts'
import { noteNames } from '../music/spelling.ts'
import { phraseLength, type Tried } from '../practice/ear/phrase.ts'
import {
  ANSWER_ITEM,
  answerCalls,
  answerLine,
  answerOf,
  CALL_TRIES,
  callShape,
  inGap,
  type Answer,
  type Call,
  type CallTry,
} from '../practice/answer.ts'
import { loadReviewLogs } from '../storage/db.ts'
import { audio } from './audio.ts'
import { playTick, shownGroove } from './groove.ts'

interface AnswerState {
  /** The line after the last answer, naming its call: null before the first gap, '' from each gap's
   *  start until its answer is graded, since it would read as the notes to play now (P14-T7). */
  line: string | null
  /** shortcut: P12-T2's audition of the call's sound and length (CALL_TRIES). */
  callTry: CallTry['id']
}

export const useAnswerStore = create<AnswerState>(() => ({ line: null, callTry: 'ep-1' }))
const set = useAnswerStore.setState

const tryOf = () => CALL_TRIES.find((t) => t.id === useAnswerStore.getState().callTry)!

/** The answers logged so far (practice logs beside each run's rating): the call's length. */
let answered: Tried[] = []

let run: {
  origin: number
  calls: Call[]
  answers: Answer[]
  /** Presses as heard, ms from the transport's start (count-in included). */
  presses: { note: number; at: number }[]
  /** The run's first bar (after the count-in), ms from the transport's start; and a beat. */
  start: number
  beat: number
  tonic: number
  names: string[]
  timers: number[]
  stopCue: () => void
  unsubscribe: () => void
} | null = null

/** Grades call `k` from the presses in its gap, give or take half a beat. */
function grade(k: number) {
  const r = run
  if (!r || r.answers[k]) return
  const [from, to] = r.calls[k]!.gap.map((b) => r.start + b * r.beat)
  const presses = r.presses.filter((p) => p.at >= from! - r.beat / 2 && p.at < to! + r.beat / 2)
  const a = answerOf(
    r.calls[k]!.notes,
    presses.map((p) => p.note),
    r.tonic,
    r.names,
  )
  r.answers[k] = a
  set({ line: answerLine(a) })
}

export const answer = {
  /** Loads the answers logged so far and the call's sound, as the exercise is picked. */
  prepare() {
    loadReviewLogs(ANSWER_ITEM)
      .then((logs) => (answered = logs.filter((l) => l.repeat && !l.run)))
      .catch(() => {}) // storage unavailable: calls start at their shortest
    void audio.engine()?.loadCue(tryOf().sound)
  },

  /** Plays the run's calls from `origin` (performance ms, the transport's start), `bars` long. */
  start(
    origin: number,
    header: Pick<Take, 'offsetMs' | 'leadMs' | 'offsetLeadMs' | 'bpm'>,
    bars: number,
  ) {
    answer.finish()
    const engine = audio.engine()
    if (!engine) return
    const g = shownGroove()
    const t = tryOf()
    const n = phraseLength(answered)
    const calls = answerCalls({
      runBars: bars,
      callBars: t.bars,
      n,
      tonic: g.key.tonic,
      mode: g.key.mode,
    })
    const beat = 60_000 / header.bpm
    const start = BEATS_PER_BAR * beat // the count-in's bar
    const from = (origin + start - performance.now()) / 1000
    const { step } = callShape(n, t.bars)
    const notes = calls.flatMap((c) =>
      c.notes.map((note, i) => ({
        note,
        at: from + (c.at[i]! * beat) / 1000,
        dur: Math.min(step * beat * 0.9, 600) / 1000,
        velocity: 0.8,
      })),
    )
    const presses: { note: number; at: number }[] = []
    run = {
      origin,
      calls,
      answers: [],
      presses,
      start,
      beat,
      tonic: g.key.tonic,
      names: noteNames(g.key, 'major'),
      timers: calls.flatMap((c, k) => [
        window.setTimeout(
          () => set({ line: '' }),
          origin + start + c.gap[0] * beat - performance.now(),
        ),
        window.setTimeout(
          () => grade(k),
          origin + start + (c.gap[1] + 0.5) * beat - performance.now(),
        ),
      ]),
      stopCue: engine.playCue(notes, t.sound),
      unsubscribe: inputBus.subscribe((e) => {
        if (e.kind === 'noteOn') presses.push({ note: e.note, at: heard(header, e.time - origin) })
      }),
    }
    set({ line: null })
  },

  /**
   * Ends the run: the calls stop, and each call whose gap has begun is graded on what was played.
   * Returns the answers in order.
   * shortcut: a run's end fires a look-ahead before its last bar is heard, so the last gap loses
   * its half-beat grace and its last ~0.1 s; keep listening to the heard end if late last answers
   * are marked wrong at the stand (P12-T2's manual step 1).
   */
  finish(): Answer[] {
    const r = run
    if (!r) return []
    r.timers.forEach(clearTimeout)
    r.stopCue()
    r.unsubscribe()
    const begun = performance.now() - r.origin - r.start
    r.calls.forEach((c, k) => c.gap[0] * r.beat <= begun && grade(k))
    run = null
    return r.answers.filter(Boolean)
  },

  /** Whether it's your turn now, by the groove's own clock: read each frame (P14-T7). */
  yours: () => run !== null && inGap(run.calls, (playTick() ?? -1) / PPQ),

  /** Dev tools: the run's calls, and its first bar in performance ms; null with none. */
  calls: (): Call[] | null => run?.calls ?? null,
}

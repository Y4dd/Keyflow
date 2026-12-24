// Answer the groove (P12-T2): call and response inside a groove, an opt-in exercise in Jam and an
// early learner's second Apply in Today. Over the exercise's run (its bars after the count-in) the
// groove plays a call of a few notes from the key's pentatonic, on the prompt sound, then leaves
// the same length of gap for you to play it back, keys dark; then the next call. Each answer is
// matched as an ear phrase is (phraseMatcher, any octave), and its degrees are named after it.
// The run is rated once on `solo:answer`; each answer is logged as practice beside it, and the
// call's note count is phraseLength over those answers. Pure: no DOM, no Tone, no React.
// shortcut: the count adapts between runs, not within one; adapt per call if runs feel stuck.
// shortcut: pitch only, as the ear phrases: the call's rhythm isn't asked back.

import type { Grade } from 'ts-fsrs'
import { BEATS_PER_BAR } from '../grooves/groove.ts'
import { pc } from '../music/harmony.ts'
import { MINOR_PENTATONIC, phraseMatcher, phraseOf } from './ear/phrase.ts'
import { degreeLabel } from './ear/shell.ts'
import { helpLine } from './blockStep.ts'
import { RATING } from './grading.ts'
import type { AttemptResult } from './items.ts'

/** The exercise's item: its run rated, its answers logged as practice beside it. */
export const ANSWER_ITEM = 'solo:answer'

const MAJOR_PENTATONIC: readonly number[] = [0, 2, 4, 7, 9]

/**
 * shortcut: P12-T2's audition of the call's sound and length (the taste step); the one picked
 * stays and the rest go.
 */
export const CALL_TRIES = [
  { id: 'ep-1', name: 'EP Keys, 1-bar calls', sound: 'ep-keys', bars: 1 },
  { id: 'ep-2', name: 'EP Keys, 2-bar calls', sound: 'ep-keys', bars: 2 },
  { id: 'piano-1', name: 'Grand Piano, 1-bar calls', sound: 'grand-piano', bars: 1 },
] as const
export type CallTry = (typeof CALL_TRIES)[number]

/** A call of `n` notes in `bars` (or as many as its notes need), a beat or two apart. */
export function callShape(n: number, bars: number): { bars: number; step: number } {
  const b = Math.max(bars, Math.ceil(n / BEATS_PER_BAR))
  return { bars: b, step: Math.min(2, Math.floor((b * BEATS_PER_BAR) / n)) }
}

export interface Call {
  /** The call's pitches, around middle C in the key. */
  notes: number[]
  /** Each note's onset, in beats from the run's first bar (after the count-in). */
  at: number[]
  /** The answer's gap, [from, to) in beats from the run's first bar: as long as the call. */
  gap: [number, number]
}

/** Every call of a run: call, gap, call, gap… to the run's end, each its own phrase. */
export function answerCalls(o: {
  runBars: number
  callBars: number
  n: number
  tonic: number
  mode: 'major' | 'minor'
}): Call[] {
  const { bars, step } = callShape(o.n, o.callBars)
  const pool = o.mode === 'minor' ? MINOR_PENTATONIC : MAJOR_PENTATONIC
  const span = bars * BEATS_PER_BAR
  return Array.from({ length: Math.floor(o.runBars / (2 * bars)) }, (_, k) => ({
    notes: phraseOf(pool, 60 + o.tonic, o.n),
    at: Array.from({ length: o.n }, (_, i) => 2 * k * span + i * step),
    gap: [(2 * k + 1) * span, (2 * k + 2) * span] as [number, number],
  }))
}

/** Whether `beat` (from the run's first bar) is in a call's gap: your turn, not the groove's (P14-T7). */
export const inGap = (calls: readonly Pick<Call, 'gap'>[], beat: number): boolean =>
  calls.some(({ gap: [from, to] }) => beat >= from && beat < to)

export interface Answer {
  right: boolean
  /** Misses before it came right, or before the gap ended. */
  slips: number
  /** The first wrong note played, as its degree in the key, or null. */
  wrong: string | null
  /** The call's degrees, named after the answer. */
  degrees: string[]
}

/** Matches the notes pressed in a call's gap against the call, in the key on `tonic`. */
export function answerOf(
  notes: readonly number[],
  presses: readonly number[],
  tonic: number,
  names: readonly string[],
): Answer {
  const degree = (m: number) => degreeLabel(pc(m - tonic))
  const match = phraseMatcher(notes, degree, names)
  let slips = 0
  let wrong: string | null = null
  let right = false
  for (const p of presses) {
    const r = match(p)
    if (r === 'right') {
      right = true
      break
    }
    // the right note an octave out is a slip, but no wrong note to name
    if (r) [slips, wrong] = [slips + 1, wrong ?? (r.played === null ? null : degree(p))]
  }
  return { right, slips, wrong, degrees: notes.map(degree) }
}

/** An answer's grade: right first time is Good, right after a slip Hard, unfinished Again. */
export const answerGrade = (a: Answer): Grade =>
  !a.right ? RATING.again : a.slips ? RATING.hard : RATING.good

/** The line after an answer: the call's degrees in order, and the first wrong note as a degree. */
export function answerLine(a: Answer): string {
  const call = a.degrees.join(', ').replace(/, ([^,]+)$/, ', then $1')
  if (a.right) return a.slips ? `Right after a slip: ${call}.` : `Right: ${call}.`
  return `It was ${call}.${a.wrong === null ? '' : ` You played ${a.wrong}.`}`
}

/**
 * The run's rating, its log entry and its line: Good with every call played back clean, Again
 * with under half played back, else Hard; help on the keys during the run (`hintLevel`, P12-T1)
 * holds it at Hard, as an exercise's does.
 */
export function answerRun(
  answers: readonly Pick<Answer, 'right' | 'slips'>[],
  hintLevel: number,
  repeat = false,
): { rating: Grade; met: boolean; attempt: AttemptResult; text: string } {
  const right = answers.filter((a) => a.right).length
  const unhelped: Grade =
    right * 2 < answers.length
      ? RATING.again
      : answers.every((a) => a.right && !a.slips)
        ? RATING.good
        : RATING.hard
  const capped = hintLevel > 0 && unhelped > RATING.hard
  const rating = capped ? RATING.hard : unhelped
  const count = `${right} of ${answers.length} calls played back.`
  return {
    rating,
    met: rating > RATING.again,
    attempt: {
      ms: null,
      hintLevel,
      wrongNotes: answers.reduce((s, a) => s + a.slips, 0),
    },
    text: capped ? `${count} ${helpLine(repeat)}` : count,
  }
}

// The drill being answered (P2-T3) and its grading (P2-T4). Listens to the input bus after the
// audio engine: notes are judged by the pure attempt in src/practice/drills.ts, and the store
// changes only when the feedback line, the hint or the done state does, never per note otherwise.
// A finished or abandoned attempt is rated (src/practice/grading.ts) and recorded once.
// Once right, a drill moves on (P2-T19) by Enter, a pedal tap, or, in a session, by itself a beat
// after every key is up. While Practice is hidden it pauses: the store reads as closed, so the
// keyboard and the readout behave as with no drill, and its clock stops until it resumes.

import type { Grade } from 'ts-fsrs'
import { create } from 'zustand'
import { createHeldNotes } from '../analysis/recognize.ts'
import type { InputEvent } from '../input/types.ts'
import {
  createAttempt,
  liftOver,
  type Attempt,
  type AttemptState,
  type Drill,
} from '../practice/drills.ts'
import {
  GRADING,
  hintDelays,
  hintsFor,
  rate,
  RATING,
  targetOf,
  type Hint,
} from '../practice/grading.ts'
import type { CueNote } from '../practice/ear/shell.ts'
import type { Mark } from '../practice/why.ts'
import { whyMarks, type Asked } from '../practice/whyKeys.ts'
import { loadItem } from '../storage/db.ts'
import { useAudioStore } from './audio.ts'
import { ear } from './ear.ts'

export interface DrillState {
  /** The drill on screen, or null when no drill type is chosen. */
  drill: Drill | null
  done: boolean
  /** Milliseconds to the right answer, once done. */
  ms: number | null
  /** One line about the last try, a chord drill's one action (once done, a tip), or null. */
  say: string | null
  /** Under it, what a chord drill's last try played ("You played D minor."), or null (P4-T18). */
  played: string | null
  /** The keys the action plays, marked on the keyboard until a hint step or the answer. */
  fix: Mark[] | null
  /** Once right after a named miss: the two chords and the rule, while they sound in turn. */
  why: string | null
  /** The why's chord sounding, its keys marked; the asked one's stay until Next (P4-T22). */
  whyKeys: Mark[] | null
  /** The hint step showing, or null. */
  hint: Hint | null
  /** A hint was shown for this drill (stays true after the hint clears on the answer). */
  helped: boolean
  /** The rating recorded for this drill, once it's done or given up. Never shown (P2-T19). */
  rating: Grade | null
  /** Asked again unaided after the answer was shown (step 3); this answer isn't recorded. */
  retry: boolean
  /** P11-T4: a new chord or scale's repeat asks for the names aloud, in the hint line's place. */
  cue: string | null
  /** A session's repeat of an item tried earlier in it (P11-T2), said on the stage (P11-T6). */
  repeat: boolean
}

/** The beat between a right answer and a session's next drill, in ms (the user's pick, P2-T39). */
const BEAT_MS = 1000
/**
 * The beat after a right answer that shows the why (P4-T18): the two chords sound (about 2.5 s)
 * and the rule is read from the stand. Enter or a pedal tap still moves on at once.
 * shortcut: 8 s is a guess at reading 30 words from the stand; tune it from the user's check.
 */
const WHY_MS = 8000

/**
 * A pedal pressed after the answer and lifted within this long, with every key up by the lift,
 * means Next. Judged at the lift, since a foot often lands before the last finger lifts (P2-T33).
 * shortcut: 600 ms is a guess (no real taps recorded); tune it from a dev-inspector fixture.
 */
const TAP_MS = 600

const CLOSED = {
  drill: null,
  done: false,
  ms: null,
  say: null,
  played: null,
  fix: null,
  why: null,
  whyKeys: null,
  hint: null,
  helped: false,
  rating: null,
  retry: false,
  cue: null,
  repeat: false,
}

export const useDrillStore = create<DrillState>(() => ({ ...CLOSED }))

// Tracked from load, so a drill knows which keys were already down when it started.
const held = createHeldNotes(() => useAudioStore.getState().expression.pedalMode)
let attempt: Attempt | null = null
let run = 0 // the drill a pending stability load belongs to
let ladder: Hint[] = []
let next = 0 // the ladder step the timer shows next
let stability: number | null = null // null until the item's card is loaded
let timer = 0
let tried = false // a key went down since the prompt
let graded = false
let wrong = 0
// the attempt's last line and marks: the store's can be a retry's own, which stays until the
// attempt speaks
let said: string | null = null
// the why of an attempt answered with the answer shown, for its unaided retry (step 3)
let carried: AttemptState['why'] = null
// a miss marked the key to play (P4-T18): help like a hint's, so the rating is at most Hard
let marked = false
// the why's two chords, waiting for every key to come up so they don't sound over the answer,
// and their keys, marked in turn as each sounds (P4-T22)
let cue: CueNote[] | null = null
let cueKeys: readonly [heard: Mark[], right: Mark[]] | null = null
let cueTimer = 0
/** When the why's second chord, the one asked, sounds after the first, s. */
const RIGHT_AT = 1.25
// after a right answer: the session's next drill; null for a one-off from Learn
let onNext: (() => void) | null = null
// a drill opened to try it (route.ts's #try=): graded on screen, recorded nowhere
let dry = false
// a session's repeat of an item tried earlier in it (P11-T2): logged as practice, no card moved
let repeat = false
// a session's new chord or scale (P11-T4): its repeats and its unaided retry ask for the names aloud
let sayNames = false
// whether a try rated so brings the item back in its session (P11-T6); none outside a session
let comesBack: ((rating: Grade) => boolean) | undefined
let advance = 0 // the beat's timer
let tapAt: number | null = null // when the pedal went down, once the answer was right
// while Practice is hidden: the store as it was, and since when
let paused: DrillState | null = null
let pausedAt = 0

/** Waits for the next hint step, counting the stall from now. */
function schedule() {
  clearTimeout(timer)
  if (paused || graded || stability === null || next >= ladder.length) return
  const delays = hintDelays(stability, GRADING.pacing.steady, ladder.length) // the P2-T4 pick
  // an ear prompt's wait starts once its question has sounded; a groove to hunt home in (P4-T5)
  // gives the hunt its whole target first, so an unaided answer in time can still be Good
  const drill = useDrillStore.getState().drill
  const ask = drill?.kind === 'ear' ? drill.askAt * 1000 : 0
  const loop = drill?.kind === 'ear' && drill.loop ? Math.max(0, drill.targetMs - delays[0]!) : 0
  const cue = next === 0 ? ask + loop : 0
  timer = window.setTimeout(() => {
    // the newest help shows: a hint step takes the place of a miss's lines and marked keys, so
    // feedback never stacks past two lines (learning-design.md checklist, rule 4)
    useDrillStore.setState({
      hint: ladder[next++]!,
      helped: true,
      say: null,
      played: null,
      fix: null,
    })
    // the attempt's too, or its next quiet event would write the old miss back over the hint;
    // the same miss played again still brings it back
    attempt?.clearSay()
    said = null
    schedule()
  }, delays[next]! + cue)
}

/** In a session, once right and with every key up, the next drill comes after a beat. */
function arm() {
  clearTimeout(advance)
  const s = useDrillStore.getState()
  if (!onNext || !s.done || paused || held.notes().length) return
  advance = window.setTimeout(drills.next, s.why ? WHY_MS : BEAT_MS)
}

/** Rates the attempt and records it (FSRS card and log) in the background. */
function grade(drill: Drill, a: AttemptState): Grade {
  graded = true
  clearTimeout(timer)
  const result = {
    ms: a.done ? a.ms : null,
    hintLevel: (paused ?? useDrillStore.getState()).hint?.level ?? 0, // paused: the store is closed
    wrongNotes: a.wrongNotes,
  }
  // the held notes and one marked key are the answer: no better than a hint (the P4-T18 review)
  const rating = Math.min(
    rate({ done: a.done, ...result }, targetOf(drill)),
    marked ? RATING.hard : RATING.easy,
  ) as Grade
  // on demand: state/items.ts loads the FSRS scheduler, which the app doesn't need at start
  // read now: on a skip the next drill starts, setting its own mode, before the import resolves
  const record = repeat ? 'recordRepeat' : 'recordAttempt'
  if (!dry)
    import('./items.ts')
      .then(async (m) => {
        await m[record](drill.item, rating, result)
      })
      .catch((err: unknown) => console.error('Keyflow: could not save the attempt', err))
  return rating
}

/** Records an attempt left unanswered (paused or not), once something was tried or a hint shown. */
function giveUp() {
  const { drill, done, retry, hint } = paused ?? useDrillStore.getState()
  if (!drill || !attempt || graded || done || retry || (!tried && !hint)) return
  const rating = grade(drill, attempt.state())
  if (!paused) useDrillStore.setState({ rating })
}

/** Ends what the drill showing had running, recording it if it was left unanswered. */
function end() {
  giveUp()
  clearTimeout(timer)
  clearTimeout(advance)
  clearTimeout(cueTimer)
  ear.stop()
  run++
  paused = null
  tapAt = null
}

export const drills = {
  /** The input-bus listener, subscribed in main.tsx after the audio engine's. */
  handle(e: InputEvent) {
    held.apply(e)
    if (!attempt || paused || e.kind === 'bend') return
    const s = useDrillStore.getState()
    if (s.done) {
      // input after the answer changes nothing, but a quick pedal tap moves on
      if (e.kind === 'noteOn') tapAt = null // a note played under the pedal isn't a tap
      if (e.kind === 'pedal') {
        // after the lift, held notes are only keys down: the pedal no longer sustains any
        if (e.down) tapAt = e.time
        else if (tapAt !== null && e.time - tapAt <= TAP_MS && !held.notes().length)
          return drills.next()
      }
      sound()
      return arm() // a key down holds the beat; all up starts it again
    }
    attempt.apply(e, held.notes())
    const a = attempt.state()
    const drill = s.drill!
    if (a.tried) tried = true
    // a scale run going right isn't a stall
    if (!a.done && drill.kind === 'scale' && e.kind === 'noteOn' && a.wrongNotes === wrong)
      schedule()
    wrong = a.wrongNotes
    if (a.done) {
      if (s.retry) {
        const why = a.why ?? carried
        // in a session, only while it has tries left (P11-T6); a one-off's card brings it back
        const back = !comesBack || (s.rating !== null && comesBack(s.rating))
        useDrillStore.setState({
          done: true,
          ms: a.ms,
          say: back ? 'It comes back soon.' : null,
          ...after(why),
        })
        return arm()
      }
      const rating = grade(drill, a)
      if (s.hint?.level === 3) {
        // the answer was shown: ask for it once more, unaided (learning-design.md, step 3)
        carried = a.why
        attempt = createAttempt(drill, performance.now())
        wrong = 0
        said = null
        return useDrillStore.setState({
          hint: null,
          rating,
          retry: true,
          say: sayNames
            ? 'Right. Play it again, saying the names.'
            : 'Right. Now once more, on your own.',
          played: null,
          fix: null,
        })
      }
      const target = targetOf(drill)
      // the time itself, not the rating: a marked key caps a quick answer at Hard too (P4-T21)
      const slow = !s.hint && (a.ms ?? 0) > target.ms
      useDrillStore.setState({
        done: true,
        ms: a.ms,
        hint: null,
        rating,
        ...after(a.why),
        // an ear drill shows its tries too: P4-T5's hunt is scored on them
        say:
          [
            drill.kind === 'ear' && (a.wrongNotes ? `${a.wrongNotes + 1} tries.` : 'First try.'),
            slow && `Aim for under ${(target.ms / 1000).toFixed(1)} s.`,
            // right, but helped or slow: it's back later for a try on your own (P11-T6)
            comesBack?.(rating) && 'It comes back soon.',
          ]
            .filter(Boolean)
            .join(' ') || null,
      })
      return arm()
    }
    // the same line with its keys an octave away is new too
    const line =
      a.say === null ? null : `${a.say} ${a.played} ${a.keys.map((k) => k.note).join(' ')}`
    if (line === said) return
    said = line
    if (a.keys.length) marked = true
    useDrillStore.setState({ say: a.say, played: a.played, fix: a.keys.length ? a.keys : null })
  },
  /**
   * Shows a drill and starts timing it now; the one before, if left unanswered, is recorded.
   * `next` follows it once right (a session's next drill, which also comes by itself); without
   * one the drill is a one-off from Learn, and Next goes back there. `'try'`: its attempts
   * change no schedule and no log (a manual check's #try= link). `repeat`: a session's later try
   * at an item (P11-T2), logged as practice with no change to its schedule. `isNew`: the session's
   * new item, whose repeats and retry, if a chord or scale, ask for the names aloud (P11-T4).
   * `back`: whether a try rated so brings it back in the session, said with a right answer (P11-T6).
   */
  start(
    drill: Drill,
    next: (() => void) | null = null,
    mode: 'rate' | 'try' | 'repeat' = 'rate',
    { isNew = false, back }: { isNew?: boolean; back?: (rating: Grade) => boolean } = {},
  ) {
    end()
    const r = run
    onNext = next
    dry = mode === 'try'
    repeat = mode === 'repeat'
    comesBack = back
    // the production effect works by distinctiveness, so new material only, never a known review
    sayNames = isNew && ['chord', 'build', 'chordInKey', 'scale'].includes(drill.kind)
    // an ear drill is timed from its question (P4-T4)
    attempt = createAttempt(
      drill,
      performance.now() + (drill.kind === 'ear' ? drill.askAt * 1000 : 0),
    )
    if (drill.kind === 'ear') prompt(drill, 'start')
    // drawn above the split so the main sound plays them; one lift for the whole ladder keeps
    // the anchor and the shape in the same octave
    const { split, splitNote } = useAudioStore.getState().layout
    const hints = hintsFor(drill)
    const lowest = Math.min(...hints.flatMap((h) => h.keys.map((k) => k.note)))
    const lift = split ? liftOver(lowest, splitNote) : 0
    ladder = hints.map((h) => ({
      ...h,
      keys: h.keys.map((k) => ({ ...k, note: k.note + lift })),
      ruler: h.ruler && { ...h.ruler, from: h.ruler.from + lift },
    }))
    restart()
    useDrillStore.setState({
      ...CLOSED,
      drill,
      // no names: on a graded try they'd give the answer away
      cue: repeat && sayNames ? 'Say the names as you play.' : null,
      repeat,
    })
    loadItem(drill.item)
      .catch(() => undefined) // database unavailable: hints at a new item's pace
      .then((item) => {
        if (r !== run) return
        stability = item?.card.stability ?? 0
        schedule()
      })
  },
  /**
   * The drill showing, rated now if it was left unanswered after a try or a hint (as moving on
   * would), and its rating: null when nothing was tried. A session reads it on Next (P11-T2).
   */
  settle(): Grade | null {
    giveUp()
    return useDrillStore.getState().rating
  },
  /** Next or Skip: the session's next drill, or back to Learn for a one-off. */
  next() {
    clearTimeout(advance)
    if (onNext) return onNext()
    drills.stop()
    location.hash = '#/learn'
  },
  stop() {
    end()
    attempt = null
    onNext = null
    useDrillStore.setState(CLOSED)
  },
  /** Hear it again: an ear drill's prompt from the top; the clock keeps running (its cost). */
  replay() {
    const { drill } = useDrillStore.getState()
    if (drill?.kind === 'ear' && !paused) prompt(drill, 'replay')
  },
  /** Practice is hidden: the drill waits, ungraded and untimed, and the store reads as closed. */
  pause() {
    const s = useDrillStore.getState()
    if (paused || !s.drill) return
    clearTimeout(timer)
    clearTimeout(advance)
    clearTimeout(cueTimer)
    ear.stop()
    paused = s
    pausedAt = performance.now()
    useDrillStore.setState(CLOSED)
  },
  /** Practice is back: the paused drill carries on where it was. False if none was paused. */
  resume(): boolean {
    if (!paused) return false
    attempt!.pauseFor(performance.now() - pausedAt)
    tapAt = null
    if (paused.drill?.kind === 'ear' && !paused.done) prompt(paused.drill, 'resume')
    // a why left mid-chord (or before its chords) comes back on the asked chord's keys
    useDrillStore.setState(paused.why ? { ...paused, whyKeys: cueKeys?.[1] ?? null } : paused)
    paused = null
    schedule() // the hint's wait starts over
    arm()
    return true
  },
}

/**
 * Plays an ear drill's prompt. Keys before its question don't count, and none of the wait to it is
 * timed: on a start, how late it began (the engine, the context or the piano loading); back from a
 * pause, all of it; on Hear it again, only the piano loading (the prompt itself is the learner's
 * own choice). The first hint waits again.
 */
function prompt(drill: Drill & { kind: 'ear' }, why: 'start' | 'resume' | 'replay') {
  const r = run
  void ear.play(drill).then((late) => {
    if (r !== run || !attempt) return
    const ask = drill.askAt * 1000
    const untimed = why === 'resume' ? late + ask : late
    if (untimed > 0) attempt.pauseFor(untimed)
    attempt.hush(performance.now() + ask)
    if (next === 0) schedule()
  })
}

/**
 * The store once right (P4-T18): the action's marks and line go, and after a named miss the why
 * shows while its two chords sound in turn on the prompt piano, the one played then the one asked,
 * each as held.
 */
function after(why: AttemptState['why']): Partial<DrillState> {
  if (why) {
    const chord = (notes: number[], at: number) =>
      notes.map((note) => ({ note, at, dur: 1, velocity: 0.7 }))
    cue = [...chord(why.heard, 0), ...chord(why.right, RIGHT_AT)]
    // only chord drills have a why, and they carry the root and degrees the marks read
    cueKeys = whyMarks(useDrillStore.getState().drill as Asked, why.heard, why.right)
    sound()
  }
  // with sound off the chords can't play, so the asked one's keys show at once
  const silent = why && useAudioStore.getState().status !== 'running'
  return { played: null, fix: null, why: why?.line ?? null, whyKeys: silent ? cueKeys![1] : null }
}

/**
 * The why's chords, once every key (and the pedal's notes) are up, so they sound on their own.
 * shortcut: ear.play stops a groove left playing from Jam, as an ear prompt does; let chord drills'
 * cue play over it if anyone drills with a groove running.
 */
function sound() {
  if (!cue || paused || held.notes().length) return
  const [heard, right] = cueKeys!
  const r = run
  // marked as each sounds: the prompt resolves as it starts, never if Next or leaving stopped it
  void ear.play({ cue }).then(() => {
    if (r !== run) return
    useDrillStore.setState({ whyKeys: heard })
    cueTimer = window.setTimeout(() => useDrillStore.setState({ whyKeys: right }), RIGHT_AT * 1000)
  })
  cue = null
}

/** A new attempt's counters. */
function restart() {
  carried = null
  marked = false
  cue = null
  cueKeys = null
  next = 0
  stability = null
  tried = false
  graded = false
  wrong = 0
  said = null
}

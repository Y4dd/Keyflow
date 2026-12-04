// Recording, replaying and listing takes (P1-T7). Record plays the groove from the top and
// collects the input bus into a take (src/analysis/take.ts) until the groove stops, by Stop, by
// ending (Loop off) or by sound stopping; then the take is saved. Replay puts the groove on the
// take's groove, key, tempo and scale, plays it, and sends the take's events back through a
// simulated source from the replay's own transport start, so they reach the engine (and the
// canvas keyboard) like live input. The store changes on record, replay and stop, never per note.
//
// shortcut: replay plays through the sounds, split, pedal mode and bend amount set now, not the
// ones recorded with; store them in the take if replays should sound as recorded.
//
// A soloing exercise (P4-T2) chosen here makes Record its run: the groove plays its chords once to
// the exercise's bars after a count-in (groove.ts's `solo`), the take is saved as any other, and
// a run that played to its end is checked (src/practice/exercises.ts), its verdict and one tip
// shown in place of the take's suggestion, and rated on its `solo:` item. A run stopped early
// (Save take, Stop, leaving sound) is kept as a take, unrated, as a comping run is.
// shortcut: the verdict lives for this visit only, as the take doesn't store its exercise; store
// it in the take (with a TAKE_FORMAT migration) if reopening a take should show it.
// shortcut: replay events fire on window timers, so they can land a few ms off the groove's
// audio-clock schedule (a manual check listens for it); schedule them on the audio clock if it's
// audible.

import { create } from 'zustand'
import { rightHand } from '../analysis/comping.ts'
import { analyzeSolo } from '../analysis/solo.ts'
import { createTakeRecorder, TAKE_FORMAT, type Take } from '../analysis/take.ts'
import { contextToPerfMs } from '../audio/latency.ts'
import { BEATS_PER_BAR, transpose } from '../grooves/groove.ts'
import { GROOVES } from '../grooves/library.ts'
import { inputBus } from '../input/bus.ts'
import { createSimPlayer } from '../input/sim/player.ts'
import { deleteTake, loadTakes, saveTake, type StoredTake } from '../storage/db.ts'
import {
  checkExercise,
  exerciseGroove,
  exerciseItem,
  exerciseResult,
  type ExerciseId,
} from '../practice/exercises.ts'
import { audio, useAudioStore } from './audio.ts'
import { useCalibrationStore } from './calibration.ts'
import { groove, grooveOf, useGrooveStore } from './groove.ts'

/** How many takes the list shows, newest first. */
export const TAKE_LIST_LIMIT = 20

export interface TakesState {
  /** The groove is playing and your input is going into a take. */
  recording: boolean
  /** The take replaying, by id. */
  replaying: number | null
  takes: StoredTake[]
  /** The take the piano roll shows. */
  selected: number | null
  /** What went wrong saving or reading takes, as one next step. */
  error: string | null
  /** The soloing exercise Record runs (P4-T2), or null for a free take. */
  exercise: ExerciseId | null
  /** The last exercise run's verdict, on the take it made. */
  result: { take: number; exercise: ExerciseId; met: boolean; text: string } | null
  /** Exercise runs logged this visit: bumped once each is saved, so a due list can re-read. */
  saved: number
}

export const useTakesStore = create<TakesState>(() => ({
  recording: false,
  replaying: null,
  takes: [],
  selected: null,
  error: null,
  exercise: null,
  result: null,
  saved: 0,
}))

const set = useTakesStore.setState
const get = useTakesStore.getState

let recording: {
  recorder: ReturnType<typeof createTakeRecorder>
  header: Omit<Take, 'events' | 'lengthMs' | 'createdAt'>
  unsubscribe: () => void
  /** An exercise's run: which, its bars, and the split point it started with (null: none). */
  run: { exercise: ExerciseId; origin: number; bars: number; split: number | null } | null
} | null = null

const replayer = createSimPlayer(
  {
    now: () => performance.now(),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
  },
  inputBus.emit,
)
let replayEnd = 0
// The Loop setting before a replay, which turns it on so the groove outlasts the take.
let loopBefore: boolean | null = null

/** A take can replay only over a groove the app still has. */
export const canReplay = (take: Take) => GROOVES.some((g) => g.id === take.grooveId)

/**
 * Starts the groove from the top: the transport start in performance ms, with the clock
 * mapping's output-timestamp lead, or null when it didn't start.
 */
function playFromTop(): { origin: number; lead: number | null } | null {
  const engine = audio.engine()
  const start = groove.play()
  if (!engine || start === null) return null
  const clock = engine.clock()
  return { origin: contextToPerfMs(clock, start), lead: clock.outputTimestampLeadMs }
}

// shortcut: a take is saved only when the groove stops, so a reload or closed tab mid-take loses
// it; save on visibilitychange (hidden) if lost takes are reported.
async function finishRecording() {
  const r = recording
  if (!r) return
  recording = null
  r.unsubscribe()
  set({ recording: false })
  if (r.run) useGrooveStore.setState({ solo: false })
  const run = r.run && groove.endedByItself() ? r.run : null
  // the player ends a look-ahead before the last bar is heard: a run's take runs to its end
  const endMs = run ? ((run.bars + 1) * BEATS_PER_BAR * 60_000) / r.header.bpm : 0
  const end = Math.max(performance.now(), (run?.origin ?? 0) + endMs)
  const { events, lengthMs } = r.recorder.finish(end)
  if (events.length === 0) return // nothing played: no take
  const take: Take = { ...r.header, createdAt: Date.now(), lengthMs, events }
  let id: number
  try {
    id = await saveTake(take)
  } catch {
    // Kept for this visit, so it can still be replayed and exported.
    id = -Date.now()
    set({
      error:
        'This take couldn’t be saved in the browser, so it goes when you reload. Export it as .mid to keep it.',
    })
  }
  set((s) => ({ takes: [{ ...take, id }, ...s.takes].slice(0, TAKE_LIST_LIMIT), selected: id }))
  if (run) rate(take, id, run)
}

/** Checks an exercise run's take, shows the verdict and logs the rating on its item. */
function rate(take: Take, id: number, run: NonNullable<NonNullable<typeof recording>['run']>) {
  const own = grooveOf(take.grooveId)
  const shown = transpose(own, take.tonic - own.key.tonic)
  const played = run.split === null ? take : rightHand(take, run.split)
  const check = checkExercise(run.exercise, analyzeSolo(played, shown), {
    groove: shown,
    scale: take.scale,
    bars: run.bars,
  })
  set({ result: { take: id, exercise: run.exercise, met: check.met, text: check.text } })
  const { rating, attempt } = exerciseResult(check)
  // on demand: state/items.ts loads the FSRS scheduler, which the app doesn't need at start
  import('./items.ts')
    .then((m) => m.recordAttempt(exerciseItem(run.exercise), rating, attempt))
    .then(() => set((s) => ({ saved: s.saved + 1 })))
    .catch((err: unknown) => console.error('Keyflow: could not save the exercise run', err))
}

function restoreLoop() {
  if (loopBefore !== null) useGrooveStore.setState({ loop: loopBefore })
  loopBefore = null
}

function endReplay() {
  if (get().replaying === null) return
  window.clearTimeout(replayEnd)
  replayer.stop() // releases whatever the take still holds: notes, the pedal, a bend
  set({ replaying: null })
  restoreLoop()
}

const DELETE_FAILED = 'That take couldn’t be deleted from the browser, so it’s still here.'

export const takes = {
  /** Reads the saved takes, newest first. */
  async load() {
    try {
      const saved = await loadTakes(TAKE_LIST_LIMIT)
      // A take recorded while loading stays at the top.
      set((s) => ({
        takes: [...s.takes, ...saved.filter((t) => !s.takes.some((x) => x.id === t.id))].slice(
          0,
          TAKE_LIST_LIMIT,
        ),
        selected: s.selected ?? saved[0]?.id ?? null,
      }))
    } catch {
      set({ error: 'Your saved takes couldn’t be read. New takes are kept for this visit.' })
    }
  },

  /**
   * Plays the groove from the top and records until it stops; from Jam (`jam`) with an exercise
   * chosen, its run (Comp's Record is always a free take). Needs sound running.
   */
  record(jam = false) {
    if (recording || get().replaying !== null) return
    const exercise = jam ? get().exercise : null
    if (exercise) useGrooveStore.setState({ solo: true })
    const started = playFromTop()
    if (!started) {
      useGrooveStore.setState({ solo: false })
      return
    }
    const g = useGrooveStore.getState()
    const { split, splitNote } = useAudioStore.getState().layout
    const c = useCalibrationStore.getState()
    const recorder = createTakeRecorder(started.origin)
    recording = {
      recorder,
      header: {
        format: TAKE_FORMAT,
        grooveId: g.grooveId,
        tonic: g.tonic,
        bpm: g.bpm,
        scale: g.scale,
        countIn: g.countIn || g.solo,
        offsetMs: c.offsetMs,
        offsetLeadMs: c.outputTimestampLeadMs,
        leadMs: started.lead,
      },
      unsubscribe: inputBus.subscribe(recorder.add),
      run: exercise && {
        exercise,
        origin: started.origin,
        bars: exerciseGroove(grooveOf(g.grooveId)).bars,
        split: split ? splitNote : null,
      },
    }
    set({ recording: true, error: null, result: null })
  },

  /** Replays a take over its groove; Stop (or its end) stops both. */
  replay(id: number) {
    const take = get().takes.find((t) => t.id === id)
    if (!take || !canReplay(take) || recording) return
    endReplay()
    const { grooveId, tonic, bpm, scale, countIn } = take
    loopBefore = useGrooveStore.getState().loop
    useGrooveStore.setState({ grooveId, tonic, bpm, scale, countIn, loop: true })
    const started = playFromTop()
    if (!started) {
      restoreLoop()
      return
    }
    const { origin } = started
    set({ replaying: id, selected: id })
    void replayer.play(take.events, origin)
    replayEnd = window.setTimeout(
      () => {
        if (get().replaying === id) groove.stop()
      },
      origin + take.lengthMs - performance.now(),
    )
  },

  select: (id: number) => set({ selected: id }),

  /** An exercise run's transport start, performance ms, while one records (e2e times input). */
  origin: () => recording?.run?.origin ?? null,

  /** Chooses the exercise Record runs (null: a free take). Not while recording. */
  setExercise(exercise: ExerciseId | null) {
    if (!recording) set({ exercise, result: null })
  },

  /**
   * Deletes a take from storage, then shows the one after it in the list (the one before, if it
   * was last). Not while recording or while it replays. If storage refuses, it stays listed.
   */
  async remove(id: number) {
    if (recording || get().replaying === id) return
    try {
      if (id > 0) await deleteTake(id) // a take that couldn't be saved (negative id) lives only here
    } catch {
      set({ error: DELETE_FAILED })
      return
    }
    set((s) => {
      const i = s.takes.findIndex((t) => t.id === id)
      const rest = s.takes.filter((t) => t.id !== id)
      const next = s.selected === id ? ((rest[i] ?? rest[i - 1])?.id ?? null) : s.selected
      // Only a failed delete's own message goes: another one still holds.
      return { takes: rest, selected: next, error: s.error === DELETE_FAILED ? null : s.error }
    })
    await takes.load() // a take past the list's limit moves up into it
  },
}

// The groove stopping, however it stops, ends a recording (saving it) and a replay.
useGrooveStore.subscribe((s, prev) => {
  if (prev.playing && !s.playing) {
    void finishRecording()
    endReplay()
  }
})

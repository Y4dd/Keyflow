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
// The take says which exercise it ran (P13-T11).
// shortcut: the verdict lives for this visit only; store it in the take too, as an optional field,
// if reopening a take should show it.
//
// Hear one (P14-T3) plays an example of the exercise chosen (src/practice/examples.ts) over the run's
// own bars, through the same simulated source as a replay: no take, nothing checked or logged. It is
// Enter's step (`takes.step`) until the exercise has been rated or an example heard this visit.
//
// Over a song (P5-T6), Record plays the Song view's song (song.ts's `playPass`: a seek, speed or
// loop change pauses it), round the loop from its start when one is set (P14-T8), and the take runs
// on the song's own clock: `bpm` is the grid's at the speed played, `song` holds where it started
// and the loop, so its stats read the chart typed then. Replay plays the same song (by name and
// length) from there through the same simulated source. A song take ends when the song pauses, a
// groove's take when the groove stops.
// The player loses 60 to 110 ms at each wrap (measured in Chromium and Firefox): the take's clock
// leaves that out, and a replay times each round's notes from its own start, so neither drifts
// however long it runs.
// shortcut: the song's clock is the media element's currentTime, read once as each round starts,
// which can be some tens of ms off what is heard (its jitter, an output latency the app doesn't
// measure for it, and in Chromium about 40 ms ahead as it starts, the same recording and
// replaying); the manual check listens for it. Upgrade by playing the song through
// the audio context if notes sit off the beat.
// shortcut: replay events fire on window timers, so they can land a few ms off the groove's
// audio-clock schedule (a manual check listens for it); schedule them on the audio clock if it's
// audible.

import { create } from 'zustand'
import { rightHand } from '../analysis/comping.ts'
import { analyzeSolo } from '../analysis/solo.ts'
import {
  byKind,
  createTakeRecorder,
  SONG_TAKE,
  TAKE_FORMAT,
  type SongRef,
  type Take,
} from '../analysis/take.ts'
import { bendRange } from '../audio/expression.ts'
import { contextToPerfMs } from '../audio/latency.ts'
import { CHART_ID, pentatonicOf } from '../grooves/chart.ts'
import { BEATS_PER_BAR, PPQ, transpose } from '../grooves/groove.ts'
import { GROOVES } from '../grooves/library.ts'
import { inputBus } from '../input/bus.ts'
import { createSimPlayer } from '../input/sim/player.ts'
import { deleteTake, loadItems, loadTakes, saveTake, type StoredTake } from '../storage/db.ts'
import {
  checkExercise,
  exerciseFits,
  exerciseGroove,
  exerciseItem,
  exerciseResult,
  landingLine,
  landings,
  threeLine,
  type ExerciseId,
} from '../practice/exercises.ts'
import { answerGrade, answerRun, type Answer } from '../practice/answer.ts'
import { liftOver } from '../practice/drills.ts'
import { exampleEvents, exampleNotes, examplesOf } from '../practice/examples.ts'
import { answer } from './answer.ts'
import { audio, useAudioStore } from './audio.ts'
import { blockRuns } from './blockRuns.ts'
import { useCalibrationStore } from './calibration.ts'
import {
  chartBlocker,
  groove,
  grooveOf,
  jamScale,
  shownGroove,
  shownWheels,
  useGrooveStore,
  type GrooveState,
} from './groove.ts'
import { routeNow, useShellStore } from './route.ts'
import { song, useSongStore } from './song.ts'
import { chartTick, songChart, useSongChartStore } from './songChart.ts'
import { useSongKeyStore } from './songKey.ts'
import { useSongTempoStore } from './songTempo.ts'

export interface TakesState {
  /** The groove is playing and your input is going into a take. */
  recording: boolean
  /** The take replaying, by id. */
  replaying: number | null
  /** Every take, in the list's order (byKind): free ones first, the newest first in each kind. */
  takes: StoredTake[]
  /** The take the piano roll shows; null: the list's first. */
  selected: number | null
  /** The take just recorded over a song, until the next: Song says where it went (P13-T11). */
  songTake: number | null
  /** What went wrong saving or reading takes, as one next step. */
  error: string | null
  /** The soloing exercise Record runs (P4-T2), or null for a free take. */
  exercise: ExerciseId | null
  /** The exercise was chosen and nothing recorded since: its goal shows in the take's place (P13-T7). */
  asks: boolean
  /** Items of the exercises ever rated, or heard this visit: Hear one isn't their step (P14-T3). */
  tried: ReadonlySet<string>
  /** Hear one is playing its example. */
  hearing: boolean
  /** An example just played, and no run since: the panel hands over to the learner. */
  heard: boolean
  /** The last exercise run played to its end with no note from you (P14-T7), and no run since. */
  silent: boolean
  /** An exercise run ended and its take is being saved: its verdict comes next. */
  checking: boolean
  /** The last exercise run's verdict, on the take it made. */
  result: { take: number; exercise: ExerciseId; met: boolean; text: string } | null
  /** Exercise runs logged this visit: bumped once each is saved, so a due list can re-read. */
  saved: number
  /** Three-note solo's three, named once played in the count-in (P12-T3): "You chose 1, ♭3 and 5." */
  chosen: string | null
  /** Three-note solo's question (P12-T3) is due or waits for its key: Enter skips it. */
  asking: boolean
  /** That question from when a key answers it, then its answer; null with none. */
  land: string | null
}

export const useTakesStore = create<TakesState>(() => ({
  recording: false,
  replaying: null,
  takes: [],
  selected: null,
  songTake: null,
  error: null,
  exercise: null,
  asks: false,
  tried: new Set(),
  hearing: false,
  heard: false,
  silent: false,
  checking: false,
  result: null,
  saved: 0,
  chosen: null,
  asking: false,
  land: null,
}))

const set = useTakesStore.setState
const get = useTakesStore.getState

let recording: {
  recorder: ReturnType<typeof createTakeRecorder>
  header: Omit<Take, 'events' | 'lengthMs' | 'createdAt'>
  unsubscribe: () => void
  /**
   * An exercise's run: which, its bars, the split point it started with (null: none), and the
   * most help the keys showed from Record on, its hint level (P12-T1).
   */
  run: {
    exercise: ExerciseId
    origin: number
    bars: number
    split: number | null
    hint: number
    /** Answer the groove's answers (P12-T2), in once the run ends. */
    answers?: Answer[]
    /** Three-note solo's three pitch classes, played in the count-in (P12-T3). */
    chosen?: number[]
  } | null
} | null = null
/** A song take is starting: its pass has been asked for and isn't playing yet. */
let starting = false
/**
 * A song take's chart tick 0 (the grid's first downbeat) as this round of the loop runs,
 * performance ms, while one records.
 */
let songZero: number | null = null
/** What the replay plays over: the groove, or the song (P5-T6). */
let replayOver: 'groove' | 'song' = 'groove'

const replayer = createSimPlayer(
  {
    now: () => performance.now(),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
  },
  inputBus.emit,
)
let replayEnd = 0
/**
 * Jam's settings under a groove replay, given back as it ends (P13-T11), less any set since: the
 * replay turns Loop on, so the groove outlasts the take, and puts the take's own over the rest.
 */
let before: Partial<GrooveState> | null = null

/** The song loaded now is the one a song take was recorded over (by name and length). */
const isLoaded = (ref: SongRef) => {
  const s = useSongStore.getState()
  return s.status === 'ready' && s.name === ref.name && Math.abs(s.duration - ref.duration) < 0.01
}

/**
 * A take can replay only over a groove the app still has, its song loaded in the Song view, or its
 * chart (P7-T10) as Jam's chart reads now.
 */
export const canReplay = (take: Take) =>
  take.song
    ? isLoaded(take.song)
    : take.chart
      ? take.chart.text === useGrooveStore.getState().chart.text
      : GROOVES.some((g) => g.id === take.grooveId)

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
  if (r.run) useGrooveStore.setState({ solo: false })
  const run = r.run && groove.endedByItself() ? r.run : null
  // the player ends a look-ahead before the last bar is heard: a run's take runs to its end
  const endMs = run ? ((run.bars + 1) * BEATS_PER_BAR * 60_000) / r.header.bpm : 0
  const end = Math.max(performance.now(), (run?.origin ?? 0) + endMs)
  const { events, lengthMs } = r.recorder.finish(end)
  const played = events.some((e) => e.kind === 'noteOn') // a pedal or a bend alone is nothing played
  const checking = run !== null && played
  set({ recording: false, checking })
  if (!played) {
    // no take, and an exercise asks again: the last take would show its own old advice
    if (r.run) set({ asks: true, silent: run !== null })
    return
  }
  // asked now, as a Today block can close while the take saves
  const repeat = checking && blockRuns.repeats(exerciseItem(run.exercise))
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
  set((s) => ({
    takes: byKind([{ ...take, id }, ...s.takes]),
    selected: id,
    songTake: take.song ? id : s.songTake,
    asks: false,
  }))
  if (run) rate(take, id, run, end, repeat)
}

/** How far the pedal bends now, or null while it does something else: a take stores it as a bend. */
const pedalBend = () => {
  const { expression } = useAudioStore.getState()
  return expression.pedalMode === 'bend' ? bendRange(expression) : null
}

// Bend into it (P14-T4) lends its pedal and bends, read off the store so that however a run, an
// example or a replay ends, the learner's own come back: the pedal bends in a run only, and a bend
// reaches the scale's next note in all three, as its example and its take are written.
const lends = ({ hearing, exercise, replaying, takes }: TakesState) =>
  recording?.run?.exercise === 'bend'
    ? 'run'
    : (hearing && exercise === 'bend') ||
        (replaying !== null && takes.find((t) => t.id === replaying)?.exercise === 'bend')
      ? 'bends'
      : null
let lent: ReturnType<typeof lends> = null
useTakesStore.subscribe((s) => {
  const now = lends(s)
  if (now === lent) return
  lent = now
  audio.lendExpression(
    now && { bendSemitones: 'scale', ...(now === 'run' && { pedalMode: 'bend' }) },
  )
})
// Other runs play on under another view; this one would leave the pedal bending there.
window.addEventListener('hashchange', () => {
  if (lent === 'run' && routeNow() !== 'jam') groove.stop() // after route.ts's own, imported above
})

/** Three-note solo's question (P12-T3), asked once the run is checked. */
const LAND_QUESTION = 'Which did you land on most? Play it.'
/**
 * How long the question waits for a key before it goes, ms: a Today block's buttons wait for it.
 * shortcut: a guess; tune it if the question goes before it's answered.
 */
const LAND_WAIT_MS = 12_000
/** Ends a question due or waiting, unanswered (a new run, a replay, Enter in a Today block). */
let unask: (() => void) | null = null

/**
 * Asks at `from` (performance ms: past the run's end, so the solo's last note isn't the answer)
 * which note the run's phrases landed on most, and waits for one key, or LAND_WAIT_MS. The question
 * shows only once a key answers it: shown as the groove stopped, it dropped a quick answer.
 */
function ask(landed: Map<number, number>, tonic: number, from: number) {
  let off = () => {}
  const close = (line: string | null) => {
    unask = null
    off()
    window.clearTimeout(timer)
    set({ asking: false, land: line })
  }
  let timer = window.setTimeout(() => {
    const shown = performance.now()
    off = inputBus.subscribe((e) => {
      if (e.kind === 'noteOn' && e.time >= shown) close(landingLine(e.note, landed, tonic))
    })
    timer = window.setTimeout(() => close(null), LAND_WAIT_MS)
    set({ land: LAND_QUESTION })
  }, from - performance.now())
  unask = () => close(null)
  set({ asking: true })
}

/** Checks an exercise run's take, shows the verdict and logs the rating on its item. */
function rate(
  take: Take,
  id: number,
  run: NonNullable<NonNullable<typeof recording>['run']>,
  end: number,
  repeat: boolean,
) {
  if (run.answers) return rateAnswers(id, run, run.answers, repeat)
  const own = grooveOf(take.grooveId)
  const shown = transpose(own, take.tonic - own.key.tonic)
  const played = run.split === null ? take : rightHand(take, run.split)
  const a = analyzeSolo(played, shown)
  const check = checkExercise(run.exercise, a, {
    groove: shown,
    scale: take.scale,
    bars: run.bars,
    ...(run.chosen && { chosen: run.chosen }),
  })
  // Three-note solo's question (P12-T3): a key pressed once it shows, past the run's end
  const landed = run.exercise === 'three' ? landings(a, run.bars) : new Map<number, number>()
  // with two phrases or more, once no new run has started; a beat past the end, so a solo that
  // resolves on the downbeat after its last bar doesn't answer it
  if ([...landed.values()].reduce((x, y) => x + y, 0) > 1 && !recording)
    ask(landed, take.tonic, end + 60_000 / take.bpm)
  const { rating, attempt, text } = exerciseResult(check, run.hint, repeat)
  set((s) => ({
    checking: false,
    result: { take: id, exercise: run.exercise, met: check.met, text },
    tried: new Set([...s.tried, exerciseItem(run.exercise)]),
  }))
  // on demand: state/items.ts loads the FSRS scheduler, which the app doesn't need at start
  import('./items.ts')
    .then((m) => m.recordRun(exerciseItem(run.exercise), rating, attempt, repeat))
    .then(() => set((s) => ({ saved: s.saved + 1 })))
    .catch((err: unknown) => console.error('Keyflow: could not save the exercise run', err))
}

/**
 * Answer the groove's run (P12-T2): rated once on its item, each answer logged beside it as
 * practice (the call's length reads them), then `saved` bumps once.
 */
function rateAnswers(
  id: number,
  run: { exercise: ExerciseId; hint: number },
  answers: Answer[],
  repeat: boolean,
) {
  const r = answerRun(answers, run.hint, repeat)
  set({ checking: false, result: { take: id, exercise: run.exercise, met: r.met, text: r.text } })
  const item = exerciseItem(run.exercise)
  import('./items.ts')
    .then(async (m) => {
      await m.recordRun(item, r.rating, r.attempt, repeat)
      for (const a of answers)
        await m.recordRepeat(item, answerGrade(a), {
          ms: null,
          hintLevel: run.hint,
          wrongNotes: a.slips,
        })
    })
    .then(() => {
      answer.prepare() // the next run's calls read these answers
      set((s) => ({ saved: s.saved + 1 }))
    })
    .catch((err: unknown) => console.error('Keyflow: could not save the run', err))
}

/** Jam's own chart, for the settings: a replay shows the take's key on it, which isn't saved. */
export const ownChart = () => before?.chart ?? useGrooveStore.getState().chart

function giveBack() {
  if (!before) return
  const was = before
  before = null // first: the write below is nobody's choice
  useGrooveStore.setState(was)
  audio.engine()?.setTempo(useGrooveStore.getState().bpm) // a synced wobble follows Jam's again
}

// What is set during a replay stays set. A scale belongs to its groove, so one picked for the
// take's stays only if that is Jam's groove too. Your chart can't be edited meanwhile, so it always
// comes back.
useGrooveStore.subscribe((s, prev) => {
  if (!before) return
  const was = before
  const changed = (...keys: (keyof GrooveState)[]) => keys.some((k) => s[k] !== prev[k])
  const drop = (...keys: (keyof GrooveState)[]) => keys.forEach((k) => delete was[k])
  if (changed('loop')) drop('loop')
  if (changed('countIn')) drop('countIn')
  if (changed('grooveId', 'tonic', 'bpm')) drop('grooveId', 'tonic', 'bpm', 'scale', 'chordScales')
  else if (changed('scale', 'chordScales') && was.grooveId === s.grooveId && !was.chart)
    drop('scale', 'chordScales')
})

async function replaySong(take: Take, id: number, ref: SongRef) {
  replayOver = 'song'
  set({ selected: id })
  song.setRate(ref.rate)
  const { loop = null } = ref
  const ms = (at: number) => ((at - ref.at) / ref.rate) * 1000
  let next = 0
  // the notes up to where the loop ends next, all of them without one, timed from where the song
  // is now, so a late start or wrap doesn't shift them off it
  const playRound = (start: number, now: number) => {
    const from = next
    // on the events' grid: one on the line itself is the next round's
    const end = loop ? ms(start + loop.end - loop.start) - 0.001 : Infinity
    while (next < take.events.length && take.events[next]!.at < end) next++
    void replayer.play(take.events.slice(from, next), performance.now() - ms(now))
  }
  starting = true
  const end = ref.at + (take.lengthMs / 1000) * ref.rate
  const ok = await song.playPass(ref.at, end, loop, playRound)
  starting = false
  // replaying is set once playing, so a pause left from before can't end this replay
  if (!ok || recording) return
  set({ replaying: id })
  playRound(loop?.start ?? ref.at, song.time())
}

function endReplay() {
  if (get().replaying === null) return
  window.clearTimeout(replayEnd)
  replayer.stop() // releases whatever the take still holds: notes, the pedal, a bend
  set({ replaying: null })
  giveBack()
}

/** How many examples of each exercise were heard this visit: they're played in turn. */
const turns = new Map<ExerciseId, number>()

/** When the example playing sounds its first note, on `performance.now()`'s clock. */
let soundsAt = 0

/** Whether Hear one comes before Start: the exercise chosen has an example, never rated nor heard. */
export const hearFirst = ({ exercise, tried }: TakesState) =>
  exercise !== null && examplesOf(exercise).length > 0 && !tried.has(exerciseItem(exercise))

function endHearing() {
  if (!get().hearing) return
  // ended by itself, a look-ahead before the last bar is heard, its last note lets go in time
  if (!groove.endedByItself()) replayer.stop()
  useGrooveStore.setState({ solo: false })
  // stopped at once it still counts as tried, so Enter can't go round between the two
  set((s) => ({
    hearing: false,
    heard: performance.now() > soundsAt,
    tried: new Set([...s.tried, exerciseItem(s.exercise!)]),
  }))
}

const DELETE_FAILED = 'That take couldn’t be deleted from the browser, so it’s still here.'

/** The exercise Jam's Record runs: Answer the groove needs 16th swing (P12-T2), else it's a free take. */
const fitting = () => {
  const { exercise } = get()
  const { grooveId } = useGrooveStore.getState()
  return exercise && exerciseFits(exercise, grooveOf(grooveId)) ? exercise : null
}

export const takes = {
  /** Reads every saved take, and which exercises were ever rated. */
  async load() {
    loadItems()
      .then((items) => {
        const rated = items.filter((i) => i.id.startsWith('solo:') && i.card.reps > 0)
        set((s) => ({ tried: new Set([...s.tried, ...rated.map((i) => i.id)]) }))
      })
      .catch(() => {}) // storage unavailable: a new learner's, so examples come first
    try {
      const saved = await loadTakes()
      // A take recorded while loading stays at the top.
      set((s) => ({
        takes: byKind([...s.takes, ...saved.filter((t) => !s.takes.some((x) => x.id === t.id))]),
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
    takes.unhear() // Record restarts a playing groove with no stop: its notes would be in the take
    const exercise = jam ? fitting() : null
    // its gaps are played with the keys dark, a Today block's dark or its own (P12-T2)
    // and Three-note solo's count-in, where you choose your three by ear (P12-T3)
    const darkened =
      (exercise === 'answer' || exercise === 'three') && !useGrooveStore.getState().dark
    unask?.() // the new run's notes would answer it
    if (darkened) groove.setDark(true)
    if (exercise) useGrooveStore.setState({ solo: true })
    const started = playFromTop()
    if (!started) {
      useGrooveStore.setState({ solo: false })
      if (darkened) groove.setDark(false)
      return
    }
    const g = useGrooveStore.getState()
    const { split, splitNote } = useAudioStore.getState().layout
    const c = useCalibrationStore.getState()
    const recorder = createTakeRecorder(started.origin, pedalBend)
    recording = {
      recorder,
      header: {
        format: TAKE_FORMAT,
        grooveId: g.grooveId,
        tonic: g.tonic,
        bpm: g.bpm,
        scale: g.scale,
        ...(jamScale() === undefined && { chordScales: true }),
        countIn: g.countIn || g.solo,
        offsetMs: c.offsetMs,
        offsetLeadMs: c.outputTimestampLeadMs,
        leadMs: started.lead,
        exercise,
        ...(g.grooveId === CHART_ID && { chart: { text: g.chart.text, mode: g.chart.mode } }),
      },
      unsubscribe: inputBus.subscribe(recorder.add),
      run: exercise && {
        exercise,
        origin: started.origin,
        bars: exerciseGroove(grooveOf(g.grooveId)).bars,
        split: split ? splitNote : null,
        hint: shownWheels(g),
      },
    }
    if (exercise) {
      const r = recording
      const offInput = r.unsubscribe
      const offHelp = useGrooveStore.subscribe((s) => {
        if (r.run) r.run.hint = Math.max(r.run.hint, shownWheels(s))
      })
      r.unsubscribe = () => (offInput(), offHelp())
    }
    if (exercise === 'answer') {
      const r = recording
      const off = r.unsubscribe
      answer.start(started.origin, r.header, r.run!.bars)
      r.unsubscribe = () => {
        off()
        r.run!.answers = answer.finish()
        if (darkened) groove.setDark(false)
      }
    }
    if (exercise === 'three') {
      const r = recording
      const run = r.run!
      const off = r.unsubscribe
      const bar = (BEATS_PER_BAR * 60_000) / g.bpm
      // a 32nd before bar 1: a pickup into it is the solo, not a choice
      const close = started.origin + bar - bar / 32
      const picked: number[] = []
      const offPick = inputBus.subscribe((e) => {
        if (e.kind !== 'noteOn' || e.time >= close || run.chosen) return
        if (run.split !== null && e.note < run.split) return // the left hand isn't graded
        if (picked.includes(e.note % 12)) return
        picked.push(e.note % 12)
        if (picked.length < 3) return
        run.chosen = picked
        set({ chosen: threeLine(picked, g.tonic) })
      })
      // free Jam keeps its saved help for the solo itself: the dark is the count-in's only
      const lift = window.setTimeout(
        () => darkened && groove.setDark(false),
        close - performance.now(),
      )
      r.unsubscribe = () => {
        off()
        offPick()
        window.clearTimeout(lift)
        if (darkened) groove.setDark(false)
      }
    }
    set({
      recording: true,
      error: null,
      result: null,
      chosen: null,
      land: null,
      heard: false,
      silent: false,
    })
  },

  /** Hear one (P14-T3): the chosen exercise's next example, over its run's bars. Needs sound running. */
  hear() {
    const exercise = fitting()
    if (!exercise || recording || get().replaying !== null || get().hearing) return
    const examples = examplesOf(exercise)
    const turn = turns.get(exercise) ?? 0
    const example = examples[turn % examples.length]
    if (!example) return
    unask?.() // its notes would answer it
    // before it plays: nothing counts its notes as the learner's (src/state/plays.ts)
    set({ hearing: true })
    useGrooveStore.setState({ solo: true })
    const started = playFromTop()
    if (!started) {
      useGrooveStore.setState({ solo: false })
      return set({ hearing: false })
    }
    turns.set(exercise, turn + 1)
    const notes = exampleNotes(example, shownGroove(), useGrooveStore.getState().bpm)
    const { split, splitNote } = useAudioStore.getState().layout
    const lift = split ? liftOver(Math.min(...notes.map((n) => n.note)), splitNote) : 0
    // the exercise's goal shows meanwhile, in the last run's place
    set({ asks: true, result: null, chosen: null, land: null, silent: false })
    soundsAt = started.origin + notes[0]!.at
    void replayer.play(exampleEvents(notes, lift), started.origin)
  },

  /** Stops an example playing: its panel or view is left, and its notes would play into the next. */
  unhear: () => void (get().hearing && groove.stop()),

  /**
   * Plays the Song view's song from where it is, or round its loop from the start (P14-T8), and
   * records until it pauses (P5-T6): needs its key confirmed and a beat grid. Needs sound running,
   * as Record does.
   */
  async recordSong() {
    if (recording || starting || get().replaying !== null) return
    if (!useSongKeyStore.getState().confirmed || !useSongTempoStore.getState().grid) return
    const { loop } = useSongStore.getState()
    let round = (_start: number, _now: number) => {} // the recorder's, once there is one
    starting = true
    const ok = await song.playPass(loop?.start ?? null, Infinity, loop, (s, n) => round(s, n))
    starting = false
    const origin = performance.now()
    const at = song.time()
    const key = useSongKeyStore.getState().confirmed
    const { grid } = useSongTempoStore.getState()
    const { name, duration, rate } = useSongStore.getState()
    if (!ok || !key || !grid || !name) return
    const { chart } = songChart.read()
    const c = useCalibrationStore.getState()
    const recorder = createTakeRecorder(origin, pedalBend)
    const startTick = chartTick(grid, at)
    const zero = () =>
      performance.now() - (chartTick(grid, song.time()) / PPQ / (grid.bpm * rate)) * 60_000
    songZero = zero()
    const ref: SongRef = {
      name,
      duration,
      at,
      rate,
      startTick,
      chart: chart ? useSongChartStore.getState().text : '',
      mode: key.mode,
    }
    round = (start, now) => {
      const ms = (t: number) => ((t - at) / rate) * 1000
      recorder.wrap(performance.now() - ms(now), ms(start))
      ref.loop = loop!
      songZero = zero()
    }
    recording = {
      recorder,
      header: {
        format: TAKE_FORMAT,
        grooveId: SONG_TAKE,
        tonic: key.tonic,
        bpm: grid.bpm * rate,
        scale: chart?.soloScale ?? pentatonicOf(key.mode),
        countIn: false,
        offsetMs: c.offsetMs,
        offsetLeadMs: c.outputTimestampLeadMs,
        leadMs: null,
        exercise: null,
        song: ref,
      },
      unsubscribe: inputBus.subscribe(recorder.add),
      run: null,
    }
    set({ recording: true, error: null, result: null, songTake: null })
  },

  /** Ends a replay: pauses its song, or stops its groove. */
  stopReplay: () => (replayOver === 'song' ? song.pause() : groove.stop()),

  /** Replays a take over its groove or its song; Stop (or its end) stops both. */
  replay(id: number) {
    unask?.() // the take's own notes would answer it
    const take = get().takes.find((t) => t.id === id)
    if (!take || !canReplay(take) || recording || starting) return
    takes.unhear()
    endReplay()
    if (take.song) return void replaySong(take, id, take.song)
    replayOver = 'groove'
    const { grooveId, tonic, bpm, scale, countIn } = take
    const own = useGrooveStore.getState()
    useGrooveStore.setState({
      grooveId,
      tonic,
      bpm,
      scale,
      countIn,
      loop: true,
      // its chart's key (the same text: canReplay), so the chart reads as it was played
      ...(take.chart && { chart: { ...own.chart, tonic, mode: take.chart.mode } }),
    })
    // after the write above, which isn't a change to keep
    before = {
      grooveId: own.grooveId,
      tonic: own.tonic,
      bpm: own.bpm,
      scale: own.scale,
      chordScales: own.chordScales,
      countIn: own.countIn,
      loop: own.loop,
      ...(take.chart && { chart: own.chart }),
    }
    const started = playFromTop()
    if (!started) {
      giveBack()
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

  /** How long the take recording is so far, ms, as its length will say; null while none is. */
  elapsed: () => recording?.recorder.snapshot(performance.now()).lengthMs ?? null,

  /**
   * An exercise run's transport start, or a song take's first downbeat (P5-T6), performance ms,
   * while one records (e2e times input).
   */
  origin: () => recording?.run?.origin ?? (songTake() ? songZero : null),

  /** Closes Three-note solo's waiting question, unanswered (P12-T3). */
  unask: () => unask?.(),

  /**
   * What Enter does for the exercise chosen in Jam's Takes panel (P13-T7), or null while it isn't
   * the step: plays an example first (P14-T3, hearFirst), then starts its run, or skips Three-note
   * solo's question while that's due or waits.
   * Nothing while the last run's take saves, as its verdict comes next.
   */
  step(): (() => void) | null {
    const { recording, replaying, checking } = get()
    if (routeNow() !== 'jam' || useShellStore.getState().panel !== 'takes' || !fitting())
      return null
    if (recording || replaying !== null || useGrooveStore.getState().playing) return null
    if (useAudioStore.getState().status !== 'running' || chartBlocker() !== null) return null
    if (checking) return () => {}
    return unask ?? (hearFirst(get()) ? takes.hear : () => takes.record(true))
  },
  /** Chooses the exercise Record runs (null: a free take). Not while recording. */
  setExercise(exercise: ExerciseId | null) {
    if (recording) return
    takes.unhear()
    audio.drop()
    unask?.()
    set({
      exercise,
      asks: exercise !== null,
      heard: false,
      silent: false,
      result: null,
      land: null,
    })
    if (exercise === 'answer') answer.prepare()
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
  },
}

const songTake = () => recording?.header.song !== undefined

// The groove stopping, however it stops, ends a groove take (saving it) and a replay over it.
useGrooveStore.subscribe((s, prev) => {
  if (prev.playing && !s.playing) {
    if (!songTake()) void finishRecording()
    endHearing()
    if (replayOver === 'groove') endReplay()
  }
})

// The song pausing (Pause, its pass's end, a seek, a groove starting) ends a song take and its replay.
useSongStore.subscribe((s, prev) => {
  if (prev.playing && !s.playing) {
    if (songTake()) void finishRecording()
    if (replayOver === 'song') endReplay()
  }
})

// A grid moved under a song take would move its beats: end it there.
useSongTempoStore.subscribe((s, prev) => {
  if (s.grid !== prev.grid && songTake()) song.pause()
})

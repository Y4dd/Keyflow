// Learning a lick (P6-T4): Jam's Licks panel picks a lick that fits the groove, and walks it up
// src/practice/licks.ts's ladder. A pass plays the lick's bars once after a count-in (the groove
// store's `lick`); Listen plays the lick on your sound through the input bus, so the keys light
// and the engine sounds it at Tone.immediate(); the other passes record your input from the
// transport's start, as heard, and grade it at the end. Only a from-memory pass is rated, on the
// `lick:<id>:<key>` item; a pass stopped early is neither graded nor rated. The store changes on
// a click, a pass's start and end, never per note.
//
// Choosing a lick, and each pass, sets the groove's solo scale to the lick's: the engine bends by
// it, so a bend reaches the lick's next scale tone (P6-T3's markings).
// shortcut: a lick's place on the ladder lives for this visit; a known lick (rated before) starts
// from memory. Store the place per item if coming back mid-ladder matters.
// shortcut: leaving the panel after a pass gives the groove its own tempo back, not one set by hand
// before the pass; keep Jam's own tempo aside if that surprises anyone.

import { create } from 'zustand'
import type { Grade } from 'ts-fsrs'
import { heard } from '../analysis/stats.ts'
import { createTakeRecorder, TAKE_FORMAT, type Take } from '../analysis/take.ts'
import { contextToPerfMs } from '../audio/latency.ts'
import { PPQ } from '../grooves/groove.ts'
import type { Lick } from '../grooves/lick.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import { inputBus } from '../input/bus.ts'
import { createSimPlayer, type SimPlayer } from '../input/sim/player.ts'
import { noteNames } from '../music/spelling.ts'
import { liftOver } from '../practice/drills.ts'
import {
  afterPass,
  goTo,
  gradePass,
  lickItem,
  listenEvents,
  marksSoFar,
  passLine,
  passNotes,
  placeAt,
  rateLick,
  shownKeys,
  startLadder,
  stepAt,
  type Ladder,
  type NoteMark,
  type PassNote,
  type PassPlace,
  type Press,
  type Stage,
} from '../practice/licks.ts'
import { RATING } from '../practice/grading.ts'
import { loadItem, loadItems } from '../storage/db.ts'
import type { Mark } from '../ui/canvas/keys.ts'
import { audio, useAudioStore } from './audio.ts'
import { blockRuns } from './blockRuns.ts'
import { useCalibrationStore } from './calibration.ts'
import { groove, grooveOf, useGrooveStore } from './groove.ts'
import { allLicks, myLicks } from './mylicks.ts'
import { useTakesStore } from './takes.ts'

/** Presses this long after a pass ends still count: the last note's window runs past the bar. */
const SETTLE_MS = 300

export interface LickState {
  /** The chosen lick's id, or null. */
  lick: string | null
  ladder: Ladder | null
  /** The chosen lick's item was rated before in this key: it starts from memory. */
  known: boolean
  /** A pass (or Listen) is playing. */
  passing: boolean
  /** The one line after a pass, or the step's own. */
  line: string | null
  /** The last pass's rating, from memory only: a Today block's goal is Good (P13-T6). */
  rated: Grade | null
  /** The last graded pass's marks, per lick note. */
  grade: NoteMark[] | null
  /** Keys marked on the canvas keyboard: the lick's (all or the first) or a miss's key. */
  marks: ReadonlyMap<number, Mark> | null
  /** In from memory, the first key was asked for (help 1). */
  firstAsked: boolean
  /** Lick items due now. */
  due: ReadonlySet<string>
  /** The Licks panel shows: Enter plays its step, and its step is the yellow one. */
  open: boolean
}

export const useLickStore = create<LickState>(() => ({
  lick: null,
  ladder: null,
  known: false,
  passing: false,
  line: null,
  rated: null,
  grade: null,
  marks: null,
  firstAsked: false,
  due: new Set(),
  open: false,
}))

const set = useLickStore.setState
const get = useLickStore.getState

export const lickById = (id: string | null): Lick | undefined => allLicks().find((l) => l.id === id)
/** The licks that fit a groove, in the library's order (easiest first). */
export const licksFor = (grooveId: string): Lick[] =>
  allLicks().filter((l) => l.grooves.includes(grooveId))
/** The chosen lick's item in the groove's key. */
export const chosenItem = (): string | null => {
  const id = get().lick
  return id && lickItem(id, useGrooveStore.getState().tonic)
}

/** The lick's keys as this key, lifted above a split, shown as the ladder says. */
function marksOf(): ReadonlyMap<number, Mark> | null {
  const s = get()
  const l = lickById(s.lick)
  if (!l || !s.ladder) return null
  const shown = shownKeys(s.ladder, s.firstAsked)
  if (shown === 'none') return null
  const notes = notesOf(l, s.ladder.bpm)
  const names = namesOf(l)
  return new Map(
    (shown === 'all' ? notes : notes.slice(0, 1)).map((n) => [
      n.note,
      { label: names[n.note % 12]! },
    ]),
  )
}

function namesOf(l: Lick) {
  return noteNames({ tonic: useGrooveStore.getState().tonic, mode: l.mode }, l.scale)
}

function notesOf(l: Lick, bpm: number): PassNote[] {
  const { tonic, grooveId } = useGrooveStore.getState()
  const { layout } = useAudioStore.getState()
  const plain = passNotes(l, tonic, grooveOf(grooveId).swing, bpm)
  const lift = layout.split ? liftOver(Math.min(...plain.map((n) => n.note)), layout.splitNote) : 0
  return lift ? passNotes(l, tonic, grooveOf(grooveId).swing, bpm, lift) : plain
}

/** Each step's own line, before a pass says more. */
const STEP_LINE: Record<Stage, string> = {
  listen: 'Listen first: it plays on your sound, the keys lighting.',
  slow: 'Play along slowly with the keys shown. A clean pass speeds it up.',
  full: 'Play along at full tempo. The keys fade as your passes come clean.',
  memory: 'Play it from memory: no keys shown. This one is rated.',
  jam: 'Jam with it over the groove: drop it in where it fits.',
}

/** What the ladder's step is called: on its button, and in Jam's top line. */
export function stepLabel(ladder: Ladder | null): string {
  switch (ladder?.stage) {
    case 'slow':
    case 'full':
      return `Play along at ${ladder.bpm} BPM`
    case 'memory':
      return 'Play from memory'
    case 'jam':
      return 'Jam with it'
    default:
      return 'Listen'
  }
}

/** Whether Enter is the Licks panel's step while nothing plays: it shows, with a lick chosen. */
export const lickStep = (s = get()): boolean => s.open && s.lick !== null

function refresh(patch: Partial<LickState> = {}) {
  set(patch)
  set({ marks: marksOf() })
}

/**
 * Reads the lick items due and, with `start`, whether the chosen lick's item was rated before,
 * which sets where its ladder starts.
 */
function load(start = true) {
  const item = chosenItem()
  const id = get().lick
  const tempo = grooveOf(useGrooveStore.getState().grooveId).tempo
  const now = new Date()
  void loadItems()
    .then((items) => {
      const due = items.filter((i) => i.id.startsWith('lick:') && i.card.dueAt <= now)
      set({ due: new Set(due.map((i) => i.id)) })
    })
    .catch(() => {})
  if (!item || !start) return
  void (async () => {
    const known = !!(await loadItem(item).catch(() => undefined))
    if (get().lick !== id || chosenItem() !== item) return // chosen again meanwhile
    const ladder = startLadder(tempo, known)
    refresh({
      known,
      ladder,
      line: STEP_LINE[ladder.stage],
      grade: null,
      rated: null,
      firstAsked: false,
    })
  })()
}

// ---- The pass ----

interface Pass {
  lick: Lick
  ladder: Ladder
  notes: PassNote[]
  origin: number
  header: Omit<Take, 'events' | 'lengthMs' | 'createdAt'>
  recorder: ReturnType<typeof createTakeRecorder> | null
  /** A play-along pass's presses so far, as heard, for the marks while it plays (P6-T12). */
  presses: Press[]
  /** The next key is shown ahead on the keyboard: in Listen and while the step shows every key. */
  ahead: boolean
  unsubscribe: () => void
}

/** Where a pass is (P6-T12): read each frame by the Licks grid and the keyboard, never stored. */
export interface Follow {
  place: PassPlace
  /** The playhead's 16th step on the lick's grid, or null in the count-in. */
  step: number | null
  /** Per note: marked wrong or missed once its window closed (play-along passes). */
  missed: boolean[]
  /** The next key, while the pass shows it ahead; null otherwise. */
  next: number | null
}
let pass: Pass | null = null
/**
 * The tempo is the last pass's: nothing else has set it since. Leaving gives back only that one, as
 * React closes the panel after Today's Next has opened Comp, whose ramp may already be on (P13-T10).
 */
let lent = false
let player: SimPlayer | null = null
let settle = 0
/** A pass that has ended, graded once its last note's window has passed. */
let settling: Pass | null = null

/** Grades the settling pass now (a new pass or leaving the panel won't wait for it). */
function flush() {
  window.clearTimeout(settle)
  const p = settling
  settling = null
  if (p) finish(p)
}

function begin() {
  const engine = audio.engine()
  const start = groove.startedAt()
  const s = get()
  const l = lickById(s.lick)
  if (!engine || start === null || !l || !s.ladder) return
  const clock = engine.clock()
  const g = useGrooveStore.getState()
  const c = useCalibrationStore.getState()
  const origin = contextToPerfMs(clock, start)
  const notes = notesOf(l, g.bpm)
  const listen = s.ladder.stage === 'listen'
  const recorder = listen ? null : createTakeRecorder(origin)
  const presses: Press[] = []
  if (listen) {
    player ??= createSimPlayer(
      {
        now: () => performance.now(),
        setTimer: (fn, ms) => window.setTimeout(fn, ms),
        clearTimer: (h) => window.clearTimeout(h as number),
      },
      inputBus.emit,
    )
    void player.play(listenEvents(notes), origin)
  }
  const header: Pass['header'] = {
    format: TAKE_FORMAT,
    grooveId: g.grooveId,
    tonic: g.tonic,
    bpm: g.bpm,
    scale: g.scale,
    countIn: true,
    offsetMs: c.offsetMs,
    offsetLeadMs: c.outputTimestampLeadMs,
    leadMs: clock.outputTimestampLeadMs,
  }
  pass = {
    lick: l,
    ladder: s.ladder,
    notes,
    origin,
    header,
    recorder,
    presses,
    ahead: listen || shownKeys(s.ladder, false) === 'all',
    unsubscribe: recorder
      ? inputBus.subscribe((e) => {
          recorder.add(e)
          if (e.kind === 'noteOn')
            presses.push({ note: e.note, at: heard(header, e.time - origin) })
        })
      : () => {},
  }
  refresh({ passing: true, grade: null, line: null, rated: null })
}

function end() {
  const p = pass
  pass = null
  useGrooveStore.setState({ lick: null })
  if (!p) return
  if (!groove.endedByItself()) {
    p.unsubscribe()
    player?.stop()
    refresh({ passing: false, line: get().ladder && STEP_LINE[get().ladder!.stage] })
    return
  }
  // the last note's window runs past the bar the player has just let go of
  settling = p
  settle = window.setTimeout(flush, SETTLE_MS)
}

function finish(p: Pass) {
  p.unsubscribe()
  const item = lickItem(p.lick.id, p.header.tonic)
  const tempo = grooveOf(p.header.grooveId).tempo
  if (!p.recorder) {
    const { ladder, next } = afterPass(p.ladder, null, tempo, get().known)
    return refresh({ passing: false, ladder, line: next, firstAsked: false })
  }
  const recorded = p.recorder.finish(performance.now())
  const take: Take = { ...p.header, createdAt: Date.now(), ...recorded }
  const presses = take.events.flatMap((e) =>
    e.kind === 'noteOn' ? [{ note: e.note, at: heard(take, e.at) }] : [],
  )
  const g = gradePass(p.notes, presses, p.header.bpm)
  const names = namesOf(p.lick)
  const said = passLine(g, p.notes, names)
  let rated: Grade | undefined
  let repeat = false
  if (p.ladder.stage === 'memory') {
    const help = Math.max(p.ladder.help, get().firstAsked ? 1 : 0)
    const r = rateLick(g, help)
    rated = r.rating
    repeat = blockRuns.repeats(item) // asked now: a Today block can close while it saves
    import('./items.ts')
      .then((m) => m.recordRun(item, r.rating, r.attempt, repeat))
      .then(() => {
        set({ known: true })
        load(false)
      })
      .catch((err: unknown) => console.error('Keyflow: could not save the lick pass', err))
  }
  const { ladder, next } = afterPass(p.ladder, g, tempo, get().known, rated)
  const good = rated === undefined ? !said : rated >= RATING.good
  // a clean from-memory pass capped by help says why (checklist 3)
  const helped =
    rated !== undefined && !good && !said
      ? p.ladder.help >= 3
        ? 'Clean, but you heard it first, so it counts as practice.'
        : `Clean, with help${repeat ? '' : ', so it comes back sooner'}.` // no rating word on screen (checklist 10)
      : null
  const first = said?.text ?? helped ?? (good ? 'Clean.' : null)
  // the rating with the marks: a Today block reads both as the run ends (apply.ts)
  set({ ladder, passing: false, grade: g.marks, rated: rated ?? null, firstAsked: false })
  set({
    line: [first, next].filter(Boolean).join(' '),
    // a miss marks the key to play until the next pass
    marks: said?.keys.length
      ? new Map(said.keys.map((k) => [k.note, { label: k.label }]))
      : marksOf(),
  })
}

export const licks = {
  /** Chooses a lick (null: none); its scale becomes the groove's, for the bend. */
  choose(id: string | null) {
    if (pass) groove.stop()
    const l = lickById(id)
    set({
      lick: l?.id ?? null,
      ladder: null,
      grade: null,
      rated: null,
      line: null,
      marks: null,
      firstAsked: false,
    })
    if (l) groove.setScale(l.scale)
    load()
  },
  /** A step chosen by hand. */
  go(stage: Stage) {
    const s = get()
    if (!s.ladder || s.passing) return
    const tempo = grooveOf(useGrooveStore.getState().grooveId).tempo
    const ladder = goTo(s.ladder, stage, tempo, s.known)
    refresh({ ladder, line: STEP_LINE[stage], grade: null, rated: null, firstAsked: false })
  },
  /** Grades a pass still settling now (its view is being left). */
  settle: () => flush(),
  /** Stops a pass (unrated) or the jam. */
  stop: () => groove.stop(),
  /** In from memory: shows the first key (help 1). */
  showFirst() {
    if (get().ladder?.stage === 'memory') refresh({ firstAsked: true })
  },
  /**
   * Plays the step: a pass of the lick (Listen or play along) or, at Jam, the groove looping in
   * the lick's key and scale. Stops what plays first. Starts sound if needed (a click is a gesture).
   */
  play() {
    const s = get()
    const l = lickById(s.lick)
    if (!l || !s.ladder) return
    if (useGrooveStore.getState().playing) groove.stop()
    flush()
    groove.setScale(l.scale)
    const jam = s.ladder.stage === 'jam'
    useGrooveStore.setState({ lick: jam ? null : l.id })
    groove.setBpm(s.ladder.bpm)
    lent = true // after the store's subscriber below, which takes any change for someone else's
    // audio.start may never settle without a gesture, so wait for it a moment at most
    void Promise.race([audio.start(), new Promise((ok) => setTimeout(ok, 400))]).then(() => {
      if (groove.play() === null && !jam) useGrooveStore.setState({ lick: null })
    })
  },
  /**
   * Opening the panel: the lick shown again (marks, scale), or the groove's first. Your licks are
   * read again, so one saved from a take is there (P6-T5).
   */
  enter(first: string | null) {
    set({ open: true })
    void myLicks
      .load()
      .catch((err: unknown) => console.error('Keyflow: could not read your licks', err))
    const l = lickById(get().lick)
    if (l && l.grooves.includes(useGrooveStore.getState().grooveId)) {
      groove.setScale(l.scale)
      if (get().ladder) refresh()
      else load()
    } else licks.choose(first)
  },
  /** A lick just saved from a take (P6-T5): the one the panel opens on. Changes nothing else. */
  show(id: string) {
    if (get().open) return licks.choose(id)
    set({
      lick: id,
      ladder: null,
      grade: null,
      rated: null,
      line: null,
      marks: null,
      firstAsked: false,
    })
  },
  /** Leaving the panel: a pass stops unrated, the keys unmark, a pass's tempo gives way (`lent`). */
  leave() {
    set({ open: false })
    if (pass || get().passing) groove.stop()
    player?.stop()
    flush()
    set({ marks: null })
    // not under a take that's recording or replaying (Record stays in the dock)
    // shortcut: a pass's tempo then stays in Jam until this panel is left again; give it back as the
    // take ends if that's ever noticed.
    const t = useTakesStore.getState()
    if (!lent || t.recording || t.replaying !== null) return
    lent = false
    groove.setBpm(grooveOf(useGrooveStore.getState().grooveId).tempo)
  },
  /** Where the pass playing is, or null: none, or its groove stopped (P6-T12). */
  follow(): Follow | null {
    // the settle after the last bar isn't followed: the grid holds its marks until the grade
    const p = pass
    if (!p || !useGrooveStore.getState().playing) return null
    const { bpm, grooveId } = p.header
    // on the pass's own clock, as heard: the audio clock's tick runs ahead of the speakers by the
    // output latency (60–80 ms measured in Firefox e2e), so a mark on it would lead the sound
    const ms = performance.now() - p.origin
    const tick = (ms * bpm * PPQ) / 60_000 - BAR_TICKS
    const place = placeAt(p.notes, ms)
    return {
      place,
      step: tick < 0 ? null : stepAt(tick, grooveOf(grooveId).swing),
      missed: p.recorder
        ? // the presses are as heard (calibrated), so the windows close on that clock too
          marksSoFar(p.notes, p.presses, bpm, heard(p.header, ms)).map(
            (m) => m === 'wrong' || m === 'missed',
          )
        : p.notes.map(() => false),
      next: p.ahead && place.next !== null ? p.notes[place.next]!.note : null,
    }
  },
  /** The keys the keyboard marks: while a pass shows the next key, that key alone. */
  keys(): ReadonlyMap<number, Mark> | null {
    const p = pass ?? settling
    if (!p?.ahead) return get().marks
    // in the settle, nothing: the pass's keys would flash back before the grade's
    const next = licks.follow()?.next ?? null
    return next === null ? null : new Map([[next, { label: namesOf(p.lick)[next % 12]! }]])
  },
  /** The pass's transport start, performance ms, while one plays (e2e times its input from it). */
  origin: () => pass?.origin ?? null,
}

useGrooveStore.subscribe((s, prev) => {
  if (s.bpm !== prev.bpm || s.ramp !== prev.ramp) lent = false
  if (s.playing && !prev.playing && s.lick !== null) begin()
  else if (!s.playing && prev.playing && pass) end()
  // a new key or groove: a new item, or a lick that no longer fits
  else if (s.tonic !== prev.tonic || s.grooveId !== prev.grooveId) {
    const l = lickById(get().lick)
    if (l && !l.grooves.includes(s.grooveId)) licks.choose(null)
    else if (l) {
      // closed, the panel leaves the groove's own scale alone (enter() sets the lick's)
      if (s.grooveId !== prev.grooveId && get().open) groove.setScale(l.scale)
      load()
    }
  }
})
// a split moved: the marked keys move with the notes
useAudioStore.subscribe((s, prev) => {
  if (s.layout !== prev.layout && get().marks) refresh()
})

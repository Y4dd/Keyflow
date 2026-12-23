// The groove transport the UI drives: which groove, its key and tempo, loop and count-in, and
// whether it's playing. No Tone import: the player lives in the engine (src/audio/tone/groove.ts),
// loaded with it. The store changes on control changes, never per beat.
// It also holds jam mode's solo scale and training-wheels level, which the canvas keyboard reads.
// The training-wheels level (Help on the keys) is saved with the settings (P2-T37); a Today block
// shows it dark (P12-T1, `dark`), which isn't saved, so read the shown level through `shownWheels`.
// shortcut: the groove, key, tempo and scale aren't saved; save them once coming back to them
// matters (a "last jam" setting).
// Jam's own chart (P7-T10) is a groove too, `CHART_ID`: its text, key, tempo, style and backing are
// kept in the settings, and `grooveOf` builds it as a groove, so everything that reads a groove
// (the keys, the chord readout, Comp, takes) reads the chart.

import { create } from 'zustand'
import { DEFAULT_BAND_MIX, type BandMixId } from '../audio/mixer.ts'
import {
  BEATS_PER_BAR,
  DEFAULT_BRUSHES,
  DEFAULT_KIT_SET,
  harmonyAt,
  previewTick,
  transpose,
  type BrushSetId,
  type Groove,
  type KitId,
  type KitSetId,
} from '../grooves/groove.ts'
import type { Wheels } from '../music/highlight.ts'
import type { HarmonyAt, ScaleId } from '../music/harmony.ts'
import { GROOVES } from '../grooves/library.ts'
import {
  barsOf,
  CHART_ID,
  CHART_TEMPO,
  chartGroove,
  chartOf,
  DEFAULT_JAM_CHART,
  type Chart,
  type JamChart,
} from '../grooves/chart.ts'
import { rhythmOf, rhythmPattern } from '../grooves/rhythms.ts'
import type { RhythmPattern } from '../analysis/comping.ts'
import { progItem } from '../music/progressions.ts'
import { ghostLow, hearEvents, rampStart, runGroove, type CompStep } from '../practice/comprun.ts'
import { HIGH_NOTE, LOW_NOTE } from '../ui/canvas/keys.ts'
import { exerciseGroove } from '../practice/exercises.ts'
import { lickGroove } from '../practice/licks.ts'
import type { GrooveSettings } from '../audio/tone/groove.ts'
import { allLicks } from './mylicks.ts'
import { audio, useAudioStore } from './audio.ts'

/** The tempo slider's reach either side of the groove's own tempo. */
export const TEMPO_RANGE = 0.3

export interface GrooveState {
  grooveId: string
  /** Key tonic, pitch class. */
  tonic: number
  bpm: number
  loop: boolean
  countIn: boolean
  playing: boolean
  /** The solo scale the keyboard highlights: the groove's own or one of its alternatives. */
  scale: ScaleId
  /**
   * On a groove that follows its chords (P10-T6, `Groove.chordScales`), the keys show each chord's
   * scale instead of `scale`: the Scale menu's "Each chord's scale". Picking a groove turns it on,
   * and picking one scale off.
   */
  chordScales: boolean
  wheels: Wheels
  /**
   * A Today block's keys start dark (P12-T1): help shows Off whatever `wheels` is, until a level
   * is picked. `peek` is Show the keys lighting them for a bar. Neither is saved.
   */
  dark: boolean
  peek: boolean
  /**
   * Comp's chosen progression (P3-T11), by id, or null for the groove's own chords. Its item is
   * in the key above (`runItem`); while set, the groove plays the progression's chords as one
   * scored run: Loop off, count-in on.
   */
  prog: string | null
  /**
   * Comp's rhythm pattern (P3-T5), by id, or null to comp on the changes. While set, the lane
   * shows it, a run scores it, and the backing's own chord stabs drop out: you are the chord part.
   */
  rhythm: string | null
  /**
   * Comp's tempo ramp (P3-T6): only with a progression chosen. The tempo starts low and each
   * passing run moves it up (src/state/comprun.ts), to the groove's own tempo.
   */
  ramp: boolean
  /**
   * The BPM each progression's last passing run led to (P13-T10), by its `prog:` item: where a
   * Today block's ramp starts. Saved with the settings.
   */
  ramps: Readonly<Record<string, number>>
  /**
   * Comp's ladder step (P11-T3), with a progression chosen: In time is the scored run; Roots,
   * Shells and Voicing wait on each chord until it's played (src/state/comprun.ts), unrated.
   */
  step: CompStep
  /**
   * Comp's Hear it (P12-T4) is playing: the run once round with the chords part playing the comp
   * (hearEvents), unscored, then the learner's run. Set before Play and cleared on any stop.
   */
  hear: boolean
  /**
   * Comp's two hands (P3-T7): with the split on, the left zone is the bass and the right the
   * voicings. The backing's bass drops out, a run scores the root under each change, and only
   * the right hand counts as the voicing. Read it through `twoHanded()`.
   */
  twoHand: boolean
  /**
   * A soloing exercise is recording (P4-T2, set by src/state/takes.ts): the groove plays its
   * chords to the exercise's bars once, Loop off, count-in on.
   */
  solo: boolean
  /**
   * A lick's pass is playing (P6-T4, set by src/state/licks.ts), by the lick's id: the groove plays
   * its chords under the lick (lickGroove) once, Loop off, count-in on.
   */
  lick: string | null
  /**
   * The drum kit (P7-T5), or null for the groove's own. Picking a groove goes back to its own.
   * shortcut: not saved, like the groove; save it once a kit picked for every groove matters.
   */
  kit: KitId | null
  /** shortcut: P7-T5's audition of kit sets; goes with the sets not picked. */
  kitSet: KitSetId
  /** shortcut: P12-T5's audition of brush voicings; goes with the ones not picked. */
  brushes: BrushSetId
  /** shortcut: P12-T6's audition of band mixes; goes with the ones not picked. */
  bandMix: BandMixId
  /**
   * Jam's own chart (P7-T10), played with `grooveId` CHART_ID. Its tonic follows the key while it
   * plays; its tempo, the tempo slider's.
   */
  chart: JamChart
}

const first = GROOVES[0]!

export const useGrooveStore = create<GrooveState>(() => ({
  grooveId: first.id,
  tonic: first.key.tonic,
  bpm: first.tempo,
  loop: true,
  countIn: true,
  playing: false,
  scale: first.soloScale,
  chordScales: true,
  // Full help until the saved level is applied (src/state/settings.ts).
  // shortcut: the learner fades it by hand; fade it from drill progress if they forget to.
  wheels: 3,
  dark: false,
  peek: false,
  prog: null,
  rhythm: null,
  ramp: false,
  ramps: {},
  step: 'roots',
  hear: false,
  twoHand: false,
  solo: false,
  lick: null,
  kit: null,
  kitSet: DEFAULT_KIT_SET,
  brushes: DEFAULT_BRUSHES,
  bandMix: DEFAULT_BAND_MIX,
  chart: DEFAULT_JAM_CHART,
}))

const set = useGrooveStore.setState
const get = useGrooveStore.getState

export const grooveOf = (id: string): Groove =>
  id === CHART_ID ? jamChart().groove : (GROOVES.find((g) => g.id === id) ?? first)

/**
 * Why Jam's chart can't play, said where "Press Play" would be (P7-T11), or null when it can (or
 * isn't the groove).
 */
export function chartBlocker(): string | null {
  if (get().grooveId !== CHART_ID) return null
  const { chart, problems } = jamChart()
  if (chart) return null
  const bad = problems.findIndex((p) => p !== null)
  return bad < 0 ? 'Type a chord to play.' : `Fix bar ${bad + 1} to play.`
}

/** Jam's chart read: its timeline, or null with each bar's problem; and as a groove. */
export interface ReadJamChart {
  chart: Chart | null
  problems: (string | null)[]
  groove: Groove
}

let read: { chart: JamChart; result: ReadJamChart } | null = null
/** Jam's chart, read again only when it changes (the keys read it every frame). */
export function jamChart(): ReadJamChart {
  const c = get().chart
  if (read?.chart !== c) {
    const key = { tonic: c.tonic, mode: c.mode }
    const { chart, problems } = chartOf(barsOf(c.text), key)
    // a chart that doesn't read yet shows its key's own chord, and doesn't play
    const shown = chart ?? chartOf([c.mode === 'major' ? 'I' : 'i'], key).chart!
    const pattern = grooveOf(c.backing ?? first.id)
    const groove = chartGroove(shown, pattern, {
      style: c.style,
      backing: c.backing !== null,
      bpm: c.bpm,
    })
    read = { chart: c, result: { chart, problems, groove } }
  }
  return read.result
}

/** The `prog:` item Comp's run plays, or null with no progression chosen. */
export const runItem = (): string | null => {
  const { prog, tonic } = get()
  return prog && progItem(prog, tonic)
}

/** Two hands in effect: chosen, and the split on (turned off, the left keys aren't the bass). */
export const twoHanded = (): boolean => get().twoHand && useAudioStore.getState().layout.split

/** Loop as the player takes it: a run (Comp's, an exercise's) is one pass. */
export const looping = (): boolean =>
  get().loop && get().prog === null && !get().solo && get().lick === null

// The groove the player plays, untransposed: the chosen one, or the run's (in its own key),
// built again only when the choice changes, since the keyboard reads it every frame.
let based: { at: string; chart: JamChart; groove: Groove } | null = null
function baseGroove(): Groove {
  const { grooveId, rhythm, solo, lick, hear } = get()
  const item = runItem()
  const two = twoHanded()
  const at = `${grooveId} ${item} ${rhythm} ${two} ${solo} ${lick} ${hear}`
  if (based?.at !== at || (grooveId === CHART_ID && based.chart !== get().chart)) {
    const own = item ? runGroove(grooveOf(grooveId), item) : grooveOf(grooveId)
    const licked = lick && allLicks().find((l) => l.id === lick)
    const g = solo ? exerciseGroove(own) : licked ? lickGroove(own, licked) : own
    based = {
      at,
      chart: get().chart,
      groove: {
        ...g,
        // you are the chord part to a pattern, and the bass with two hands; Hear it plays yours
        chords: rhythm || hear ? { ...g.chords, hits: [] } : g.chords,
        bass: two ? { ...g.bass, notes: [] } : g.bass,
      },
    }
  }
  return based.groove
}

/** The BPM range the tempo control offers for a groove: its tempo ±30%, whole BPM; a chart's own. */
export const tempoRange = (groove: Groove): [number, number] =>
  groove.id === CHART_ID
    ? [...CHART_TEMPO]
    : [Math.round(groove.tempo * (1 - TEMPO_RANGE)), Math.round(groove.tempo * (1 + TEMPO_RANGE))]

/** Jam's chart as the player plays it after a change that would strand its notes: from the top. */
const restartChart = () => {
  if (get().grooveId === CHART_ID && get().playing) playAgain()
}
/** Plays again from the top, or stops when it can't (a chart that doesn't read). */
const playAgain = () => {
  if (groove.play() === null) groove.stop()
}

function settings(): GrooveSettings {
  const s = get()
  return {
    groove: baseGroove(),
    tonic: s.tonic,
    bpm: s.bpm,
    loop: looping(),
    countIn: s.countIn || s.prog !== null || s.solo || s.lick !== null,
    kit: s.kit ?? undefined,
    kitSet: s.kitSet,
    brushes: s.brushes,
    bandMix: s.bandMix,
    chordScales: s.chordScales,
    ...(s.hear && { hear: comp() }),
  }
}

/** Comp's run as Hear it plays it (P12-T4): the keys' chords at the step, in the rhythm. */
function comp() {
  const { layout } = useAudioStore.getState()
  const split = twoHanded() ? layout.splitNote : null
  const low = ghostLow(layout.split ? layout.splitNote : null, HIGH_NOTE)
  return hearEvents(shownGroove(), get().step, rhythmOf(get().rhythm), split, low, LOW_NOTE)
}

/** Sends a control change to the player while it plays, and the tempo even when it doesn't. */
function change(patch: Partial<GrooveState>) {
  set(patch)
  const engine = audio.engine()
  if (get().playing) engine?.groove().update(settings())
  else engine?.setTempo(get().bpm)
}

/** The scales the picker offers for a groove: its default first. */
export const scalesOf = (g: Groove): ScaleId[] => [g.soloScale, ...g.altScales]

/**
 * The harmony the keyboard shows (previewTick: half a beat ahead while playing, else the first
 * chord), in the chosen key and scale. Reads the player only while playing, since
 * `engine.groove()` builds it on first use.
 * shortcut: a key change shows at once, while the bars already scheduled (up to a bar and a half:
 * each bar goes in at the middle of the one before) still sound in the old key; follow the
 * player's own key if that reads wrong.
 */
export const shownTick = (): number => previewTick(playTick())

/** The player's groove ticks now (negative in the count-in), or null when stopped: the beat
 *  itself, which Comp's chord lane runs on. */
export const playTick = (): number | null =>
  get().playing ? (audio.engine()?.groove().ticks() ?? null) : null

/** The chosen groove in the chosen key. */
export function shownGroove(): Groove {
  const g = baseGroove()
  return transpose(g, get().tonic - g.key.tonic)
}

/** The chosen rhythm pattern, swung like the groove, or null to comp on the changes. */
export const shownRhythm = (): RhythmPattern | null => {
  const r = rhythmOf(get().rhythm)
  const g = baseGroove()
  return r && rhythmPattern(r, g.swing, g.swingUnit)
}

/** The scale Jam's keys and bend take (harmonyAt's): none, so each chord's, while the groove
 *  follows its chords and no one scale is picked (P10-T6); else the chosen one. */
export const jamScale = (): ScaleId | undefined =>
  get().chordScales && baseGroove().chordScales ? undefined : get().scale

export const shownHarmony = (): HarmonyAt => harmonyAt(shownGroove(), shownTick(), jamScale())

/**
 * The help level the keys show (P12-T1): Off in a dark block; while Show the keys peeks, the
 * saved level, or full help when that is Off (the button asked for help).
 */
export const shownWheels = (s: Pick<GrooveState, 'wheels' | 'dark' | 'peek'> = get()): Wheels =>
  s.peek ? s.wheels || 3 : s.dark ? 0 : s.wheels

let peekTimer: ReturnType<typeof setTimeout> | undefined
let startedAt: number | null = null
/** Two hands turned the split on, so turning them off turns it off again. */
let splitForTwoHand = false
let endedByItself = false

/** groove.play, from audio-clock time `at` when given (Hear it's run after it), else at once. */
function start(at?: number): number | null {
  audio.drop() // this one plays instead of a press still waiting
  const engine = audio.engine()
  if (!engine || engine.state() !== 'running') return null
  if (get().grooveId === CHART_ID && !jamChart().chart) return null // a bar doesn't read
  endedByItself = false
  const hear = get().hear
  const begun = engine.groove().play(
    settings(),
    (time) => {
      endedByItself = true
      set({ playing: false, hear: false })
      // Hear it's end: the learner's run, counted in a beat after its last bar line, so the pulse
      // goes on (a start at the bar line itself is already inside the clock's look-ahead). Started
      // once this clock window is done: a start inside it would fire the count-in's first click
      // at the old transport's tick 0, early.
      if (hear)
        queueMicrotask(() => {
          if (!get().playing) start(time + 60 / get().bpm)
        })
    },
    at,
  )
  startedAt = begun
  set({ playing: true })
  return begun
}

export const groove = {
  /** The audio-clock time the last play's transport started at (tick 0, the count-in). */
  startedAt: () => startedAt,
  /** Whether the last play ended by itself (Loop off, its last bar played), not by a stop. */
  endedByItself: () => endedByItself,
  /**
   * Plays from the top; does nothing unless sound is running. Returns the audio-clock time the
   * transport starts at (a take's origin), or null when it didn't start.
   */
  play: (): number | null => start(),
  /** Comp's Hear it (P12-T4), with a progression chosen: plays the run for you, then yours. */
  hear() {
    if (get().prog === null) return
    if (get().playing) groove.stop()
    set({ hear: true })
    if (start() === null) set({ hear: false })
  },
  stop() {
    audio.drop()
    audio.engine()?.groove().stop()
    set({ playing: false, hear: false })
  },
  /**
   * Picks a groove at its own key and tempo. While playing it restarts from the top: the old
   * pattern's note-offs pair by ids the new one doesn't make, so swapping mid-bar could strand
   * a note.
   */
  setGroove(id: string) {
    const g = grooveOf(id)
    const [min, max] = tempoRange(g)
    // a slow chart's ramp would start under its range (P7-T10)
    const bpm = Math.min(max, Math.max(min, get().ramp ? rampStart(g.tempo) : g.tempo))
    // Its own scale too: another groove's alternative may clash with its chords (P1-T3).
    set({
      grooveId: g.id,
      tonic: g.key.tonic,
      bpm,
      scale: g.soloScale,
      chordScales: true,
      kit: null,
    })
    if (get().playing) playAgain()
    else audio.engine()?.setTempo(bpm)
  },
  setTonic: (tonic: number) => change({ tonic: ((tonic % 12) + 12) % 12 }),
  setBpm(bpm: number) {
    const [min, max] = tempoRange(grooveOf(get().grooveId))
    const next = Math.min(max, Math.max(min, Math.round(bpm)))
    // the chart keeps its tempo, but not a ramp's: its top is the chart's own tempo
    if (get().grooveId === CHART_ID && !get().ramp) set({ chart: { ...get().chart, bpm: next } })
    change({ bpm: next })
  },
  setLoop: (loop: boolean) => change({ loop }),
  /** One scale under every chord: a lick's or a session's, or the Scale menu's (P10-T6). */
  setScale(scale: ScaleId) {
    if (!scalesOf(grooveOf(get().grooveId)).includes(scale)) return
    set({ scale, chordScales: false })
    // the player's scheduled chord changes read it (P10-T6)
    if (get().playing) audio.engine()?.groove().update(settings())
  },
  /** The Scale menu's "Each chord's scale" (P10-T6): `setScale` turns it off. */
  eachChordsScale: () => change({ chordScales: true }),
  setWheels: (wheels: Wheels) => set({ wheels }),
  /** Starts or ends a Today block's dark keys (P12-T1: src/state/apply.ts, the Help menu). */
  setDark(dark: boolean) {
    clearTimeout(peekTimer)
    set({ dark, peek: false })
  },
  /** Show the keys (P12-T1): a dark block's keys at the saved level for one bar at the tempo. */
  peek() {
    if (!get().dark) return
    clearTimeout(peekTimer)
    set({ peek: true })
    peekTimer = setTimeout(() => set({ peek: false }), (BEATS_PER_BAR * 60_000) / get().bpm)
  },
  /**
   * Comp's progression (null: the groove's own chords), in the key with tonic `tonic` when given.
   * A playing groove stops: a run starts from Play, with its count-in.
   */
  setProg(prog: string | null, tonic?: number) {
    if (get().playing) groove.stop()
    set({ prog, ...(tonic === undefined ? {} : { tonic }) })
    // a ramp climbs one progression: another starts it again, none ends it
    if (get().ramp) groove.setRamp(prog !== null)
  },
  /**
   * Comp's tempo ramp: on, the tempo starts low, or at `from` if that's between its start and the
   * groove's own; off, it's the groove's own again.
   */
  setRamp(ramp: boolean, from = 0) {
    const { tempo } = grooveOf(get().grooveId)
    set({ ramp })
    groove.setBpm(ramp ? Math.min(tempo, Math.max(rampStart(tempo), from)) : tempo)
  },
  setRamps: (ramps: Readonly<Record<string, number>>) => set({ ramps }),
  /** Comp's ladder step: applies from the next Play. */
  setStep: (step: CompStep) => set({ step }),
  /** Comp's rhythm pattern (null: on the changes). A playing groove stops, as for setProg. */
  setRhythm(rhythm: string | null) {
    if (get().playing) groove.stop()
    set({ rhythm })
  },
  /**
   * Comp's two hands: on, the split comes on too. A playing groove stops, as for setRhythm:
   * swapping the bass part mid-play could strand a note.
   */
  setTwoHand(twoHand: boolean) {
    if (get().playing) groove.stop()
    if (twoHand && !useAudioStore.getState().layout.split) {
      audio.setSplit(true)
      splitForTwoHand = true
    } else if (!twoHand && splitForTwoHand) audio.setSplit(false) // as it was before
    if (!twoHand) splitForTwoHand = false
    set({ twoHand })
  },
  /** The drum kit, null for the groove's own; a playing groove switches at its next hit. */
  setKit: (kit: KitId | null) => change({ kit }),
  setKitSet: (kitSet: KitSetId) => change({ kitSet }),
  setBrushes: (brushes: BrushSetId) => change({ brushes }),
  setBandMix: (bandMix: BandMixId) => change({ bandMix }),
  /** Applies from the next play. */
  setCountIn: (countIn: boolean) => set({ countIn }),
  /** The saved chart, as loaded (src/state/settings.ts). */
  setChart: (chart: JamChart) => set({ chart }),
  /**
   * The chart's text. A playing chart stops: its new bars would strand the old ones' notes (a pad,
   * a broken chord), and restarting on every key typed would be worse.
   */
  setChartText(text: string) {
    if (get().grooveId === CHART_ID && get().playing) groove.stop()
    set({ chart: { ...get().chart, text } })
  },
  /** The chart's mode (the Key menu's tonic is `setTonic`): its own pentatonic, from the top. */
  setChartMode(mode: JamChart['mode']) {
    if (mode === get().chart.mode) return
    set({ chart: { ...get().chart, mode } })
    if (get().grooveId === CHART_ID) set({ scale: jamChart().groove.soloScale })
    restartChart()
  },
  /**
   * How the chart's chords play, and the groove under it (null: the chords alone). A playing chart
   * starts again from the top: the bars already scheduled hold the old style's notes, whose ends a
   * bar of the new one wouldn't send (P7-T9).
   */
  setChartStyle(style: JamChart['style']) {
    set({ chart: { ...get().chart, style } })
    restartChart()
  },
  setChartBacking(backing: string | null) {
    set({ chart: { ...get().chart, backing } })
    restartChart()
  },
}

// The engine stops the groove itself when the audio context stops running. When sound starts,
// the transport takes the shown tempo, for a synced wobble, and the engine the solo scale the keys
// show, for "Next scale tone" bends, which it takes again on any groove change (the engine skips
// one it has). While a groove that follows its chords plays, the player sends each chord's at its
// change too (P10-T6).
// shortcut: a key change while playing sends the new key's at once, and the bars already scheduled
// (up to a bar and a half) still change to the old key's chords, as their notes do (shownTick).
const sendScale = () => audio.engine()?.setSoloScale(shownHarmony().soloScale)
useAudioStore.subscribe((s, prev) => {
  if (s.status !== 'running' && get().playing) set({ playing: false, hear: false })
  // the split moves two hands' bass part in or out: as setTwoHand, a playing groove stops
  if (s.layout.split !== prev.layout.split && get().twoHand && get().playing) groove.stop()
  if (s.status === 'running' && prev.status !== 'running') {
    audio.engine()?.setTempo(get().bpm)
    sendScale()
  }
})
useGrooveStore.subscribe((s, prev) => {
  sendScale()
  // something else to play: a press still waiting for sound was for the last one
  if (s.grooveId !== prev.grooveId || s.tonic !== prev.tonic || s.prog !== prev.prog) audio.drop()
  // the chart's key is the one chosen while it's the groove (a replay sets it too)
  if (s.grooveId === CHART_ID && s.tonic !== s.chart.tonic)
    set({ chart: { ...s.chart, tonic: s.tonic } })
})

// The audio controller and the Zustand store the UI reads. It doesn't import Tone.js: the
// engine (src/audio/tone/engine.ts) loads on the first click or key press, because browsers
// only let audio start after a user gesture, and importing Tone creates its AudioContext.
// MIDI notes aren't gestures, so a keyboard alone can't start audio; the UI says so.
//
// The store changes on status, layout and knob changes, never per note (except the one note
// that sets the split point).

import { create } from 'zustand'
import {
  BEND_FEELS,
  DEFAULT_EXPRESSION,
  setBendFeel,
  type BendFeelId,
  type ExpressionSettings,
} from '../audio/expression.ts'
import type { LatencyReadout } from '../audio/latency.ts'
import {
  defaultKnobs,
  DEFAULT_JAZZ_SET,
  DEFAULT_SOUND_SET,
  getPreset,
  JAZZ_SETS,
  PRESETS,
  setJazzSet,
  setSoundSet,
  SOUND_SETS,
  type JazzSetId,
  type SoundSetId,
} from '../audio/presets/index.ts'
import type { KnobValues, PresetId } from '../audio/presets/types.ts'
import type { ContextState, Engine } from '../audio/tone/engine.ts'
import {
  clampOctave,
  clampSplitNote,
  DEFAULT_LAYOUT,
  type KeyboardLayout,
  type ZoneId,
} from '../audio/zones.ts'
import {
  clampLevel,
  DEFAULT_MIXER,
  type Channel,
  type ChannelLevel,
  type MixerSettings,
} from '../audio/mixer.ts'
import type { InputEvent } from '../input/types.ts'

export type AudioStatus = 'off' | 'starting' | 'running' | 'suspended' | 'failed' | 'unsupported'

export interface AudioState {
  status: AudioStatus
  error: string | null
  layout: KeyboardLayout
  /** Waiting for a key press to set the split point. */
  learningSplit: boolean
  knobs: Record<PresetId, KnobValues>
  /** Pedal mode and bend settings. */
  expression: ExpressionSettings
  /** Levels and mutes for the groove's parts and your synth (P1-T6). */
  mixer: MixerSettings
  /** A note arrived while audio was off: tell the user to click. */
  notesWaiting: boolean
  latency: LatencyReadout | null
  latencyHint: string | null
  /** Sound ran on an earlier visit (saved settings), so the page can say a click brings it back. */
  startedBefore: boolean
  /** P7-T6's taste round: which candidate voicing of the sounds plays. */
  soundSet: SoundSetId
  /** P10-T3's taste round: which candidate voicing of the jazz backing plays. */
  jazzSet: JazzSetId
  /** P7-T7's taste round: which candidate bend feel the leads play with. */
  bendFeel: BendFeelId
}

/** What saved settings restore (src/state/settings.ts). */
export type RestoredSound = Pick<
  AudioState,
  'layout' | 'knobs' | 'expression' | 'mixer' | 'startedBefore'
>

/**
 * P7-T6's audition of three sound sets. shortcut: kept in localStorage, outside the settings and
 * the backup, as P4-T7's degree colours were; the pick becomes the presets and this goes.
 */
const SOUND_SET_KEY = 'keyflow-sound-set'
function storedSoundSet(): SoundSetId {
  let id: SoundSetId = DEFAULT_SOUND_SET
  try {
    const s = localStorage.getItem(SOUND_SET_KEY)
    if (SOUND_SETS.some((x) => x.id === s)) id = s as SoundSetId
  } catch {
    // no storage (tests in node, a locked-down browser)
  }
  setSoundSet(id) // before anything builds a sound
  return id
}

// shortcut: localStorage, as the sound set: a taste round's pick, gone once it ships
const JAZZ_SET_KEY = 'keyflow-jazz-set'
function storedJazzSet(): JazzSetId {
  let id: JazzSetId = DEFAULT_JAZZ_SET
  try {
    const s = localStorage.getItem(JAZZ_SET_KEY)
    if (JAZZ_SETS.some((x) => x.id === s)) id = s as JazzSetId
  } catch {
    // no storage (tests in node, a locked-down browser)
  }
  setJazzSet(id) // before anything builds a sound
  return id
}

// shortcut: localStorage, as the sound set: a taste round's pick, gone once it ships
const BEND_FEEL_KEY = 'keyflow-bend-feel'
function storedBendFeel(): BendFeelId {
  let id: BendFeelId = BEND_FEELS[0].id
  try {
    const s = localStorage.getItem(BEND_FEEL_KEY)
    if (BEND_FEELS.some((x) => x.id === s)) id = s as BendFeelId
  } catch {
    // no storage (tests in node, a locked-down browser)
  }
  setBendFeel(id)
  return id
}

const hasWebAudio = () =>
  typeof window !== 'undefined' &&
  (typeof window.AudioContext === 'function' ||
    typeof (window as { webkitAudioContext?: unknown }).webkitAudioContext === 'function')

export const useAudioStore = create<AudioState>(() => ({
  status: hasWebAudio() ? 'off' : 'unsupported',
  error: null,
  layout: DEFAULT_LAYOUT,
  learningSplit: false,
  knobs: Object.fromEntries(PRESETS.map((p) => [p.id, defaultKnobs(p)])) as Record<
    PresetId,
    KnobValues
  >,
  expression: DEFAULT_EXPRESSION,
  mixer: DEFAULT_MIXER,
  notesWaiting: false,
  latency: null,
  latencyHint: null,
  startedBefore: false,
  soundSet: storedSoundSet(),
  jazzSet: storedJazzSet(),
  bendFeel: storedBendFeel(),
}))

let engine: Engine | null = null
let loading: Promise<void> | null = null
// Notes pressed while audio is starting (e.g. the on-screen key whose click started it). Still
// held when sound first runs, they play then.
const pendingNotes = new Map<number, number>()
// Mirrors learningSplit for the hot path. The key that sets the split doesn't sound, and
// neither does its note-off.
let learningSplit = false
const swallowed = new Set<number>()

const set = useAudioStore.setState
const get = useAudioStore.getState

// outputLatency can read differently a moment after the device opens; read it again then.
const LATENCY_REREAD_MS = 1000

function onContextState(state: ContextState) {
  if (state === 'running') {
    set({ status: 'running', notesWaiting: false })
    playPending()
    refreshLatency()
    setTimeout(refreshLatency, LATENCY_REREAD_MS)
  } else if (state === 'suspended') {
    // Before the first resume succeeds this is still "starting", not a pause.
    if (get().status !== 'starting') set({ status: 'suspended' })
  } else set({ status: 'failed', error: 'The browser closed the audio output.' })
}

function playPending() {
  if (!engine) return
  const time = performance.now()
  for (const [note, velocity] of pendingNotes) {
    engine.handle({ kind: 'noteOn', note, velocity, time, source: 'onscreen' })
  }
  pendingNotes.clear()
}

function refreshLatency() {
  if (engine) set({ latency: engine.latency(), latencyHint: engine.latencyHint() })
}

function noteWaiting() {
  if (!get().notesWaiting) set({ notesWaiting: true })
}

export const audio = {
  /**
   * Starts audio, or resumes it if the browser hasn't let it run yet or paused it. Call from a
   * user gesture; safe to call repeatedly. The returned promise may never settle when the call
   * didn't come with user activation, so callers don't wait on it.
   */
  start(): Promise<void> {
    const { status } = get()
    if (status === 'unsupported') return Promise.resolve()
    if (engine) return engine.state() === 'running' ? Promise.resolve() : engine.resume()
    if (loading) return loading
    set({ status: 'starting', error: null })
    loading = import('../audio/tone/engine.ts')
      .then(({ createEngine }) => {
        const { layout, knobs, expression, mixer } = get()
        engine = createEngine({ layout, knobs, expression, mixer, onStateChange: onContextState })
        loading = null
        onContextState(engine.state())
      })
      .catch((err: unknown) => {
        loading = null
        pendingNotes.clear()
        set({ status: 'failed', error: err instanceof Error ? err.message : String(err) })
      })
    return loading
  },

  /** Input bus listener (hot path). */
  handle(event: InputEvent) {
    if (learningSplit && event.kind === 'noteOn') {
      learningSplit = false
      swallowed.add(event.note)
      set({ learningSplit: false })
      setLayout({ ...get().layout, splitNote: clampSplitNote(event.note) })
      return
    }
    if (event.kind === 'noteOff' && swallowed.delete(event.note)) return
    if (engine) {
      engine.handle(event) // drops note-ons itself while the context isn't running
      if (engine.state() === 'running') return
    }
    if (get().status === 'starting') {
      if (event.kind === 'noteOn') pendingNotes.set(event.note, event.velocity)
      else if (event.kind === 'noteOff') pendingNotes.delete(event.note)
    } else if (event.kind === 'noteOn') noteWaiting()
  },

  setSplit(on: boolean) {
    setLayout({ ...get().layout, split: on })
    if (!on) audio.learnSplit(false)
  },

  setSplitNote(note: number) {
    setLayout({ ...get().layout, splitNote: clampSplitNote(note) })
  },

  /** The next key pressed sets the split point (it becomes the main sound's lowest key). */
  learnSplit(on: boolean) {
    learningSplit = on
    set({ learningSplit: on })
  },

  setZonePreset(zone: ZoneId, id: PresetId) {
    getPreset(id) // throws on an unknown id
    const { layout } = get()
    setLayout({ ...layout, [zone]: { ...layout[zone], presetId: id } })
  },

  /** Plays a sound set from now on: every sound is rebuilt, and what they held is let go. */
  setSoundSet(id: SoundSetId) {
    if (id === get().soundSet) return
    setSoundSet(id)
    try {
      localStorage.setItem(SOUND_SET_KEY, id)
    } catch {
      // not kept; the sounds still change
    }
    set({ soundSet: id })
    engine?.rebuildSounds()
  },

  /** Plays a jazz set from now on: the sounds and the brushes are rebuilt, as for a sound set. */
  setJazzSet(id: JazzSetId) {
    if (id === get().jazzSet) return
    setJazzSet(id)
    try {
      localStorage.setItem(JAZZ_SET_KEY, id)
    } catch {
      // not kept; the sounds still change
    }
    set({ jazzSet: id })
    engine?.rebuildSounds()
  },

  /** Read at each bend and note, so it applies from the next one, with no rebuild. */
  setBendFeel(id: BendFeelId) {
    setBendFeel(id)
    try {
      localStorage.setItem(BEND_FEEL_KEY, id)
    } catch {
      // not kept; the feel still changes
    }
    set({ bendFeel: id })
  },

  setZoneOctave(zone: ZoneId, octave: number) {
    const { layout } = get()
    setLayout({ ...layout, [zone]: { ...layout[zone], octave: clampOctave(octave) } })
  },

  setKnob(presetId: PresetId, id: string, value: number) {
    const { knobs } = get()
    set({ knobs: { ...knobs, [presetId]: { ...knobs[presetId], [id]: value } } })
    engine?.setKnob(presetId, id, value)
  },

  setExpression(patch: Partial<ExpressionSettings>) {
    const expression = { ...get().expression, ...patch }
    set({ expression })
    engine?.setExpression(expression)
  },

  setChannel(channel: Channel, patch: Partial<ChannelLevel>) {
    const { mixer } = get()
    const next = { ...mixer.channels[channel], ...patch }
    setMixer({
      ...mixer,
      channels: { ...mixer.channels, [channel]: { ...next, db: clampLevel(next.db) } },
    })
  },

  /** Mutes the groove bass while the split is on. */
  setYouPlayBass(youPlayBass: boolean) {
    setMixer({ ...get().mixer, youPlayBass })
  },

  /** Applies saved settings, to the engine too if sound already started. */
  restore(saved: RestoredSound) {
    set(saved)
    if (!engine) return
    engine.setLayout(saved.layout)
    engine.setExpression(saved.expression)
    engine.setMixer(saved.mixer)
    for (const [presetId, values] of Object.entries(saved.knobs)) {
      for (const [id, value] of Object.entries(values))
        engine.setKnob(presetId as PresetId, id, value)
    }
  },

  refreshLatency,

  /** Dev tools only. */
  engine: () => engine,
}

function setMixer(mixer: MixerSettings) {
  set({ mixer })
  engine?.setMixer(mixer)
}

function setLayout(layout: KeyboardLayout) {
  set({ layout })
  engine?.setLayout(layout)
}

/**
 * Starts audio on any click, tap or key press until it runs, and resumes it the same way if
 * the browser pauses it later. Capture phase, so it runs before the piano's own handlers.
 */
export function attachAudioUnlock(target: Window): () => void {
  const unlock = () => {
    const { status } = get()
    if (status === 'off' || status === 'starting' || status === 'suspended') void audio.start()
  }
  target.addEventListener('pointerdown', unlock, true)
  target.addEventListener('keydown', unlock, true)
  return () => {
    target.removeEventListener('pointerdown', unlock, true)
    target.removeEventListener('keydown', unlock, true)
  }
}

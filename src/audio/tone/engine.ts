// The live audio engine. Loaded with a dynamic import on the first click or key press
// (src/state/audio.ts): importing Tone.js creates its AudioContext, so loading it later means
// no context exists before a user gesture. Tone's default context is the one context
// (latencyHint "interactive", the Tone default).
//
// Hot path: the input bus calls handle() synchronously; notes start at Tone.immediate(). The
// zone router (src/audio/zones.ts) picks the zone and pitch from the engine's own copy of the
// layout, never the store.
//
// The pedal and bends (src/audio/expression.ts): sustain holds both sounds; bends and
// glide-hold move only the main sound, the hand playing the lead (decisions log, P0-T7). At
// "to next scale tone" the main sound bends in steps of the solo scale, the engine's own copy.

import * as Tone from 'tone'
import type { InputEvent } from '../../input/types.ts'
import {
  bendRampSeconds,
  currentBendFeel,
  createExpression,
  type ExpressionSettings,
  type ExpressionTargets,
} from '../expression.ts'
import { readClock, readLatency, type ClockPair, type LatencyReadout } from '../latency.ts'
import { defaultKnobs, getPreset, LAB_SYNTH } from '../presets/index.ts'
import type { KnobValues, Preset, PresetId } from '../presets/types.ts'
import { createZoneRouter, ZONE_IDS, type KeyboardLayout, type ZoneId } from '../zones.ts'
import { createGroovePlayer, type GroovePart, type GroovePlayer } from './groove.ts'
import { createInstrument, type Instrument } from './instrument.ts'
import { createMaster } from './master.ts'
import {
  createMixBuses,
  GROOVE_PART_DB,
  MIX_RAMP_S,
  setMixGains,
  type GroovePartPreset,
} from './mixer.ts'
import { channelGains, CHANNELS, type Channel, type MixerSettings } from '../mixer.ts'

export type ContextState = 'running' | 'suspended' | 'closed'
/** What plays the ear prompts: the Grand Piano, or EP Keys while it loads or if it failed. */
export type CueSound = 'ep-keys' | 'grand-piano'

export interface EngineOptions {
  layout: KeyboardLayout
  knobs: Record<PresetId, KnobValues>
  expression: ExpressionSettings
  mixer: MixerSettings
  onStateChange(state: ContextState): void
}

export interface Engine {
  handle(event: InputEvent): void
  state(): ContextState
  resume(): Promise<void>
  setLayout(layout: KeyboardLayout): void
  /** Levels and mutes (src/audio/mixer.ts); "you play bass" applies while the split is on. */
  setMixer(mixer: MixerSettings): void
  /** Dev tools: each channel bus's gain once its ramp is done. */
  mixGains(): Record<Channel, number>
  setKnob(presetId: PresetId, id: string, value: number): void
  setExpression(settings: ExpressionSettings): void
  /** Dev tools: what the pedal and bends are doing now. */
  expression(): ExpressionTargets
  /**
   * Rebuilds every instrument from getPreset after the sound set changed (P7-T6's taste round),
   * releasing what they held: the zones', the groove's and the cues' (the sampled piano stays).
   */
  rebuildSounds(): void
  /** The solo scale's pitch classes, which "to next scale tone" bends count steps of. */
  setSoloScale(scale: readonly number[]): void
  /** Dev tools: the pitch classes the main sound's bends count steps of, or null in semitones. */
  bendScale(): readonly number[] | null
  releaseAll(): void
  latency(): LatencyReadout
  latencyHint(): string
  /** The audio clock against performance time (src/audio/latency.ts, readClock). */
  clock(): ClockPair
  /**
   * Schedules metronome clicks at audio-clock times (s), the first of every `accentEvery`
   * higher. Returns a function that stops and removes them.
   */
  playClicks(times: readonly number[], accentEvery: number): () => void
  /**
   * Plays an ear prompt (P4-T4) on its own instrument of `sound`, into your synth's channel so no
   * groove mix setting can mute it: notes at seconds from now. A sound still loading (the Grand
   * Piano, P4-T10) plays on EP Keys instead, for the whole prompt. Returns a function that stops it.
   */
  playCue(
    notes: readonly { note: number; at: number; dur: number; velocity: number }[],
    sound: CueSound,
  ): () => void
  /** Starts loading a prompt sound: true once it can play, false if it never will. */
  loadCue(sound: CueSound): Promise<boolean>
  /**
   * Plays notes as playCue does, on a Lab Synth of its own set to `knobs` (Match this sound's
   * target, P6-T7): your Lab Synth's knobs never reach it, nor its yours.
   */
  playPatch(
    notes: readonly { note: number; at: number; dur: number; velocity: number }[],
    knobs: KnobValues,
  ): () => void
  /**
   * Dev tools: pitches a zone's instruments hold (including presets switched away from), or the
   * ear prompt's (one sound's, given as `cue:<sound>`).
   */
  heldCount(zone: ZoneId | 'cue' | `cue:${CueSound}`): number
  currentTime(): number
  /** The groove player (src/audio/tone/groove.ts), built with its instruments on first use. */
  groove(): GroovePlayer
  /** The transport tempo, which a synced wobble follows even with no groove playing. */
  setTempo(bpm: number): void
}

function toState(s: string): ContextState {
  // "interrupted" (Safari) and anything else not running counts as suspended.
  return s === 'running' ? 'running' : s === 'closed' ? 'closed' : 'suspended'
}

export function createEngine(options: EngineOptions): Engine {
  const context = Tone.getContext()
  // Knob values for instruments not built yet; the Grand Piano has none.
  const knobs: Partial<Record<Preset['id'], KnobValues>> = { ...options.knobs }
  const master = createMaster()
  let layout = options.layout
  let mixer = options.mixer
  const buses = createMixBuses(master.input, channelGains(mixer, layout.split))
  const applyMix = () => setMixGains(buses, channelGains(mixer, layout.split), Tone.immediate())
  // One instance per zone and preset, so both zones can play the same preset without sharing
  // voices. Kept once built, so switching back doesn't rebuild. Built on layout changes, never
  // on a note.
  const instruments = new Map<string, Instrument>()
  const retiring = new Set<Instrument>()
  const instrumentFor = (zone: ZoneId | 'cue', id: Preset['id']) => {
    const key = `${zone}:${id}`
    let instrument = instruments.get(key)
    if (!instrument) {
      instrument = createInstrument(getPreset(id), knobs[id] ?? {}, buses.channels.you)
      instruments.set(key, instrument)
    }
    return instrument
  }
  // Both zones are built up front, so turning the split on doesn't build anything.
  const current: Record<ZoneId, Instrument> = {
    main: instrumentFor('main', layout.main.presetId),
    left: instrumentFor('left', layout.left.presetId),
  }
  /** Match this sound's target (P6-T7), built on first use. */
  let patch: Instrument | null = null
  /**
   * Plays a prompt's notes (s from now) on `cue`, stepped by timers, each note at
   * Tone.immediate(), so stopping is clearing them and releasing: notes scheduled ahead on the
   * audio clock couldn't be taken back. Not the live path, so a timer's few ms of lateness don't
   * matter.
   */
  const playOn = (
    cue: Instrument,
    notes: readonly { note: number; at: number; dur: number; velocity: number }[],
  ) => {
    const at = (s: number, fn: () => void) =>
      window.setTimeout(() => state === 'running' && fn(), s * 1000)
    const timers = notes.flatMap((n) => [
      at(n.at, () => cue.noteOn(n.note, n.velocity, Tone.immediate())),
      at(n.at + n.dur, () => cue.noteOff(n.note, Tone.immediate())),
    ])
    return () => {
      timers.forEach(clearTimeout)
      cue.releaseAll(Tone.immediate())
    }
  }
  const router = createZoneRouter()
  let state = toState(context.state)
  const expression = createExpression(options.expression)
  let applied = expression.targets()
  // shortcut: chromatic (1-semitone steps) until the groove store sends the solo scale, which it
  // does as sound starts; take it in EngineOptions if a bend can come before that.
  let soloScale: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  const bendScale = () => (expression.settings().bendSemitones === 'scale' ? soloScale : null)
  /** A chord's scale that came in under a bend held (P10-T6), taken once it's back at 0. */
  let heldScale: readonly number[] | null = null
  /** A new solo scale from `time`; one it already has changes nothing. */
  function takeScale(scale: readonly number[], time: number) {
    heldScale = null
    if (scale.length === soloScale.length && scale.every((p, i) => p === soloScale[i])) return
    soloScale = scale
    current.main.setBendScale(bendScale(), applied.bend, time)
  }
  /** A groove's chord change (P10-T6): under a bend held it waits, so the bent note doesn't jump. */
  function chordScale(scale: readonly number[], time: number) {
    if (applied.bend === 0) takeScale(scale, time)
    else heldScale = scale
  }

  /** Sends what changed to the instruments. */
  function apply(next: ExpressionTargets) {
    const now = Tone.immediate()
    if (next.sustain !== applied.sustain) {
      for (const zone of ZONE_IDS) current[zone].setSustain(next.sustain, now)
    }
    if (next.glideHold !== applied.glideHold) current.main.setGlideHold(next.glideHold)
    if (next.bend !== applied.bend) {
      // shortcut: measured from the last target, not where a cut-short ramp got to, so a quick
      // tap returns over the full distance's time; upgrade if short taps feel sluggish.
      const lead = current.main.preset
      const feel = lead.kind === 'lead' && lead.bendFeel ? currentBendFeel() : undefined
      const ramp = bendRampSeconds(applied.bend, next.bend, expression.settings(), feel)
      current.main.bend(next.bend, now, ramp)
    }
    applied = next
    if (applied.bend === 0 && heldScale) takeScale(heldScale, now)
  }

  /** An instrument becoming a zone's sound takes up the pedal and bend state as it is. */
  function adopt(zone: ZoneId, instrument: Instrument) {
    const now = Tone.immediate()
    instrument.setSustain(applied.sustain, now)
    instrument.setGlideHold(zone === 'main' && applied.glideHold)
    instrument.setBendScale(
      zone === 'main' ? bendScale() : null,
      zone === 'main' ? applied.bend : 0,
      now,
    )
  }

  // The groove's own instruments, apart from the zones: the pedal and bends never reach them.
  // They're in `instruments`, so knob changes (your bass and EP Keys sound) and
  // releaseAll reach them too.
  let groovePlayer: GroovePlayer | null = null
  /** Whether a sound's preset is still what the current sets voice (its level aside: a part's is its own). */
  const sameVoicing = (p: Preset) =>
    JSON.stringify({ ...getPreset(p.id), levelDb: 0 }) === JSON.stringify({ ...p, levelDb: 0 })
  // Each sound once, built when a groove first plays it; the jazz backing's have no saved knobs.
  const part = (id: GroovePartPreset, channel: GroovePart) => {
    const key = `groove:${id}`
    const built = instruments.get(key)
    if (built) return built
    const preset = { ...getPreset(id), levelDb: GROOVE_PART_DB[id] }
    const values = knobs[id] ?? defaultKnobs(preset)
    const instrument = createInstrument(preset, values, buses.channels[channel])
    instruments.set(key, instrument)
    return instrument
  }
  function groove() {
    if (groovePlayer) return groovePlayer
    groovePlayer = createGroovePlayer({
      part,
      destination: buses.channels.drums,
      click: buses.groove,
      onStart(time) {
        for (const instrument of instruments.values()) instrument.restartLfo(time)
      },
      onScale: chordScale,
    })
    return groovePlayer
  }

  const resume = () => Tone.start().catch(() => {}) // retried on the next gesture

  const releaseAll = () => {
    const now = Tone.immediate()
    for (const instrument of instruments.values()) instrument.releaseAll(now)
    patch?.releaseAll(now)
    router.releaseAll()
  }

  context.on('statechange', () => {
    const next = toState(context.state)
    if (next === state) return
    state = next
    // Notes held across a suspension would play stale on resume; so would the groove.
    if (state !== 'running') {
      groovePlayer?.stop()
      releaseAll()
    }
    options.onStateChange(state)
  })

  // Not awaited: without user activation (a touch still held down, Escape), resume() may never
  // settle. The statechange listener reports when it runs; later gestures call resume() again.
  void resume()

  return {
    handle(event) {
      switch (event.kind) {
        case 'noteOn': {
          // While suspended, currentTime is frozen: the note would pile up and play on resume.
          // A dropped note-on leaves no route, so its note-off is ignored too.
          if (state !== 'running') break
          const route = router.noteOn(event.note, layout)
          if (route) current[route.zone].noteOn(route.note, event.velocity, Tone.immediate())
          break
        }
        case 'noteOff': {
          // Follows the route of its note-on, whatever the layout is now.
          const route = router.noteOff(event.note)
          if (route) current[route.zone].noteOff(route.note, Tone.immediate())
          break
        }
        case 'pedal':
          apply(expression.pedal(event.down))
          break
        case 'bend':
          apply(expression.bend(event.source, event.semitones))
          break
      }
    },
    state: () => state,
    resume,
    setLayout(next) {
      for (const zone of ZONE_IDS) {
        const id = next[zone].presetId
        if (id === current[zone].preset.id) continue
        current[zone].releaseAll(Tone.immediate())
        router.releaseZone(zone)
        current[zone] = instrumentFor(zone, id)
        adopt(zone, current[zone])
      }
      // A new split point or octave applies to the next note-on; held notes keep their routes.
      const splitChanged = next.split !== layout.split
      layout = next
      if (splitChanged) applyMix() // "you play bass" follows the split
    },
    setMixer(next) {
      mixer = next
      applyMix()
    },
    mixGains() {
      const at = Tone.immediate() + 2 * MIX_RAMP_S
      return Object.fromEntries(
        CHANNELS.map((c) => [c, buses.channels[c].gain.getValueAtTime(at)]),
      ) as Record<Channel, number>
    },
    setKnob(presetId, id, value) {
      knobs[presetId] = { ...knobs[presetId], [id]: value }
      for (const instrument of instruments.values())
        if (instrument.preset.id === presetId) instrument.setKnob(id, value)
    },
    setExpression(settings) {
      const before = bendScale()
      const next = expression.setSettings(settings)
      if (bendScale() !== before) {
        // The bend held changes units (semitones or scale steps): jump, as a ramp between
        // the two means nothing.
        current.main.setBendScale(bendScale(), next.bend, Tone.immediate())
        applied = { ...applied, bend: next.bend }
      }
      apply(next)
    },
    expression: () => applied,
    rebuildSounds() {
      // A look-ahead on, past the groove notes the transport has already handed over (as the
      // groove's stop does): a release before a note's attack does nothing.
      const at = Tone.immediate() + Tone.getContext().lookAhead
      const old: Instrument[] = []
      for (const [key, instrument] of instruments) {
        // Lab Synth no set voices, and a sampled sound only when its voicing changed (the ear
        // prompts' piano never; the comping grand on some jazz set switches): a new one loads its
        // files again, and drops its notes until then.
        // shortcut: the comping grand's chords drop out while a changed one loads (cached files, a
        // beat or so); keep the old one playing until the new one is ready if that's heard.
        if (
          instrument.preset.kind === 'lab' ||
          (instrument.preset.kind === 'sampled' && sameVoicing(instrument.preset))
        )
          continue
        instrument.releaseAll(at)
        old.push(instrument)
        retiring.add(instrument)
        instruments.delete(key)
      }
      // shortcut: the old ones go once their releases are done (the comping grand's room tail, the
      // longest, about 2.4 s); a
      // switch is a rare, deliberate act in the taste round, so no tail is cross-faded, and an ear
      // prompt playing through it goes silent at the dispose; keep the cue's instrument if that shows
      window.setTimeout(() => {
        for (const i of old) {
          retiring.delete(i)
          i.dispose()
        }
      }, 3000)
      for (const zone of ZONE_IDS) {
        router.releaseZone(zone)
        current[zone] = instrumentFor(zone, current[zone].preset.id)
        adopt(zone, current[zone])
      }
      groovePlayer?.rebuilt()
    },
    setSoloScale(scale) {
      takeScale(scale, Tone.immediate())
    },
    bendScale,
    releaseAll,
    latency: () => readLatency(context.rawContext),
    latencyHint: () => String(context.latencyHint),
    clock: () => readClock(context.rawContext, performance.now(), Tone.immediate()),
    playClicks(times, accentEvery) {
      // Through the master like every sound, so the offset includes its 6 ms.
      const click = new Tone.Synth({
        oscillator: { type: 'sine' },
        envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.01 },
        volume: -10,
      }).connect(master.input)
      times.forEach((t, i) => click.triggerAttackRelease(i % accentEvery ? 880 : 1760, 0.03, t))
      return () => click.dispose()
    },
    loadCue: (sound) => instrumentFor('cue', sound).loaded ?? Promise.resolve(true),
    playCue(notes, sound) {
      const wanted = instrumentFor('cue', sound)
      return playOn(wanted.ready?.() === false ? instrumentFor('cue', 'ep-keys') : wanted, notes)
    },
    playPatch(notes, values) {
      // Not in `instruments`, so setKnob's loop over them leaves it alone.
      patch ??= createInstrument(LAB_SYNTH, values, buses.channels.you)
      patch.releaseAll(Tone.immediate())
      for (const [id, value] of Object.entries(values)) patch.setKnob(id, value)
      patch.restartLfo(Tone.immediate()) // every play starts the wobble at the same point
      return playOn(patch, notes)
    },
    heldCount(zone) {
      let n = 0
      for (const [key, instrument] of instruments)
        if (key === zone || key.startsWith(`${zone}:`)) n += instrument.heldCount()
      for (const instrument of retiring) n += instrument.heldCount() // a set switch's old ones
      return n
    },
    currentTime: () => Tone.immediate(),
    groove,
    setTempo(bpm) {
      Tone.getTransport().bpm.value = bpm
    },
  }
}

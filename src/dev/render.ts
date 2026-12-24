// Dev-only: renders a preset offline (Tone.Offline) through the same instrument and master
// chain the live engine uses, and measures the result. Loaded on demand by devtools.ts, so the
// Tone import (which creates the live AudioContext) doesn't run at page load.

import * as Tone from 'tone'
import { defaultKnobs, getPreset } from '../audio/presets/index.ts'
import type { KnobValues, Preset } from '../audio/presets/types.ts'
import { channelGains, DEFAULT_MIXER, type MixerSettings } from '../audio/mixer.ts'
import type { BandMixId } from '../audio/mixer.ts'
import { createMixBuses, GROOVE_PART_DB, type GroovePartPreset } from '../audio/tone/mixer.ts'
import { createGroovePlayer, GROOVE_PARTS, type GroovePart } from '../audio/tone/groove.ts'
import type { Instrument } from '../audio/tone/instrument.ts'
import { createInstrument } from '../audio/tone/instrument.ts'
import {
  BEATS_PER_BAR,
  STEPS_PER_BEAT,
  type Groove,
  type Hit,
  type KitId,
} from '../grooves/groove.ts'
import { GROOVES } from '../grooves/library.ts'
import { CHART_ID } from '../grooves/chart.ts'
import { grooveOf } from '../state/groove.ts'
import { createMaster } from '../audio/tone/master.ts'
import { dropouts, onsetTime, pitchHz, windowStats, type WindowStats } from './signal.ts'

export interface RenderNote {
  note: number
  velocity: number
  /** Seconds from the start of the render. */
  on: number
  off: number
}

export interface RenderSpec {
  preset: Preset['id']
  knobs?: KnobValues
  notes: RenderNote[]
  /** Bends, as the engine sends them: semitones from center, sliding over `ramp` s. */
  bends?: { at: number; semitones: number; ramp: number }[]
  /** Pitch classes the bends count steps of ("to next scale tone"); semitones when unset. */
  bendScale?: number[]
  duration: number
  /** Transport tempo, for tempo-synced LFOs (the Wobble sync knob). Tone's default is 120. */
  bpm?: number
  /** Restarts a tempo-synced LFO here, as a groove starting at this time does. */
  lfoRestartAt?: number
  /** Through the full master chain (default), the master without its limiter, or straight. */
  master?: boolean | 'noLimiter'
  /** [from, to] in seconds; one WindowStats each. */
  windows?: [number, number][]
  /** Set to estimate each window's pitch (pitchHz in ./signal.ts), searching this range. */
  pitchRange?: [minHz: number, maxHz: number]
  /**
   * Seconds into the render at which the notes are sent. Notes timed before it arrive late, as
   * live input can in Chromium, whose clock moves on during a task: Tone clamps their times.
   */
  sendAt?: number
  /**
   * Output channels (default 1, which mixes stereo parts as their average). The audit renders 2 and
   * reads the left: the drums' noise is stereo, and averaging its two sides reads it ~3 dB low.
   */
  channels?: number
}

export interface RenderResult {
  sampleRate: number
  peak: number
  /** First sample above -60 dBFS, s. */
  onset: number | null
  windows: WindowStats[]
  /** Hz per window, when pitchRange is set. */
  pitches: (number | null)[]
}

/** Every channel of a render (P12-T6: the audit reads both sides, as panning makes them differ). */
const allChannels = (b: Tone.ToneAudioBuffer) =>
  Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i))

/** A preset render's samples (the first channel) and rate: the audit (./audit.ts) measures them its own way. */
export async function presetSamples(
  spec: RenderSpec,
  tries = 3,
): Promise<{ samples: Float32Array; channels: Float32Array[]; rate: number }> {
  let missed = false
  const preset = getPreset(spec.preset)
  const knobs = { ...defaultKnobs(preset), ...spec.knobs }
  const buffer = await Tone.Offline(
    async (context) => {
      if (spec.bpm !== undefined) context.transport.bpm.value = spec.bpm
      const master =
        spec.master === false ? null : createMaster({ limiter: spec.master !== 'noLimiter' })
      const instrument = createInstrument(
        preset,
        knobs,
        master ? master.input : Tone.getDestination(),
      )
      // a sampled preset plays once its files are in; under a loaded test run one can fail
      missed = (await instrument.loaded) === false
      // In time order, as live input arrives: the voice logic decides from the order of calls,
      // and a scale bend from the note sounding. At equal times: note-offs, bends, note-ons.
      const events = [
        ...spec.notes.flatMap((n) => [
          { time: n.on, rank: 2, send: () => instrument.noteOn(n.note, n.velocity, n.on) },
          { time: n.off, rank: 0, send: () => instrument.noteOff(n.note, n.off) },
        ]),
        ...(spec.bends ?? []).map((b) => ({
          time: b.at,
          rank: 1,
          send: () => instrument.bend(b.semitones, b.at, b.ramp),
        })),
      ]
      events.sort((x, y) => x.time - y.time || x.rank - y.rank)
      const send = () => {
        for (const e of events) e.send()
      }
      if (spec.lfoRestartAt !== undefined) instrument.restartLfo(spec.lfoRestartAt)
      if (spec.bendScale) instrument.setBendScale(spec.bendScale, 0, 0)
      if (spec.sendAt === undefined) send()
      else context.setTimeout(send, spec.sendAt)
    },
    spec.duration,
    spec.channels ?? 1,
  )
  if (missed) {
    // A silent render would pass for a measurement: retry, then say so.
    if (tries > 1) return presetSamples(spec, tries - 1)
    throw new Error(`${spec.preset}: its samples didn't load`)
  }
  return {
    samples: buffer.getChannelData(0),
    channels: allChannels(buffer),
    rate: buffer.sampleRate,
  }
}

export async function renderPreset(spec: RenderSpec): Promise<RenderResult> {
  const { samples, rate } = await presetSamples(spec)
  const range = spec.pitchRange
  return {
    sampleRate: rate,
    peak: windowStats(samples, rate, 0, spec.duration).peak,
    onset: onsetTime(samples, rate, 0.001),
    windows: (spec.windows ?? []).map(([from, to]) => windowStats(samples, rate, from, to)),
    pitches: range
      ? (spec.windows ?? []).map(([from, to]) => pitchHz(samples, rate, from, to, ...range))
      : [],
  }
}

export interface GrooveRenderSpec {
  /** A groove id from src/grooves/library.ts, at its own key and tempo; or Jam's chart as set now. */
  groove: string
  /** One window per bar, in order. */
  bars: number
  /**
   * The bar of its arrangement it starts from (P14-T2), a whole number of passes through its chords;
   * default 0. The vamp took 3.9 s for 4 bars and 16.5 s for 8, so render long forms in parts.
   */
  from?: number
  /** The mixer, with the split on (so "you play bass" applies); all channels flat when unset. */
  mixer?: MixerSettings
  /** Starts with the count-in bar (window 0) when true. */
  countIn?: boolean
  /** Leaves the master's limiter out, to measure levels before it (the sound audit). */
  noLimiter?: boolean
  /**
   * Output channels (default 1, which mixes stereo parts as their average). The audit renders 2 and
   * reads the left: the drums' noise is stereo, and averaging its two sides reads it ~3 dB low.
   */
  channels?: number
  /** The drum kit (P7-T5); the groove's own when unset. */
  kit?: KitId
  /** shortcut: P12-T6's audition of band mixes; goes with the ones not picked. */
  bandMix?: BandMixId
  /** [from, to] in seconds: each window's pitch (pitchHz), searching `pitchRange`. */
  pitchWindows?: [number, number][]
  pitchRange?: [minHz: number, maxHz: number]
  /** Fields over the groove's own, to render a groove no library entry has yet (P10-T2's swung 8ths). */
  with?: Partial<Groove>
  /** [from, to] in seconds: the first time in each that the signal passes a quarter of its peak. */
  onsetWindows?: [number, number][]
}

/** The groove with its patterns turned to start at bar `from`; its chords stay. */
function startingAt(g: Groove, from: number): Groove {
  const at = from * BEATS_PER_BAR * STEPS_PER_BEAT
  const turn = <H extends Hit>(hits: H[], steps: number) =>
    hits.map((h) => ({ ...h, step: (h.step - (at % steps) + steps) % steps }))
  return {
    ...g,
    drums: Object.fromEntries(
      Object.entries(g.drums).map(([voice, p]) => {
        const k = at % p.length
        return [voice, [...p.slice(k), ...p.slice(0, k)]]
      }),
    ),
    bass: { ...g.bass, notes: turn(g.bass.notes, g.bass.steps) },
    chords: { ...g.chords, hits: turn(g.chords.hits, g.chords.steps) },
  }
}

/** A groove render's samples (the first channel), rate and bar length, s. */
export async function grooveSamples(
  spec: GrooveRenderSpec,
  tries = 3,
): Promise<{ samples: Float32Array; channels: Float32Array[]; rate: number; bar: number }> {
  const base =
    spec.groove === CHART_ID ? grooveOf(CHART_ID) : GROOVES.find((g) => g.id === spec.groove)
  if (!base) throw new Error(`Unknown groove ${spec.groove}`)
  const groove = startingAt({ ...base, ...spec.with }, spec.from ?? 0)
  const bar = (BEATS_PER_BAR * 60) / groove.tempo
  let missed = false
  const buffer = await Tone.Offline(
    async () => {
      const master = createMaster({ limiter: !spec.noLimiter })
      const buses = createMixBuses(master.input, channelGains(spec.mixer ?? DEFAULT_MIXER, true))
      const ids = GROOVE_PARTS[groove.parts ?? 'funk']
      const build = (id: GroovePartPreset, part: GroovePart) =>
        createInstrument(
          { ...getPreset(id), levelDb: GROOVE_PART_DB[id] },
          defaultKnobs(getPreset(id)),
          buses.channels[part],
        )
      const parts: Record<GroovePart, Instrument> = {
        bass: build(ids.bass, 'bass'),
        chords: build(ids.chords, 'chords'),
      }
      // the comping grand plays once its files are in, as a sampled preset's render (presetSamples)
      for (const p of Object.values(parts)) missed ||= (await p.loaded) === false
      await buses.band.ready // else the room renders silent
      createGroovePlayer({
        part: (_, part) => parts[part],
        destination: buses.channels.drums,
        click: buses.groove,
        onStart() {},
        band: buses.band,
      }).play(
        {
          groove,
          tonic: groove.key.tonic,
          bpm: groove.tempo,
          loop: true,
          countIn: spec.countIn ?? false,
          kit: spec.kit,
          bandMix: spec.bandMix,
        },
        () => {},
      )
    },
    spec.bars * bar + 0.2,
    spec.channels ?? 1,
  )
  if (missed) {
    if (tries > 1) return grooveSamples(spec, tries - 1)
    throw new Error(`${spec.groove}: its samples didn't load`)
  }
  return {
    samples: buffer.getChannelData(0),
    channels: allChannels(buffer),
    rate: buffer.sampleRate,
    bar,
  }
}

/** Renders a groove offline through the engine's mixer buses and master; peak per bar, and its dropouts. */
export async function renderGroove(spec: GrooveRenderSpec): Promise<{
  peak: number
  /** Each side's RMS over the render, dBFS (P12-T6: the band's spread). */
  sidesRmsDb: number[]
  bars: number[]
  dropouts: number
  pitches: (number | null)[]
  onsets: (number | null)[]
}> {
  const { samples, channels, rate, bar } = await grooveSamples(spec)
  // peaks and dropouts on every side (P12-T6: a spread band differs left and right)
  const bars = Array.from({ length: spec.bars }, (_, i) =>
    Math.max(...channels.map((c) => windowStats(c, rate, i * bar, (i + 1) * bar).peak)),
  )
  const range = spec.pitchRange ?? [40, 1000]
  const peak = Math.max(...bars)
  return {
    peak,
    sidesRmsDb: channels.map((c) => windowStats(c, rate, 0, c.length / rate).rmsDb),
    onsets: (spec.onsetWindows ?? []).map(([from, to]) => {
      const at = onsetTime(
        samples.subarray(Math.round(from * rate), Math.round(to * rate)),
        rate,
        peak / 4,
      )
      return at === null ? null : from + at
    }),
    bars,
    dropouts: Math.max(...channels.map((c) => dropouts(c, rate))),
    pitches: (spec.pitchWindows ?? []).map(([from, to]) =>
      pitchHz(samples, rate, from, to, ...range),
    ),
  }
}

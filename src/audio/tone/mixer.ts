// The mixer's buses (P1-T6): one Gain per channel. Drums, bass and chords go through the groove's
// fixed level; your synth goes straight to the master. The engine and the dev groove render
// build the same graph, so a render measures what the engine plays.

import * as Tone from 'tone'
import { dbToGain } from '../curves.ts'
import { CHANNELS, type BandMixId, type Channel } from '../mixer.ts'

/** The groove under your playing, before the mixer's own levels. */
export const GROOVE_LEVEL_DB = -3
/**
 * The groove's own bass and chords play at these levels (dB, as a preset's levelDb), not at their
 * presets' (P7-T6): your sounds' levels are set against the groove, so the groove's balance can't
 * follow them. Set to keep each part where it sat beside the drums before P7-T6's re-voicing; the
 * jazz backing's (P10-T3) to sit beside the brushes as the funk parts sit beside their kits.
 */
export const GROOVE_PART_DB = {
  'round-bass': -9,
  'ep-keys': -5.2,
  'upright-bass': -3,
  'mellow-ep': -9.4, // P12-T5: darker, so 0.6 dB up keeps its stem where it was
  'comp-grand': 9,
} as const
export type GroovePartPreset = keyof typeof GROOVE_PART_DB

/** Level changes slide this long, so a mute or a dragged slider doesn't click. */
export const MIX_RAMP_S = 0.02

export type Genre = 'funk' | 'jazz'

/** One of P12-T6's band mixes (BAND_MIXES): the shared room, the chords' high-pass, the spread. */
export interface BandMix {
  /** Today's (the control): the brushes' and the comping grand's own rooms stay on. */
  ownRooms: boolean
  /** Each bus's send into the shared room, a gain after its level and mute. The bass stays dry. */
  send: Record<Genre, { drums: number; chords: number }>
  /** Balance, −1 left … 1 right: the chords one way, the hats and ride the other. */
  pan: Record<Genre, { chords: number; cymbals: number }>
  /** The chords bus's high-pass (12 dB/oct), clearing the low mids under the bass. */
  chordsHighpassHz: number
  /** The room return's low-pass, its top (its high-pass is fixed at ROOM.highpassHz). */
  returnLowpassHz: number
}

const dry = { drums: 0, chords: 0 }
const centre = { chords: 0, cymbals: 0 }
/**
 * Sends near 0.3 put a part's room about where the comping grand's own room (wet 0.2) had it. Jazz
 * takes the whole band into the room and wider; funk a little and narrow (the sound research).
 */
export const BAND_MIX: Record<BandMixId, BandMix> = {
  // 10 Hz: no high-pass, in effect
  today: {
    ownRooms: true,
    send: { funk: dry, jazz: dry },
    pan: { funk: centre, jazz: centre },
    chordsHighpassHz: 10,
    returnLowpassHz: 5000,
  },
  close: {
    ownRooms: false,
    send: { funk: { drums: 0.06, chords: 0.1 }, jazz: { drums: 0.18, chords: 0.2 } },
    pan: { funk: { chords: 0.12, cymbals: -0.1 }, jazz: { chords: 0.25, cymbals: -0.2 } },
    chordsHighpassHz: 100,
    returnLowpassHz: 5500,
  },
  club: {
    ownRooms: false,
    send: { funk: { drums: 0.1, chords: 0.15 }, jazz: { drums: 0.28, chords: 0.3 } },
    pan: { funk: { chords: 0.18, cymbals: -0.15 }, jazz: { chords: 0.35, cymbals: -0.25 } },
    chordsHighpassHz: 120,
    returnLowpassHz: 5000,
  },
  warm: {
    ownRooms: false,
    send: { funk: { drums: 0.15, chords: 0.22 }, jazz: { drums: 0.38, chords: 0.42 } },
    pan: { funk: { chords: 0.22, cymbals: -0.18 }, jazz: { chords: 0.4, cymbals: -0.3 } },
    chordsHighpassHz: 130,
    returnLowpassHz: 3800,
  },
}

/**
 * The shared room: one short convolution room on a send (Tone.Reverb, its noise impulse made
 * once per build). One size for every mix: a new decay regenerates the impulse mid-play.
 */
export const ROOM = { decay: 1, preDelay: 0.015, highpassHz: 200 }

/**
 * A balance control, −1 left … 1 right: the far side comes down by |pan| and the near side up so
 * a centred source keeps its power, so the band's level holds as it spreads. At 0 it passes mono
 * and stereo alike unchanged (a StereoPanner would drop a mono source 3 dB a side).
 */
export function createBalance() {
  const input = new Tone.Gain(1)
  // a mono source copied to both sides, so a balance can turn one down
  input.channelCount = 2
  input.channelCountMode = 'explicit'
  input.channelInterpretation = 'speakers'
  const split = new Tone.Split(2)
  const merge = new Tone.Merge(2)
  const left = new Tone.Gain(1)
  const right = new Tone.Gain(1)
  input.connect(split)
  split.connect(left, 0, 0)
  split.connect(right, 1, 0)
  left.connect(merge, 0, 0)
  right.connect(merge, 0, 1)
  return {
    input,
    output: merge,
    set(pan: number, time: number) {
      const far = 1 - Math.abs(pan)
      const near = Math.sqrt(2 - far * far)
      left.gain.rampTo(pan > 0 ? far : near, MIX_RAMP_S, time)
      right.gain.rampTo(pan > 0 ? near : far, MIX_RAMP_S, time)
    },
    dispose() {
      for (const n of [input, split, merge, left, right]) n.dispose()
    },
  }
}

export interface MixBuses {
  channels: Record<Channel, Tone.Gain>
  /** The groove's fixed level, which the count-in click goes through: a drums mute keeps it. */
  groove: Tone.Gain
  /** P12-T6: the band's shared room and spread. */
  band: {
    /** The room's impulse is in: an offline render waits for it, or the room renders silent. */
    ready: Promise<void>
    /** Plays band mix `mix` for a groove of `genre` from `time`. */
    set(mix: BandMixId, genre: Genre, time: number): void
  }
}

export function createMixBuses(
  destination: Tone.InputNode,
  gains: Record<Channel, number>,
): MixBuses {
  const groove = new Tone.Gain(dbToGain(GROOVE_LEVEL_DB)).connect(destination)
  const bus = (c: Channel) => new Tone.Gain(gains[c]).connect(c === 'you' ? destination : groove)
  // The chords: high-passed, then spread; the dry path is the same nodes in every mix, so no mix
  // adds delay. shortcut: your synth (`you`, the drills' and ear prompts' bus too) stays out of
  // the room; give it its own send if your lead should share the band's space.
  const chords = new Tone.Gain(gains.chords)
  const highpass = new Tone.Filter({ type: 'highpass', frequency: 10, Q: Math.SQRT1_2 })
  const chordsPan = createBalance()
  chords.chain(highpass, chordsPan.input)
  chordsPan.output.connect(groove)
  const room = new Tone.Reverb({ decay: ROOM.decay, preDelay: ROOM.preDelay, wet: 1 })
  const returnLowpass = new Tone.Filter({ type: 'lowpass', frequency: 5000, Q: Math.SQRT1_2 })
  room.chain(
    new Tone.Filter({ type: 'highpass', frequency: ROOM.highpassHz, Q: Math.SQRT1_2 }),
    returnLowpass,
    groove,
  )
  const channels = { drums: bus('drums'), bass: bus('bass'), chords, you: bus('you') }
  const sends = { drums: new Tone.Gain(0).connect(room), chords: new Tone.Gain(0).connect(room) }
  channels.drums.connect(sends.drums)
  chordsPan.output.connect(sends.chords)
  return {
    channels,
    groove,
    band: {
      ready: room.ready,
      set(id, genre, time) {
        const mix = BAND_MIX[id]
        for (const c of ['drums', 'chords'] as const)
          sends[c].gain.rampTo(mix.send[genre][c], MIX_RAMP_S, time)
        chordsPan.set(mix.pan[genre].chords, time)
        highpass.frequency.rampTo(mix.chordsHighpassHz, MIX_RAMP_S, time)
        returnLowpass.frequency.rampTo(mix.returnLowpassHz, MIX_RAMP_S, time)
      },
    },
  }
}

export function setMixGains(buses: MixBuses, gains: Record<Channel, number>, time: number) {
  for (const c of CHANNELS) buses.channels[c].gain.rampTo(gains[c], MIX_RAMP_S, time)
}

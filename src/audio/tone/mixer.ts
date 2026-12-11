// The mixer's buses (P1-T6): one Gain per channel. Drums, bass and chords go through the groove's
// fixed level; your synth goes straight to the master. The engine and the dev groove render
// build the same graph, so a render measures what the engine plays.

import * as Tone from 'tone'
import { dbToGain } from '../curves.ts'
import { CHANNELS, type Channel } from '../mixer.ts'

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

export interface MixBuses {
  channels: Record<Channel, Tone.Gain>
  /** The groove's fixed level, which the count-in click goes through: a drums mute keeps it. */
  groove: Tone.Gain
}

export function createMixBuses(
  destination: Tone.InputNode,
  gains: Record<Channel, number>,
): MixBuses {
  const groove = new Tone.Gain(dbToGain(GROOVE_LEVEL_DB)).connect(destination)
  const bus = (c: Channel) => new Tone.Gain(gains[c]).connect(c === 'you' ? destination : groove)
  return {
    channels: { drums: bus('drums'), bass: bus('bass'), chords: bus('chords'), you: bus('you') },
    groove,
  }
}

export function setMixGains(buses: MixBuses, gains: Record<Channel, number>, time: number) {
  for (const c of CHANNELS) buses.channels[c].gain.rampTo(gains[c], MIX_RAMP_S, time)
}

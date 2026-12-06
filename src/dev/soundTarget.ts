// The sound set's target (P7-T4, docs/design/sound-audit-2026-12.md): pure data and checks over
// the audit's numbers (./audit.ts). P7-T5 and P7-T6 rebuild the sounds to it.

import type { Channel } from '../audio/mixer.ts'
import type { Preset } from '../audio/presets/types.ts'
import type { DrumVoice } from '../grooves/groove.ts'
import type { NoteShape } from './signal.ts'

export type SoundId = Preset['id']

export type Role = 'lead' | 'bass' | 'keys'

/** Every built-in sound the audit measures, by the role it plays. */
export const ROLES: readonly { id: SoundId; role: Role }[] = [
  { id: 'funk-lead', role: 'lead' },
  { id: 'lab-synth', role: 'lead' },
  { id: 'wobble-bass', role: 'bass' },
  { id: 'round-bass', role: 'bass' },
  { id: 'ep-keys', role: 'keys' },
  { id: 'warm-tines', role: 'keys' },
  { id: 'grand-piano', role: 'keys' },
]

export interface Measure {
  rmsDb: number
  peak: number
  /** Octave bands (OCTAVES in ./signal.ts), dB. */
  bandsDb: number[]
  centroidHz: number | null
}

export interface PresetAudit extends Measure {
  id: SoundId
  role: Role
  /** One note at velocity 0.8 in the role's register, held 1 s. */
  shape: NoteShape
}

export interface KitVoiceAudit extends Measure {
  voice: DrumVoice
  /** From 20 ms after the hit until 30 dB under its level there, s. */
  decay: number | null
}

export interface GrooveAudit {
  id: string
  stems: Record<Exclude<Channel, 'you'>, Measure>
  /** All three together. */
  mix: Measure
}

export interface OverAudit {
  preset: SoundId
  groove: string
  /** Your sound's RMS over the groove's (both before the limiter), dB. */
  aboveDb: number
  /** Octave bands where the groove is at least 6 dB over your sound while your sound has energy there. */
  buried: number[]
  /** Groove and you together, before the limiter: dB past its threshold (pumping), at the peak. */
  overLimiterDb: number
}

export interface SoundAudit {
  presets: PresetAudit[]
  kit: KitVoiceAudit[]
  grooves: GrooveAudit[]
  over: OverAudit[]
}

/**
 * The set's target, in the audit's own measures (before the limiter, at velocity 0.8). Why each
 * number: docs/design/sound-audit-2026-12.md. shortcut: chosen from these renders and mixing
 * practice, not by ear yet; P7-T5's and P7-T6's taste rounds may move a number (say so there).
 */
export const TARGET = {
  /** A role's sounds play this loud alone (RMS dBFS over the role's phrase), within `spread`. */
  loudness: { lead: -20, bass: -22, keys: -20, spread: 1.5 },
  /** Over every groove (a bass with the groove's bass off), your sound's RMS over the groove's. */
  above: { lead: [2, 8], bass: [-4, 2], keys: [-4, 2] },
  /** Groove and you together never push more than this past the limiter's threshold (pumping). */
  overLimiterDb: 3,
  /** Presence: the 2 kHz band (a bass: 1 kHz) over the sound's RMS, dB. */
  presence: { lead: [-14, -4], bass: [-26, -12], keys: [-22, -8] },
  attackMax: { lead: 0.015, bass: 0.02, keys: 0.05 },
  releaseRange: { lead: [0.03, 0.3], bass: [0.03, 0.25], keys: [0.15, 0.8] },
  /** Each groove's mix: its 4 kHz band no more than this under its 125 Hz band (a dark mix). */
  tiltDb: 18,
  /** Each kit voice's RMS at most this far under the kick's, at full velocity. */
  kitUnderKick: { snare: 6, clap: 8, rim: 15, hat: 20, openHat: 18 },
} as const

const BAND = { k1: 4, k2: 5, k4: 6, hz125: 1 } // OCTAVES indices: 1 kHz, 2 kHz, 4 kHz, 125 Hz
const inRange = (x: number | null, [lo, hi]: readonly [number, number], slack = 0) =>
  x !== null && x >= lo - slack && x <= hi + slack

/**
 * The noise drums and the grand's generated reverb differ on every render, by up to about half a
 * dB (and a peak more): a level within this of its limit may land either side.
 */
export const GREY_DB = 1

/**
 * Every place the audit misses the target, as stable keys ("funk-lead loudness"), sorted. `slack`
 * (dB) widens every level limit (negative narrows it); times are exact.
 */
export function targetMisses(audit: SoundAudit, slack = 0): string[] {
  const misses: string[] = []
  const miss = (ok: boolean, key: string) => ok || misses.push(key)
  for (const p of audit.presets) {
    const t = TARGET.loudness
    miss(Math.abs(p.rmsDb - t[p.role]) <= t.spread + slack, `${p.id} loudness`)
    const over = audit.over.filter((o) => o.preset === p.id)
    miss(
      over.every((o) => inRange(o.aboveDb, TARGET.above[p.role], slack)),
      `${p.id} above the groove`,
    )
    miss(
      over.every((o) => o.overLimiterDb <= TARGET.overLimiterDb + slack),
      `${p.id} pumps the limiter`,
    )
    const band = p.role === 'bass' ? BAND.k1 : BAND.k2
    miss(inRange(p.bandsDb[band]! - p.rmsDb, TARGET.presence[p.role], slack), `${p.id} presence`)
    miss((p.shape.attack ?? Infinity) <= TARGET.attackMax[p.role], `${p.id} attack`)
    miss(inRange(p.shape.release, TARGET.releaseRange[p.role]), `${p.id} release`)
  }
  for (const g of audit.grooves)
    miss(
      g.mix.bandsDb[BAND.hz125]! - g.mix.bandsDb[BAND.k4]! <= TARGET.tiltDb + slack,
      `${g.id} tilt`,
    )
  const kick = audit.kit.find((k) => k.voice === 'kick')
  for (const k of audit.kit)
    if (k.voice !== 'kick' && kick)
      miss(kick.rmsDb - k.rmsDb <= TARGET.kitUnderKick[k.voice] + slack, `kit ${k.voice}`)
  return misses.sort()
}

/**
 * Where today's sounds miss the target (the audit's record, 2026-12-05). The render test holds
 * the audit to it within GREY_DB: a miss by more must be listed, and a listed one must still be
 * at least within GREY_DB of missing. P7-T5 and P7-T6 delete an entry when they fix it, and a fix
 * nobody listed fails the test until it's deleted here.
 */
export const KNOWN_MISSES: readonly string[] = [
  'electro-funk-vamp tilt',
  'ep-keys above the groove',
  'ep-keys presence',
  'ep-keys pumps the limiter',
  'funk-lead above the groove',
  'funk-lead loudness',
  'funk-lead pumps the limiter',
  'grand-piano above the groove',
  'grand-piano loudness',
  'grand-piano pumps the limiter',
  'kit clap',
  'kit hat',
  'kit openHat',
  'kit rim',
  'kit snare',
  'lab-synth above the groove',
  'lab-synth loudness',
  'lab-synth pumps the limiter',
  'neo-soul-drift tilt',
  'round-bass above the groove',
  'round-bass pumps the limiter',
  'slow-jam tilt',
  'soul-groove tilt',
  'warm-tines above the groove',
  'warm-tines loudness',
  'warm-tines presence',
  'warm-tines pumps the limiter',
  'wobble-bass above the groove',
  'wobble-bass attack',
  'wobble-bass pumps the limiter',
]

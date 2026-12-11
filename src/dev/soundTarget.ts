// The sound set's target (P7-T4, docs/design/sound-audit-2026-12.md): pure data and checks over
// the audit's numbers (./audit.ts). P7-T5 and P7-T6 rebuild the sounds to it.

import type { Channel } from '../audio/mixer.ts'
import type { Preset } from '../audio/presets/types.ts'
import { kitOf, type DrumVoice, type KitId } from '../grooves/groove.ts'
import { GROOVES } from '../grooves/library.ts'
import type { NoteShape } from './signal.ts'

export type SoundId = Preset['id']

export type Role = 'lead' | 'bass' | 'keys'

/** Every built-in sound the audit measures, by the role it plays. */
export const ROLES: readonly { id: SoundId; role: Role }[] = [
  { id: 'funk-lead', role: 'lead' },
  { id: 'velvet-lead', role: 'lead' },
  { id: 'lab-synth', role: 'lead' },
  { id: 'wobble-bass', role: 'bass' },
  { id: 'round-bass', role: 'bass' },
  { id: 'rubber-bass', role: 'bass' },
  { id: 'ep-keys', role: 'keys' },
  { id: 'warm-tines', role: 'keys' },
  { id: 'funk-pluck', role: 'keys' },
  { id: 'drawbar-organ', role: 'keys' },
  { id: 'grand-piano', role: 'keys' },
  // P10-T3's jazz backing: the grooves play them, so each is held to its role as your sounds are
  { id: 'upright-bass', role: 'bass' },
  { id: 'mellow-ep', role: 'keys' },
  { id: 'comp-grand', role: 'keys' },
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
  kit: KitId
  voice: DrumVoice
  /** From 20 ms after the hit until 30 dB under its level there, s. */
  decay: number | null
  /** The peak in the hit's first 10 ms: its click (P12-T5). */
  onsetPeak: number
}

export interface GrooveAudit {
  id: string
  stems: Record<Exclude<Channel, 'you'>, Measure>
  /** All three together. */
  mix: Measure
  /** The mix's integrated loudness, LUFS (BS.1770, P12-T6); null for silence. */
  lufs: number | null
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
  /**
   * A role's sounds play this loud alone (RMS dBFS over the role's phrase), within `spread`.
   * P7-T6 moved them from -20, -22 and -20: the master came down 6 dB, and the old ones put a lead
   * and keys at one level while `above` asks a lead to sit over the groove and keys within it, so
   * each is now the middle of its role's `above` window over all four grooves.
   */
  loudness: { lead: -22, bass: -30.5, keys: -28, spread: 1.5 },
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
  /**
   * P12-T5: a brushes groove's tilt. Its brushes were its only 2–5 kHz source, and the user found
   * them harsh there; softened, its mix is darker by design, and that leaves the lead room.
   * shortcut: set over the three candidates (Dark's Medium swing, 26.5, the darkest); tighten to
   * the pick's darkest plus a dB once P12-T5's taste step lands.
   */
  brushesTiltDb: 28,
  /** Each kit voice's RMS at most this far under the kick's, at full velocity. */
  kitUnderKick: { snare: 6, clap: 8, rim: 15, hat: 20, openHat: 18 },
  /**
   * P7-T5: each groove's drums stem (with its own kit) stays at the level P7-T4 measured, RMS dBFS
   * within `spread`, so the kits change the drums' sound and not the mix every sound is set to.
   * P7-T4 measured at a master of −3 dB; these are 6 dB under, with P7-T6's master at −9.
   */
  drums: {
    at: {
      'electro-funk-vamp': -31.5,
      'soul-groove': -33.3,
      'slow-jam': -34.5,
      'neo-soul-drift': -34.1,
      // P10-T4's grooves, the ballad's brushes softer at 66 BPM; P12-T5's softer brushes took each
      // down about 1.5 dB; P12-T6's shared room, in place of the brushes' own, about 0.8 more
      // (both sides now: the own room's right side read 0.4 dB under its left)
      'brushes-ballad': -40.7,
      'medium-swing': -37.8,
      'minor-walk': -38.5,
    } as Record<string, number>,
    spread: 1,
  },
  /**
   * P12-T6: each groove's mix loudness (BS.1770, LUFS) within `spread` of today's mix's (the
   * parts' own rooms, nothing panned), so the shared room and the spread change the band's space,
   * not its level, and the backing keeps its headroom for your lead.
   */
  lufs: {
    at: {
      'electro-funk-vamp': -23.6,
      'soul-groove': -25.6,
      'slow-jam': -26.6,
      'neo-soul-drift': -26.5,
      'brushes-ballad': -26.7,
      'medium-swing': -24.4,
      'minor-walk': -24.1,
    } as Record<string, number>,
    spread: 1,
  },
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
  for (const g of audit.grooves) {
    const at = TARGET.drums.at[g.id]
    if (at !== undefined)
      miss(Math.abs(g.stems.drums.rmsDb - at) <= TARGET.drums.spread + slack, `${g.id} drums level`)
    const lufs = TARGET.lufs.at[g.id]
    if (lufs !== undefined)
      miss(
        g.lufs !== null && Math.abs(g.lufs - lufs) <= TARGET.lufs.spread + slack,
        `${g.id} loudness`,
      )
    const brushes = kitOf(GROOVES.find((x) => x.id === g.id) ?? {}) === 'brushes'
    miss(
      g.mix.bandsDb[BAND.hz125]! - g.mix.bandsDb[BAND.k4]! <=
        (brushes ? TARGET.brushesTiltDb : TARGET.tiltDb) + slack,
      `${g.id} tilt`,
    )
  }
  for (const k of audit.kit) {
    const kick = audit.kit.find((x) => x.kit === k.kit && x.voice === 'kick')
    if (k.voice !== 'kick' && kick)
      miss(kick.rmsDb - k.rmsDb <= TARGET.kitUnderKick[k.voice] + slack, `kit ${k.kit} ${k.voice}`)
  }
  return misses.sort()
}

/**
 * Where today's sounds miss the target (the audit's record, 2026-12-05). The render test holds
 * the audit to it within GREY_DB: a miss by more must be listed, and a listed one must still be
 * at least within GREY_DB of missing. P7-T5 and P7-T6 delete an entry when they fix it, and a fix
 * nobody listed fails the test until it's deleted here. P7-T6 fixed every sound's (in each of its
 * candidate sets); the kit's and the grooves' tilt are P7-T5's.
 */
export const KNOWN_MISSES: readonly string[] = [
  // P12-T5: the backing EP darkened (Brightness 0.75) about 2 dB past the keys' floor, as asked
  // for ("cleaner"); it's never your sound, and its taste step can move it
  'mellow-ep presence',
]

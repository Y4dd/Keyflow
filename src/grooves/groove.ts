// The groove format: plain JSON-serializable data the app generates its backing from, so it
// always knows the chord. Pure: no Tone, no DOM. The groove player (P1-T2) schedules from it.
//
// Time is a 16th-note step grid inside a pattern, and transport ticks (PPQ per beat) outside.
// shortcut: 4/4 and a 16ths grid only (swung 8ths move it, P10-T2), no A/B sections; add a meter or
// a steps-per-beat field when a groove needs written triplets or another time signature.

import {
  chordOf,
  chordScale,
  pc,
  scalePcs,
  type HarmonyAt,
  type Key,
  type ScaleId,
} from '../music/harmony.ts'
import type { VoicingShape } from '../music/progressions.ts'
import type { ChordStyleId } from './styles.ts'
import type { BassLine } from './walk.ts'

/** Ticks per beat. Tone's Transport defaults to 192; the player (P1-T2) must assert it matches. */
export const PPQ = 192
export const BEATS_PER_BAR = 4
export const STEPS_PER_BEAT = 4

export type DrumVoice = 'kick' | 'snare' | 'clap' | 'hat' | 'openHat' | 'rim'

/** The drum kits (P7-T5), synthesized in src/audio/tone/drums.ts, in the order the picker offers them. */
export const KITS = [
  { id: 'funk', name: 'Tight funk' },
  { id: 'machine', name: 'Electro machine' },
  { id: 'soul', name: 'Live soul' },
  { id: 'brushes', name: 'Brushes' }, // P10-T3
] as const
export type KitId = (typeof KITS)[number]['id']

/**
 * P7-T5's taste round: three candidate kit sets, each voicing all three kits.
 * shortcut: the audition's sets; the picked one stays as the kits and the rest are removed.
 */
export const KIT_SETS = [
  { id: 'dry-room', name: 'Dry Room' },
  { id: 'night-machine', name: 'Night Machine' },
  { id: 'warm-tape', name: 'Warm Tape' },
] as const
export type KitSetId = (typeof KIT_SETS)[number]['id']
export const DEFAULT_KIT_SET: KitSetId = 'dry-room'

/**
 * P12-T5's taste round: three softer voicings of the brushes kit and today's (the control), the
 * swish and tap moved down from the ear's most sensitive band, quieter and slower in.
 * shortcut: the audition's candidates; the pick folds into the brushes kit and this goes.
 */
export const BRUSH_SETS = [
  { id: 'felt', name: 'Felt' },
  { id: 'soft', name: 'Soft' },
  { id: 'dark', name: 'Dark' },
  { id: 'today', name: 'Today’s (control)' },
] as const
export type BrushSetId = (typeof BRUSH_SETS)[number]['id']
export const DEFAULT_BRUSHES: BrushSetId = 'felt'

/**
 * Which sounds play a groove's bass and chords (P10-T3), resolved in src/audio/tone/groove.ts: funk
 * is Round Bass and EP Keys; the jazz backing is the upright bass under the mellow EP or the grand.
 */
export type PartsId = 'funk' | 'jazz-ep' | 'jazz-grand'

/**
 * The sounds each groove's parts play (Groove.parts), as preset ids. Funk's bass is clean, so it
 * sits under a lead (P1-T3b); the jazz backing's (P10-T3) is the upright bass under either keys.
 */
export const GROOVE_PARTS = {
  funk: { bass: 'round-bass', chords: 'ep-keys' },
  'jazz-ep': { bass: 'upright-bass', chords: 'mellow-ep' },
  'jazz-grand': { bass: 'upright-bass', chords: 'comp-grand' },
} as const satisfies Record<PartsId, Record<'bass' | 'chords', string>>

/** A groove's own kit. */
export const kitOf = (g: { kit?: KitId }): KitId => g.kit ?? 'funk'

/** One chord of the progression: a Roman numeral relative to the key, for some beats. */
export interface ProgressionStep {
  rn: string
  beats: number
}

/** A hit on the step grid. */
export interface Hit {
  /** 16th-note step from the pattern start. */
  step: number
  /** In steps. */
  length: number
  /** 0..1. */
  velocity: number
}

export interface BassNote extends Hit {
  /** 1-based degree of the current chord's own scale (`degreeSemitones`); 8 is the root up an octave. */
  degree: number
  /** Octaves from the bass register; −1 drops the note an octave. Defaults to 0. */
  octave?: number
}

export interface Groove {
  id: string
  name: string
  /** BPM. */
  tempo: number
  /** 0..1: how late every second 16th (or 8th, with `swingUnit` 8) lands (`stepTick`). */
  swing: number
  /**
   * Which notes swing (P10-T2): 16ths when unset, as every funk and soul groove, or 8ths. The
   * schedule, Comp's rhythms (shownRhythm) and a comp run's counts (runResult) read it (P10-T4).
   * shortcut: licks stay on 16th swing, so no lick fits a groove with 8ths and a take over one
   * isn't cut into a lick (fitsAt, cantCut); give them the unit when licks in the style come.
   */
  swingUnit?: 8 | 16
  /** A comping run's jazz shape (P10-T5): every chord scored, and ghosted, as a shell or rootless. */
  shape?: VoicingShape
  key: Key
  bars: number
  /** Loops on its own length, which should total bars × BEATS_PER_BAR. */
  progression: ProgressionStep[]
  /** Velocity (0..1, 0 = rest) per 16th step, per voice; each pattern loops on its length. */
  drums: Partial<Record<DrumVoice, number[]>>
  /** The kit it plays by default (P7-T5); tight funk when unset (kitOf). */
  kit?: KitId
  /** The sounds of its bass and chords (P10-T3); funk when unset. */
  parts?: PartsId
  /** A looping pattern of chord-relative degrees, so it follows the changes. */
  bass: {
    steps: number
    /** MIDI note the chord root (degree 1, octave 0) sits at or above. */
    register: number
    /** The pattern; empty mutes the part (you play bass), whatever its `line`. */
    notes: BassNote[]
    /** A line built from the changes in place of `notes` (P10-T2): walking or two-feel. */
    line?: BassLine
    /** The line's variation; the same chart and seed give the same line, so takes replay. */
    seed?: number
  }
  chords: {
    steps: number
    /**
     * Chord-tone indexes, low to high: 0 root, 1 third, 2 fifth, 3 seventh; an index past the
     * last tone is that tone an octave up. [1, 3, 4] is the 3rd, 7th and root above.
     */
    voicing: number[]
    /** MIDI note the voicing's lowest note sits at or above. */
    register: number
    /** The funk stabs style: where the whole voicing strikes. Empty, the part is silent in every style. */
    hits: Hit[]
    /** How the chords play (P7-T9); none plays `hits`, as 'stabs' does. */
    style?: ChordStyleId
  }
  soloScale: ScaleId
  /**
   * Jam's scale follows each chord (P10-T6, chordScale) while no one scale is picked: for changes
   * that move every bar or two. Without it the solo scale holds under every chord.
   */
  chordScales?: true
  /** The other scales the solo-scale picker offers. */
  altScales: ScaleId[]
}

/** The progression step at a transport position (unswung ticks); negative ticks wrap from the end. */
export function stepIndexAt(groove: Pick<Groove, 'progression'>, ticks: number): number {
  const total = groove.progression.reduce((sum, c) => sum + c.beats, 0) * PPQ
  let t = ((ticks % total) + total) % total
  for (const [i, step] of groove.progression.entries()) {
    if (t < step.beats * PPQ) return i
    t -= step.beats * PPQ
  }
  return 0 // unreachable: t < total
}

/** The tick where the chord at a transport position gives way to the next one (it wraps). */
export function nextChangeAt(groove: Pick<Groove, 'progression'>, ticks: number): number {
  const total = groove.progression.reduce((sum, c) => sum + c.beats, 0) * PPQ
  const t = ((ticks % total) + total) % total
  let end = 0
  for (const step of groove.progression) {
    end += step.beats * PPQ
    if (t < end) return ticks - t + end
  }
  return ticks + total // unreachable: t < total
}

/**
 * The harmony at a transport position (unswung ticks); negative ticks wrap from the end. Its solo
 * scale is `scale`, or with none given the groove's own: each chord's on a groove that follows
 * its chords (P10-T6), else its solo scale.
 */
export function harmonyAt(
  groove: Pick<Groove, 'key' | 'progression' | 'soloScale' | 'chordScales'>,
  ticks: number,
  scale?: ScaleId,
): HarmonyAt {
  const { tonic, mode } = groove.key
  const step = groove.progression[stepIndexAt(groove, ticks)]!
  const chord = chordOf(step.rn, tonic)
  return {
    keyTonic: tonic,
    keyMode: mode,
    rn: step.rn,
    chordRoot: chord.root,
    chordQuality: chord.quality,
    chordTones: chord.tones,
    ...(chord.bass !== undefined && { chordBass: chord.bass }),
    soloScale:
      scale === undefined && groove.chordScales
        ? chordScale(chord, groove.key)
        : scalePcs(scale ?? groove.soloScale, tonic),
  }
}

/**
 * Where Jam's scale moves within groove bar `bar` on a groove that follows its chords (P10-T6):
 * the bar's first tick and each chord change inside it, with the scale from there. The player
 * sends them to the bend on the audio clock.
 */
export function scaleChanges(
  groove: Pick<Groove, 'key' | 'progression' | 'soloScale' | 'chordScales'>,
  bar: number,
): { tick: number; scale: number[] }[] {
  const start = bar * BEATS_PER_BAR * PPQ
  const out = [{ tick: start, scale: harmonyAt(groove, start).soloScale }]
  for (
    let t = nextChangeAt(groove, start);
    t < start + BEATS_PER_BAR * PPQ;
    t = nextChangeAt(groove, t)
  )
    out.push({ tick: t, scale: harmonyAt(groove, t).soloScale })
  return out
}

/**
 * The position whose harmony the keyboard shows, from the player's groove ticks (null when
 * stopped): half a beat ahead, so a chord change shows before it sounds, and the first chord
 * when stopped and through the count-in (whose negative ticks would wrap to the last chord).
 */
export const previewTick = (ticks: number | null): number =>
  ticks === null ? 0 : Math.max(0, ticks + PPQ / 2)

/** The same groove in another key: only the tonic moves, since all harmony is relative to it. */
export const transpose = (groove: Groove, semitones: number): Groove => ({
  ...groove,
  key: { ...groove.key, tonic: pc(groove.key.tonic + semitones) },
})

/** The same groove at `factor` times its tempo; positions in ticks don't change. */
export const scaleTempo = (groove: Groove, factor: number): Groove => ({
  ...groove,
  tempo: groove.tempo * factor,
})

/**
 * Transport tick of a 16th-note step with swing: every second 16th moves later, from halfway
 * through its 8th (swing 0) to two thirds of the way (swing 1, a 2:1 triplet feel). With `unit` 8
 * (P10-T2) the second 8th of each beat moves the same way through its beat, and the 16ths between
 * stay halfway through the 8ths they split. The player uses this and leaves Tone's own Transport
 * swing at 0, so the schedule stays testable data.
 */
export function stepTick(step: number, swing: number, unit: 8 | 16 = 16): number {
  if (unit === 8) {
    const off = PPQ * (1 / 2 + swing / 6) // the second 8th of the beat
    const at = [0, off / 2, off, (off + PPQ) / 2][step % STEPS_PER_BEAT]!
    return Math.round(Math.floor(step / STEPS_PER_BEAT) * PPQ + at)
  }
  const eighth = PPQ / 2
  const offbeat = step % 2 === 1 ? eighth * (1 / 2 + swing / 6) : 0
  return Math.round(Math.floor(step / 2) * eighth + offbeat)
}

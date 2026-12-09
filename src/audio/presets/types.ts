// Preset shapes. Presets are plain JSON-serializable data (no functions, no Tone objects), so
// later phases can store, copy and edit them. Each `kind` has its own Tone.js graph in
// src/audio/tone/.

import type { KnobCurve } from '../curves.ts'

export interface Envelope {
  attack: number // s
  decay: number // s
  sustain: number // 0..1
  release: number // s
}

export interface KnobSpec {
  label: string
  min: number
  max: number
  default: number
  curve: KnobCurve
  /** 'choice': the value is an index into `choices`, picked with chips instead of a slider. */
  unit: 'Hz' | 's' | '%' | 'choice'
  choices?: readonly string[]
}

interface PresetBase<K extends string, Id extends string = PresetId> {
  id: Id
  name: string
  /** One line for the preset picker. */
  description: string
  voice: 'poly' | 'mono'
  /** Preset output level before the master chain, dB. */
  levelDb: number
  /** How far below full level a velocity-0 note sits, dB (see velocityToGain). */
  velocityRangeDb: number
  knobs: Record<K, KnobSpec>
}

/**
 * Funk Lead and the clean basses: saw + square through a low-pass filter with its own envelope,
 * plus an optional sine at the played pitch that skips the filter; legato glide.
 */
export interface LeadPreset<Id extends string = PresetId> extends PresetBase<
  'cutoff' | 'glide',
  Id
> {
  kind: 'lead'
  voice: 'mono'
  saw: { level: number }
  square: { level: number; detuneCents: number }
  sine?: { level: number }
  filter: { q: number; envOctaves: number; env: Envelope }
  amp: Envelope
  /** A lead: takes the lead feel's bend times and vibrato (P7-T7, src/audio/expression.ts). */
  bendFeel?: true
}

/** Wobble Bass: two detuned saws through an LFO filter and distortion, plus a clean sub. */
export interface WobblePreset extends PresetBase<'cutoff' | 'lfoSync' | 'lfoRate' | 'drive'> {
  kind: 'wobble'
  voice: 'mono'
  saws: { level: number; detuneCents: number }
  sub: { level: number }
  /** The LFO sweeps the filter from cutoff / sweepRatio up to cutoff. */
  filter: { q: number; sweepRatio: number }
  compressor: { thresholdDb: number; ratio: number; attack: number; release: number }
  /** Legato-only glide time, like the lead's. Fixed in Phase 0 (no knob). */
  glide: number
  amp: Envelope
}

/** EP Keys: two-operator FM per voice; velocity raises the modulation index (brightness). */
export interface FmPreset extends PresetBase<'brightness'> {
  kind: 'fm'
  voice: 'poly'
  voices: number
  harmonicity: number
  amp: Envelope
  modulation: Envelope
}

/**
 * Warm Tines: EP Keys' FM voice, then a low-mid boost and a low-pass (the Tone knob) for warmth,
 * and a tremolo (a level swung by an LFO), as on a vintage electric piano.
 */
export interface TinesPreset<Id extends string = PresetId> extends PresetBase<
  'brightness' | 'tremolo' | 'tone',
  Id
> {
  kind: 'tines'
  voice: 'poly'
  voices: number
  harmonicity: number
  amp: Envelope
  modulation: Envelope
  /** A gentle low-mid boost for a fuller body. */
  body: { hz: number; db: number }
  tremoloHz: number
}

/**
 * Funk Pluck (P7-T6): a pulse wave through a low-pass whose envelope snaps open on each note and
 * closes fast, no sustain: short, percussive comping chords. Velocity opens the filter further.
 */
export interface PluckPreset extends PresetBase<'tone'> {
  kind: 'pluck'
  voice: 'poly'
  voices: number
  /** The pulse's width (0.5 is a square); narrower is thinner and more nasal. */
  width: number
  amp: Envelope
  /** The Tone knob is the filter's resting cutoff; the envelope opens it by up to `octaves`. */
  filter: { q: number; octaves: number; env: Envelope }
}

/**
 * Soul Organ (P7-T6): additive sines at the drawbar footages, sustained with no decay, plus a
 * percussive click on the attack and a rotary-style swirl (a tremolo).
 */
export interface OrganPreset extends PresetBase<'rotary'> {
  kind: 'organ'
  voice: 'poly'
  voices: number
  /**
   * Levels of consecutive harmonics of the note an octave below the one played: the 1st is the
   * sub-octave (16'), the 2nd the played note (8'), the 3rd 5⅓', the 4th 4', the 6th 2⅔', the 8th 2'.
   */
  drawbars: readonly number[]
  /** A click on the attack at the played note's 2nd or 3rd harmonic, decaying over `decay` s. */
  percussion: { harmonic: number; level: number; decay: number }
  amp: Envelope
  /** The swirl's speed, Hz. */
  rotaryHz: number
}

/**
 * Grand Piano (P4-T10, P4-T15): recorded samples on Tone.Samplers, each note played from the nearest one
 * repitched. Ear prompts only: not in PRESETS (the sound picker), so no knobs and no per-note bend.
 */
export interface SampledPreset extends Omit<PresetBase<never>, 'id'> {
  id: 'grand-piano' | 'comp-grand'
  kind: 'sampled'
  voice: 'poly'
  /** The notes sampled: each layer's folder holds one `<midi>.mp3` per note. */
  notes: readonly number[]
  /** Velocity layers, softest first: a folder under the app's base URL, the lowest velocity (0..1) it plays. */
  layers: readonly { folder: string; from: number }[]
  /** A light room reverb: its wet share (0..1) and decay (s). None: dry. */
  room?: { wet: number; decay: number }
  /** Fade after a note-off, s. */
  release: number
}

/**
 * Lab Synth (P6-T1): the sound lab's synth, every part it teaches a knob. Unison oscillators →
 * low-pass (its cutoff swept by a tempo-synced LFO) → drive → amp envelope, plus a sine sub an
 * octave down that skips the filter, and skips the drive unless its path knob sends it through.
 */
export interface LabPreset extends PresetBase<LabKnob> {
  kind: 'lab'
  voice: 'mono'
}

export type LabKnob =
  | 'wave'
  | 'cutoff'
  | 'resonance'
  | 'attack'
  | 'decay'
  | 'sustain'
  | 'release'
  | 'glide'
  | 'wobble'
  | 'wobbleRate'
  | 'drive'
  | 'sub'
  | 'subPath'
  | 'voices'
  | 'detune'
  | 'filterEnv'
  | 'filterDecay'

export type Preset =
  | LeadPreset
  | LeadPreset<'upright-bass'>
  | TinesPreset<'mellow-ep'>
  | WobblePreset
  | FmPreset
  | TinesPreset
  | PluckPreset
  | OrganPreset
  | LabPreset
  | SampledPreset
export type PresetId =
  | 'funk-lead'
  | 'wobble-bass'
  | 'ep-keys'
  | 'round-bass'
  | 'warm-tines'
  | 'lab-synth'
  | 'velvet-lead'
  | 'rubber-bass'
  | 'funk-pluck'
  | 'drawbar-organ'
/** The jazz backing's sounds (P10-T3): the grooves play them; not in the sound picker. */
export type BackingPresetId = 'upright-bass' | 'mellow-ep' | 'comp-grand'
export type KnobValues = Record<string, number>

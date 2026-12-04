// The presets, as data. Original sounds; names describe the sound, not an artist.

import type {
  FmPreset,
  KnobValues,
  LeadPreset,
  Preset,
  SampledPreset,
  TinesPreset,
  WobblePreset,
} from './types.ts'

export const FUNK_LEAD: LeadPreset = {
  id: 'funk-lead',
  name: 'Funk Lead',
  description: 'Saw and square through a snappy filter. Glides when you play legato.',
  kind: 'lead',
  voice: 'mono',
  levelDb: -8,
  velocityRangeDb: 12,
  saw: { level: 0.5 },
  square: { level: 0.35, detuneCents: 7 },
  filter: {
    q: 3,
    envOctaves: 2.5,
    env: { attack: 0.003, decay: 0.25, sustain: 0.35, release: 0.25 },
  },
  amp: { attack: 0.004, decay: 0.15, sustain: 0.85, release: 0.18 },
  knobs: {
    cutoff: { label: 'Cutoff', min: 200, max: 6000, default: 1200, curve: 'log', unit: 'Hz' },
    glide: { label: 'Glide time', min: 0, max: 0.3, default: 0.06, curve: 'linear', unit: 's' },
  },
}

export const WOBBLE_BASS: WobblePreset = {
  id: 'wobble-bass',
  name: 'Wobble Bass',
  description: 'Detuned saws with a wobbling filter and grit, over a clean sub an octave down.',
  kind: 'wobble',
  voice: 'mono',
  levelDb: -10,
  velocityRangeDb: 9,
  saws: { level: 0.4, detuneCents: 12 },
  sub: { level: 0.6 },
  filter: { q: 5, sweepRatio: 6 },
  compressor: { thresholdDb: -18, ratio: 4, attack: 0.005, release: 0.1 },
  glide: 0.03,
  amp: { attack: 0.004, decay: 0.1, sustain: 1, release: 0.1 },
  knobs: {
    cutoff: { label: 'Cutoff', min: 150, max: 3000, default: 900, curve: 'log', unit: 'Hz' },
    // An index into LFO_SYNC_PER_BEAT (src/audio/tone/voices.ts); Free uses the Wobble rate knob.
    lfoSync: {
      label: 'Wobble sync',
      min: 0,
      max: 2,
      default: 1,
      curve: 'linear',
      unit: 'choice',
      choices: ['Free', '8ths', '16ths'],
    },
    lfoRate: { label: 'Wobble rate', min: 0.25, max: 10, default: 2, curve: 'log', unit: 'Hz' },
    drive: { label: 'Drive', min: 0, max: 1, default: 0.15, curve: 'linear', unit: '%' },
  },
}

export const EP_KEYS: FmPreset = {
  id: 'ep-keys',
  name: 'EP Keys',
  description: 'Electric-piano-like FM keys for chords. Play harder for a brighter tone.',
  kind: 'fm',
  voice: 'poly',
  levelDb: -6,
  velocityRangeDb: 18,
  voices: 10,
  harmonicity: 1,
  amp: { attack: 0.003, decay: 3, sustain: 0.15, release: 0.6 },
  modulation: { attack: 0.003, decay: 0.5, sustain: 0.2, release: 0.5 },
  knobs: {
    brightness: { label: 'Brightness', min: 0, max: 1, default: 0.5, curve: 'linear', unit: '%' },
  },
}

// Clean basses (P1-T3b): no distortion or compressor, so the low end stays round under a groove.
const bass = (cutoff: number): LeadPreset['knobs'] => ({
  cutoff: { label: 'Cutoff', min: 80, max: 2000, default: cutoff, curve: 'log', unit: 'Hz' },
  glide: { label: 'Glide time', min: 0, max: 0.3, default: 0.03, curve: 'linear', unit: 's' },
})

export const ROUND_BASS: LeadPreset = {
  id: 'round-bass',
  name: 'Round Bass',
  description: 'A warm, rounded saw bass with a soft filter bloom on each note.',
  kind: 'lead',
  voice: 'mono',
  levelDb: -9,
  velocityRangeDb: 10,
  saw: { level: 0.55 },
  square: { level: 0, detuneCents: 0 },
  sine: { level: 0.35 },
  filter: {
    q: 1.2,
    envOctaves: 1.6,
    env: { attack: 0.005, decay: 0.35, sustain: 0.3, release: 0.2 },
  },
  amp: { attack: 0.005, decay: 0.2, sustain: 0.9, release: 0.12 },
  knobs: bass(380),
}

export const WARM_TINES: TinesPreset = {
  id: 'warm-tines',
  name: 'Warm Tines',
  description:
    'A mellow, warm electric piano with a slow tremolo. Turn Tone down for warmer, play harder for more bark.',
  kind: 'tines',
  voice: 'poly',
  levelDb: -8,
  velocityRangeDb: 18,
  voices: 10,
  harmonicity: 1,
  amp: { attack: 0.003, decay: 5, sustain: 0.2, release: 0.5 },
  modulation: { attack: 0.002, decay: 0.35, sustain: 0.15, release: 0.4 },
  body: { hz: 220, db: 4 },
  tremoloHz: 4.2,
  knobs: {
    brightness: { label: 'Brightness', min: 0, max: 1, default: 0.2, curve: 'linear', unit: '%' },
    // Lower is warmer: the low-pass after the voices.
    tone: { label: 'Tone', min: 500, max: 5000, default: 1200, curve: 'log', unit: 'Hz' },
    tremolo: { label: 'Tremolo', min: 0, max: 0.8, default: 0.3, curve: 'linear', unit: '%' },
  },
}

export const PRESETS: readonly Exclude<Preset, SampledPreset>[] = [
  FUNK_LEAD,
  WOBBLE_BASS,
  EP_KEYS,
  ROUND_BASS,
  WARM_TINES,
]

/**
 * Splendid Grand Piano's Mp layer (public domain, src/assets/LICENSES.md), re-encoded by
 * scripts/encode-piano.sh: a note every 3 to 4 semitones over the keyboard's 36-96, so no note is
 * repitched more than 2 semitones. Not in PRESETS: it plays the ear prompts (P4-T10).
 */
export const GRAND_PIANO: SampledPreset = {
  id: 'grand-piano',
  name: 'Grand Piano',
  description: 'A recorded grand piano, for ear prompts.',
  kind: 'sampled',
  voice: 'poly',
  // The samples peak near 0 dBFS; EP Keys peaks about -6 dB at full velocity.
  levelDb: -8,
  velocityRangeDb: 18,
  folder: 'samples/piano/',
  notes: [37, 40, 43, 47, 50, 53, 56, 59, 62, 65, 69, 72, 76, 79, 82, 85, 88, 91, 94],
  release: 0.7, // the SFZ's own default
  knobs: {},
}

export function getPreset(id: Preset['id']): Preset {
  const preset = [...PRESETS, GRAND_PIANO].find((p) => p.id === id)
  if (!preset) throw new Error(`Unknown preset ${id}`)
  return preset
}

export function defaultKnobs(preset: Preset): KnobValues {
  const values: KnobValues = {}
  for (const [id, spec] of Object.entries(preset.knobs)) values[id] = spec.default
  return values
}

// The presets, as data. Original sounds; names describe the sound, not an artist.

import type {
  FmPreset,
  KnobValues,
  LabPreset,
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

/**
 * Lab Synth (P6-T1): the sound lab's synth. Its defaults are the plainest patch (one saw, the
 * filter open, no wobble, drive or sub), and each lab step starts from them (./lab.ts).
 */
export const LAB_SYNTH: LabPreset = {
  id: 'lab-synth',
  name: 'Lab Synth',
  description: 'The sound you shape in the Sound lab, a knob at a time.',
  kind: 'lab',
  voice: 'mono',
  levelDb: -10,
  velocityRangeDb: 10,
  knobs: {
    wave: {
      label: 'Waveform',
      min: 0,
      max: 2,
      default: 1,
      curve: 'linear',
      unit: 'choice',
      choices: ['Sine', 'Saw', 'Square'],
    },
    cutoff: { label: 'Cutoff', min: 80, max: 8000, default: 8000, curve: 'log', unit: 'Hz' },
    resonance: { label: 'Resonance', min: 0, max: 1, default: 0, curve: 'linear', unit: '%' },
    // 2 ms at least, so a note never starts with a click
    attack: { label: 'Attack', min: 0.002, max: 2, default: 0.005, curve: 'log', unit: 's' },
    decay: { label: 'Decay', min: 0.02, max: 3, default: 0.3, curve: 'log', unit: 's' },
    sustain: { label: 'Sustain', min: 0, max: 1, default: 0.8, curve: 'linear', unit: '%' },
    release: { label: 'Release', min: 0.02, max: 4, default: 0.2, curve: 'log', unit: 's' },
    glide: { label: 'Glide time', min: 0, max: 0.4, default: 0, curve: 'linear', unit: 's' },
    wobble: { label: 'Wobble', min: 0, max: 1, default: 0, curve: 'linear', unit: '%' },
    // An index into LAB_LFO_PER_BEAT (src/audio/tone/voices.ts): always synced to the tempo.
    wobbleRate: {
      label: 'Wobble rate',
      min: 0,
      max: 3,
      default: 1,
      curve: 'linear',
      unit: 'choice',
      choices: ['Quarters', '8ths', '8th triplets', '16ths'],
    },
    drive: { label: 'Drive', min: 0, max: 1, default: 0, curve: 'linear', unit: '%' },
    sub: { label: 'Sub', min: 0, max: 1, default: 0, curve: 'linear', unit: '%' },
    subPath: {
      label: 'Sub path',
      min: 0,
      max: 1,
      default: 0,
      curve: 'linear',
      unit: 'choice',
      choices: ['Clean', 'Through drive'],
    },
    // An index into LAB_VOICES (src/audio/tone/voices.ts).
    voices: {
      label: 'Unison voices',
      min: 0,
      max: 3,
      default: 0,
      curve: 'linear',
      unit: 'choice',
      choices: ['1', '3', '5', '7'],
    },
    detune: { label: 'Detune', min: 0, max: 1, default: 0.3, curve: 'linear', unit: '%' },
    // P6-T2: a filter envelope opens the cutoff at each new note and closes it over Filter decay,
    // the snap of a funk lead. Off by default, so every lab step starts as it did.
    filterEnv: { label: 'Filter env', min: 0, max: 1, default: 0, curve: 'linear', unit: '%' },
    filterDecay: {
      label: 'Filter decay',
      min: 0.02,
      max: 2,
      default: 0.25,
      curve: 'log',
      unit: 's',
    },
  },
}

export const PRESETS: readonly Exclude<Preset, SampledPreset>[] = [
  FUNK_LEAD,
  WOBBLE_BASS,
  EP_KEYS,
  ROUND_BASS,
  WARM_TINES,
  LAB_SYNTH,
]

/**
 * Salamander Grand Piano V3 (a Yamaha C5 by Alexander Holm, CC BY 3.0: the ear drill credits him,
 * src/assets/LICENSES.md), re-encoded by scripts/encode-piano.sh: a sample every minor third over
 * 36-96, so no key repitches past a semitone. Not in PRESETS: it plays every ear prompt (P4-T10;
 * the user's pick of P4-T15's four).
 */
export const GRAND_PIANO: SampledPreset = {
  id: 'grand-piano',
  name: 'Grand Piano',
  description: 'A recorded grand piano, for ear prompts.',
  kind: 'sampled',
  voice: 'poly',
  // Its files aren't normalised: at +7, one degree cue (dev render, before the limiter) peaks with
  // EP Keys'. Its C4 at v13 runs hotter than its neighbours.
  levelDb: 7,
  velocityRangeDb: 18,
  notes: [36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87, 90, 93, 96],
  // The SFZ's own layers for where the prompts fall: 0.55-0.6 (cadences, chords) and 0.8 (the
  // question, echo phrases); the split sits between them.
  layers: [
    { folder: 'samples/piano/salamander/v10/', from: 0 },
    { folder: 'samples/piano/salamander/v13/', from: 0.7 },
  ],
  room: { wet: 0.2, decay: 1.4 },
  release: 1, // the SFZ's default (Release at half of 2 s)
  knobs: {},
}

/** Which of a sampled preset's layers plays a velocity (0..1): the loudest it reaches. */
export function layerAt(layers: SampledPreset['layers'], velocity: number): number {
  return Math.max(
    0,
    layers.findLastIndex((l) => velocity >= l.from),
  )
}

export function getPreset(id: Preset['id']): Preset {
  const preset = [...PRESETS, GRAND_PIANO].find((p) => p.id === id)
  if (!preset) throw new Error(`Unknown preset ${id}`)
  return preset
}

/**
 * A preset's knob values read from untrusted data (saved settings, a sound file): each of its
 * knobs a finite number clamped to its range, a choice rounded to one, else its default. Only the
 * preset's own knob ids are read, so nothing else in the data comes through.
 */
export function readKnobs(preset: Preset, raw: unknown): KnobValues {
  const values =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {}
  const out: KnobValues = {}
  for (const [id, spec] of Object.entries(preset.knobs)) {
    const x = Object.hasOwn(values, id) ? values[id] : undefined
    if (typeof x !== 'number' || !Number.isFinite(x)) {
      out[id] = spec.default
      continue
    }
    const v = Math.min(spec.max, Math.max(spec.min, x))
    out[id] = spec.unit === 'choice' ? Math.round(v) : v
  }
  return out
}

export function defaultKnobs(preset: Preset): KnobValues {
  const values: KnobValues = {}
  for (const [id, spec] of Object.entries(preset.knobs)) values[id] = spec.default
  return values
}

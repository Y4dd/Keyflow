// The presets, as data. Original sounds; names describe the sound, not an artist.

import type {
  FmPreset,
  KnobValues,
  LabPreset,
  LeadPreset,
  OrganPreset,
  PluckPreset,
  Preset,
  PresetId,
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
  levelDb: 0,
  velocityRangeDb: 12,
  saw: { level: 0.5 },
  square: { level: 0.35, detuneCents: 7 },
  bendFeel: true,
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
  levelDb: -12.1,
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
  description:
    'A reedy electric piano for funk comping: round when you play softly, biting when you dig in.',
  kind: 'fm',
  voice: 'poly',
  levelDb: -9.2,
  velocityRangeDb: 18,
  voices: 10,
  // a modulator at twice the note: odd harmonics only, the reedy, hollow bark (P7-T6)
  harmonicity: 2,
  amp: { attack: 0.003, decay: 3, sustain: 0.15, release: 0.6 },
  modulation: { attack: 0.003, decay: 0.5, sustain: 0.55, release: 0.5 },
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
  levelDb: -11.2,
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
  levelDb: -11.5,
  velocityRangeDb: 18,
  voices: 10,
  harmonicity: 1,
  amp: { attack: 0.003, decay: 5, sustain: 0.2, release: 0.5 },
  modulation: { attack: 0.002, decay: 0.35, sustain: 0.15, release: 0.4 },
  body: { hz: 220, db: 4 },
  tremoloHz: 4.2,
  knobs: {
    brightness: { label: 'Brightness', min: 0, max: 1, default: 1, curve: 'linear', unit: '%' },
    // Lower is warmer: the low-pass after the voices.
    tone: { label: 'Tone', min: 500, max: 8000, default: 5000, curve: 'log', unit: 'Hz' },
    tremolo: { label: 'Tremolo', min: 0, max: 0.8, default: 0.2, curve: 'linear', unit: '%' },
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
  levelDb: 4.4,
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

/** Velvet Lead (P7-T6): a round, high lead for soul and slow jams, gliding, singing as it's held. */
export const VELVET_LEAD: LeadPreset = {
  id: 'velvet-lead',
  name: 'Velvet Lead',
  description: 'A round, smooth lead that slides between legato notes and sings as you hold one.',
  kind: 'lead',
  voice: 'mono',
  levelDb: -2.8,
  velocityRangeDb: 10,
  saw: { level: 0 },
  square: { level: 0.6, detuneCents: 4 },
  sine: { level: 0.3 },
  filter: {
    q: 0.8,
    envOctaves: 1,
    env: { attack: 0.01, decay: 0.4, sustain: 0.6, release: 0.25 },
  },
  amp: { attack: 0.008, decay: 0.2, sustain: 0.9, release: 0.2 },
  bendFeel: true,
  knobs: {
    cutoff: { label: 'Cutoff', min: 200, max: 6000, default: 3500, curve: 'log', unit: 'Hz' },
    glide: { label: 'Glide time', min: 0, max: 0.3, default: 0.12, curve: 'linear', unit: 's' },
  },
}

/** Rubber Bass (P7-T6): a square and a sine through a resonant low-pass that pops on each note. */
export const RUBBER_BASS: LeadPreset = {
  id: 'rubber-bass',
  name: 'Rubber Bass',
  description: 'A bouncy synth bass: a squelchy filter pop on each note and a slide when legato.',
  kind: 'lead',
  voice: 'mono',
  levelDb: -15.5,
  velocityRangeDb: 10,
  saw: { level: 0 },
  square: { level: 0.5, detuneCents: 0 },
  sine: { level: 0.45 },
  filter: {
    q: 6,
    envOctaves: 2.2,
    env: { attack: 0.003, decay: 0.18, sustain: 0.15, release: 0.12 },
  },
  amp: { attack: 0.003, decay: 0.2, sustain: 0.9, release: 0.1 },
  knobs: { ...bass(260), glide: { ...bass(260).glide, default: 0.06 } },
}

/** Funk Pluck (P7-T6): short, biting comping chords on the 16ths. */
export const FUNK_PLUCK: PluckPreset = {
  id: 'funk-pluck',
  name: 'Funk Pluck',
  description: 'A bright, plucked keyboard for short funk chords. Play harder for more snap.',
  kind: 'pluck',
  voice: 'poly',
  levelDb: -10,
  velocityRangeDb: 16,
  voices: 10,
  width: 0.3,
  amp: { attack: 0.002, decay: 0.35, sustain: 0.15, release: 0.3 },
  filter: { q: 2.5, octaves: 3.5, env: { attack: 0.002, decay: 0.12, sustain: 0.2, release: 0.1 } },
  knobs: {
    // Lower is duller: the filter's resting point, under each note's snap.
    tone: { label: 'Tone', min: 150, max: 3000, default: 500, curve: 'log', unit: 'Hz' },
  },
}

/** Soul Organ (P7-T6): sustained soul chords and pads. */
export const DRAWBAR_ORGAN: OrganPreset = {
  id: 'drawbar-organ',
  name: 'Soul Organ',
  description: 'A drawbar organ for held chords, with a click on each note and a rotating swirl.',
  kind: 'organ',
  voice: 'poly',
  levelDb: -15.4,
  velocityRangeDb: 6, // less than the other keys (an organ barely answers touch), still audible
  voices: 10,
  drawbars: [0.9, 1, 0.8, 0.6, 0, 0.4, 0, 0.35, 0, 0.2, 0, 0.25, 0, 0, 0, 0.3],
  percussion: { harmonic: 3, level: 0.5, decay: 0.2 },
  amp: { attack: 0.006, decay: 0.1, sustain: 1, release: 0.3 },
  rotaryHz: 5.5,
  knobs: {
    rotary: { label: 'Rotary', min: 0, max: 1, default: 0.3, curve: 'linear', unit: '%' },
  },
}

/** The sound picker's order (P7-T6): leads, basses, keys, then Lab Synth. */
export const PRESETS: readonly Extract<Exclude<Preset, SampledPreset>, { id: PresetId }>[] = [
  FUNK_LEAD,
  VELVET_LEAD,
  WOBBLE_BASS,
  ROUND_BASS,
  RUBBER_BASS,
  EP_KEYS,
  WARM_TINES,
  FUNK_PLUCK,
  DRAWBAR_ORGAN,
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
  // Its files aren't normalised: the level puts it at the keys' loudness in the sound audit (P7-T6).
  // Its C4 at v13 runs hotter than its neighbours.
  levelDb: 2.6,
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

/**
 * The jazz backing's sounds (P10-T3): the grooves' parts play them (GROOVE_PARTS in
 * src/audio/tone/groove.ts), so they're not in the sound picker. Each is levelled as a sound of
 * its role too (src/dev/soundTarget.ts), and the groove plays it at its own part level.
 */
export const UPRIGHT_BASS: LeadPreset<'upright-bass'> = {
  id: 'upright-bass',
  name: 'Upright Bass',
  description: 'A round, upright-like bass: a soft pluck that fades, with no buzz.',
  kind: 'lead',
  voice: 'mono',
  levelDb: -10,
  velocityRangeDb: 12,
  // mostly the sine: a little saw through a closed filter is the string, its quick sweep the pluck
  saw: { level: 0.5 },
  square: { level: 0, detuneCents: 0 },
  sine: { level: 0.8 },
  filter: {
    q: 0.7,
    envOctaves: 2.5,
    env: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.08 },
  },
  amp: { attack: 0.004, decay: 1.1, sustain: 0.2, release: 0.1 },
  knobs: {
    cutoff: { label: 'Cutoff', min: 80, max: 2000, default: 650, curve: 'log', unit: 'Hz' },
    // no glide: a walking line's notes are each plucked
    glide: { label: 'Glide time', min: 0, max: 0.3, default: 0, curve: 'linear', unit: 's' },
  },
}

export const MELLOW_EP: TinesPreset<'mellow-ep'> = {
  id: 'mellow-ep',
  name: 'Mellow EP',
  description: 'A soft, round electric piano for jazz comping: little bark, a slow tremolo.',
  kind: 'tines',
  voice: 'poly',
  levelDb: -12,
  velocityRangeDb: 16,
  voices: 10,
  harmonicity: 1,
  amp: { attack: 0.003, decay: 4, sustain: 0.2, release: 0.5 },
  modulation: { attack: 0.002, decay: 0.4, sustain: 0.15, release: 0.4 },
  body: { hz: 200, db: 4 },
  tremoloHz: 3.5,
  knobs: {
    brightness: { label: 'Brightness', min: 0, max: 1, default: 1, curve: 'linear', unit: '%' },
    tone: { label: 'Tone', min: 500, max: 8000, default: 4000, curve: 'log', unit: 'Hz' },
    tremolo: { label: 'Tremolo', min: 0, max: 0.8, default: 0.12, curve: 'linear', unit: '%' },
  },
}

/** The grand voiced low for comping: its soft layer at every velocity, so it never gets bright. */
export const COMP_GRAND: SampledPreset = {
  ...GRAND_PIANO,
  id: 'comp-grand',
  name: 'Comping Grand',
  description: 'The grand, soft-voiced for comping.',
  levelDb: 5.6,
  layers: [GRAND_PIANO.layers[0]!],
}

const BACKING_PRESETS: readonly Preset[] = [UPRIGHT_BASS, MELLOW_EP, COMP_GRAND]

/** Which of a sampled preset's layers plays a velocity (0..1): the loudest it reaches. */
export function layerAt(layers: SampledPreset['layers'], velocity: number): number {
  return Math.max(
    0,
    layers.findLastIndex((l) => velocity >= l.from),
  )
}

/** A preset as the sound set playing voices it (its fields; names and knobs never change). */
export function getPreset(id: Preset['id']): Preset {
  const preset = [...PRESETS, GRAND_PIANO, ...BACKING_PRESETS].find((p) => p.id === id)
  if (!preset) throw new Error(`Unknown preset ${id}`)
  return voiced(voiced(preset, SET_VOICINGS[soundSet][id]), JAZZ_VOICINGS[jazzSet][id])
}

/**
 * P7-T6's taste round: three voicings of the whole set, auditioned from the sound drawer. Each
 * meets the target (src/dev/soundTarget.ts), so the pick is character, not level.
 * shortcut: the round's scaffolding; the pick folds into the presets above and this goes.
 */
export const SOUND_SETS = [
  { id: 'warm', name: 'Warm' },
  { id: 'between', name: 'Between' },
  { id: 'bite', name: 'Bite' },
] as const
export type SoundSetId = (typeof SOUND_SETS)[number]['id']
export const DEFAULT_SOUND_SET: SoundSetId = 'between'
let soundSet: SoundSetId = DEFAULT_SOUND_SET

/** Which set getPreset voices; the engine rebuilds its instruments after a change. */
export const currentSoundSet = () => soundSet
export function setSoundSet(id: SoundSetId) {
  soundSet = id
}

type Voicing = Record<string, unknown>
/** Each set's changes from the presets above (Between is them as written). */
const SET_VOICINGS: Record<SoundSetId, Partial<Record<Preset['id'], Voicing>>> = {
  between: {},
  // rounder: softer filter snaps, more body, slower swirls
  warm: {
    'funk-lead': {
      levelDb: -0.9,
      saw: { level: 0.4 },
      square: { level: 0.45 },
      filter: { q: 2, envOctaves: 1.8 },
    },
    'velvet-lead': {
      square: { level: 0.55 },
      sine: { level: 0.33 },
    },
    'round-bass': { filter: { q: 1.2, envOctaves: 1.4 } },
    'rubber-bass': { filter: { q: 5, envOctaves: 2 } },
    'ep-keys': { modulation: { decay: 0.7, sustain: 0.45 } },
    'warm-tines': { levelDb: -12.5, body: { hz: 220, db: 5 }, tremoloHz: 3.5 },
    'funk-pluck': { width: 0.4, filter: { q: 1.5, octaves: 2.8 } },
    'drawbar-organ': { percussion: { harmonic: 3, level: 0.3, decay: 0.25 }, rotaryHz: 1.2 },
  },
  // brighter: harder filter snaps, more bark and click, faster swirls
  bite: {
    'funk-lead': {
      saw: { level: 0.6 },
      square: { level: 0.25 },
      filter: { q: 4, envOctaves: 3.2 },
    },
    'velvet-lead': {
      levelDb: -3.7,
      square: { level: 0.7 },
      sine: { level: 0.2 },
    },
    'round-bass': { filter: { q: 2, envOctaves: 2.2 } },
    'rubber-bass': { filter: { q: 6.5, envOctaves: 2.6 } },
    'ep-keys': { modulation: { decay: 0.35, sustain: 0.75 } },
    'warm-tines': { levelDb: -10.8, body: { hz: 220, db: 2 }, tremoloHz: 5 },
    'funk-pluck': { width: 0.2, filter: { q: 3.5, octaves: 4.2 } },
    'drawbar-organ': { percussion: { harmonic: 2, level: 0.7, decay: 0.15 }, rotaryHz: 6.5 },
  },
}

/**
 * P10-T3's taste round: three voicings of the jazz backing (the brushes kit, the upright bass
 * and both comping keys), auditioned from the sound drawer over a ii-V-I. Each meets the target.
 * shortcut: the round's scaffolding, as SOUND_SETS; the pick folds into the presets above and
 * BRUSHES' one kit, and this goes.
 */
export const JAZZ_SETS = [
  { id: 'hush', name: 'Hush' },
  { id: 'club', name: 'Club' },
  { id: 'studio', name: 'Studio' },
] as const
export type JazzSetId = (typeof JAZZ_SETS)[number]['id']
export const DEFAULT_JAZZ_SET: JazzSetId = 'club'
let jazzSet: JazzSetId = DEFAULT_JAZZ_SET

/** Which jazz set getPreset (and the brushes kit) voices; the engine rebuilds after a change. */
export const currentJazzSet = () => jazzSet
export function setJazzSet(id: JazzSetId) {
  jazzSet = id
}

/** Each jazz set's changes from the backing presets above (Club is them as written). */
const JAZZ_VOICINGS: Record<JazzSetId, Partial<Record<Preset['id'], Voicing>>> = {
  club: {},
  // darker and closer: less string, a slower tremolo, the grand dry
  hush: {
    'upright-bass': { saw: { level: 0.42 }, filter: { q: 0.6, envOctaves: 2.2 } },
    'mellow-ep': { modulation: { decay: 0.35, sustain: 0.13 }, tremoloHz: 2.8 },
    'comp-grand': { room: undefined },
  },
  // brighter: more finger on the string, more bell, the grand's hard layer when dug in
  studio: {
    'upright-bass': { levelDb: -10.7, saw: { level: 0.6 }, filter: { q: 1, envOctaves: 2.8 } },
    'mellow-ep': {
      levelDb: -11,
      modulation: { decay: 0.45, sustain: 0.18 },
      body: { hz: 200, db: 2 },
      tremoloHz: 4.5,
    },
    'comp-grand': { levelDb: 3, layers: GRAND_PIANO.layers },
  },
}

/** The preset with a voicing's fields over its own, objects merged a level down. */
function voiced<P extends Preset>(preset: P, voicing: Voicing | undefined): P {
  if (!voicing) return preset
  const out: Record<string, unknown> = { ...preset }
  for (const [k, v] of Object.entries(voicing))
    out[k] = isPlain(v) && isPlain(out[k]) ? { ...out[k], ...v } : v
  return out as P
}
const isPlain = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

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

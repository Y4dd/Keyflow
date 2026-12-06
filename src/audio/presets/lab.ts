// The sound lab's steps (P6-T1), pure data. Each names its knob before using the word, shows only
// its own knobs on Lab Synth (./index.ts), starts from Lab Synth's plain defaults plus what the
// lesson needs, says what to listen for, and sets a short challenge. A challenge part passes on
// a note played while its test holds, so it's heard, not just set.

import { defaultKnobs, LAB_SYNTH } from './index.ts'
import type { KnobValues, LabKnob } from './types.ts'

/** What a challenge part looks at: the knobs as a note starts, and whether a key was held then. */
export interface LabPlay {
  knobs: KnobValues
  /** Another key was down as this one went down: the glide step's legato. */
  legato: boolean
}

export interface LabPart {
  /** One action, ending in what to play. */
  say: string
  test(play: LabPlay): boolean
}

export interface LabStep {
  id: string
  title: string
  /** What the knobs are, in plain words, before the step uses them. */
  intro: string
  knobs: readonly LabKnob[]
  /** Set over Lab Synth's defaults as the step opens. */
  start: Partial<Record<LabKnob, number>>
  listen: string
  challenge: readonly LabPart[]
}

/** A knob's value in a play (every Lab Synth knob is set, so 0 never shows). */
const n = (p: LabPlay, knob: LabKnob): number => p.knobs[knob] ?? 0

const choice = (knob: LabKnob, label: string): number => {
  const i = LAB_SYNTH.knobs[knob].choices?.indexOf(label) ?? -1
  if (i < 0) throw new Error(`${knob} has no choice ${label}`)
  return i
}
const SINE = choice('wave', 'Sine')
const SAW = choice('wave', 'Saw')
const SQUARE = choice('wave', 'Square')
const EIGHTHS = choice('wobbleRate', '8ths')
const TRIPLETS = choice('wobbleRate', '8th triplets')
const THROUGH = choice('subPath', 'Through drive')
const CLEAN = choice('subPath', 'Clean')
const FIVE = choice('voices', '5')

export const LAB_STEPS: readonly LabStep[] = [
  {
    id: 'wave',
    title: 'Waveforms',
    intro:
      'An oscillator makes the raw tone by repeating one shape, its waveform, hundreds of times a second. The shape sets the colour.',
    knobs: ['wave'],
    start: { wave: SINE },
    listen:
      'Sine is pure and soft, like a whistle. Saw is bright and buzzy. Square sits between: hollow, like a clarinet.',
    challenge: [
      { say: 'Play a note on Sine.', test: (p) => p.knobs.wave === SINE },
      { say: 'Pick Saw and play the same note.', test: (p) => p.knobs.wave === SAW },
      { say: 'Pick Square and play it again.', test: (p) => p.knobs.wave === SQUARE },
    ],
  },
  {
    id: 'filter',
    title: 'Filter',
    intro:
      'A filter takes the highs away. Cutoff is where it starts cutting: lower is darker. Resonance makes the sound ring right at the cutoff.',
    knobs: ['cutoff', 'resonance'],
    start: { cutoff: 500 },
    listen:
      'Hold a note and sweep Cutoff slowly: it opens like a mouth saying “ooh-aah”. With Resonance up, the sweep whistles.',
    challenge: [
      {
        say: 'Turn Cutoff below 300 Hz and play: dark and muffled.',
        test: (p) => n(p, 'cutoff') <= 300,
      },
      {
        say: 'Open Cutoff past 3 kHz and play: bright again.',
        test: (p) => n(p, 'cutoff') >= 3000,
      },
      {
        say: 'Turn Resonance past 60%, Cutoff back under 3 kHz, and play: it rings.',
        test: (p) => n(p, 'resonance') >= 0.6 && n(p, 'cutoff') < 3000,
      },
    ],
  },
  {
    id: 'envelope',
    title: 'Envelopes',
    intro:
      'An envelope shapes each note over time. Attack: how fast it starts. Decay: how fast it falls to Sustain, the level it holds while the key is down. Release: how long it fades after you let go.',
    knobs: ['attack', 'decay', 'sustain', 'release'],
    start: { cutoff: 2500 },
    listen:
      'A pluck starts at once and dies away even while you hold the key. A pad swells in slowly and fades after you let go.',
    challenge: [
      {
        say: 'Make a pluck: Attack under 10 ms, Decay under 300 ms, Sustain at 0. Hold a key.',
        test: (p) => n(p, 'attack') <= 0.01 && n(p, 'decay') < 0.3 && n(p, 'sustain') <= 0.05,
      },
      {
        say: 'Make a pad: Attack over 500 ms, Sustain over 70%, Release over 1000 ms. Hold a key.',
        test: (p) => n(p, 'attack') >= 0.5 && n(p, 'sustain') >= 0.7 && n(p, 'release') >= 1,
      },
    ],
  },
  {
    id: 'glide',
    title: 'Glide',
    intro:
      'Glide slides the pitch from one note to the next instead of jumping. It works only when you play legato: press the next key before you let go of the last.',
    knobs: ['glide'],
    start: { cutoff: 3000 },
    listen:
      'Legato notes slide; notes with a gap between them still jump. A longer Glide time makes a slower slide.',
    challenge: [
      {
        say: 'Set Glide time past 100 ms, hold a key and press another before letting go.',
        test: (p) => n(p, 'glide') >= 0.1 && p.legato,
      },
      {
        say: 'Turn it past 250 ms and slide again: slower.',
        test: (p) => n(p, 'glide') >= 0.25 && p.legato,
      },
    ],
  },
  {
    id: 'wobble',
    title: 'Wobble',
    intro:
      'An LFO is a slow wave that turns a knob for you. Here it sweeps the cutoff down and back up: a wobble. It moves in time with the groove’s tempo.',
    knobs: ['wobble', 'wobbleRate'],
    start: { cutoff: 1500, resonance: 0.4 },
    listen:
      '8ths wobble twice a beat, straight with the groove. 8th triplets wobble three times a beat and roll across it.',
    challenge: [
      {
        say: 'Turn Wobble past 50% on 8ths and hold a low note.',
        test: (p) => n(p, 'wobble') >= 0.5 && p.knobs.wobbleRate === EIGHTHS,
      },
      {
        say: 'Switch to 8th triplets and hold a note again.',
        test: (p) => n(p, 'wobble') >= 0.5 && p.knobs.wobbleRate === TRIPLETS,
      },
    ],
  },
  {
    id: 'drive',
    title: 'Drive and sub',
    intro:
      'Drive pushes the sound until its edges flatten: grit. A sub is a pure sine an octave below, the weight you feel more than hear. Its path sends it around the drive or through it.',
    knobs: ['drive', 'sub', 'subPath'],
    start: { cutoff: 1200 },
    listen:
      'Drive gives the saw bite. Driven, the sub turns from a round low hum into a buzz that blurs the bass, so it goes around the drive.',
    challenge: [
      { say: 'Turn Drive past 60% and play low: gritty.', test: (p) => n(p, 'drive') >= 0.6 },
      {
        say: 'Bring Sub past 50% and play the same note: weight under the grit.',
        test: (p) => n(p, 'drive') >= 0.6 && n(p, 'sub') >= 0.5 && p.knobs.subPath === CLEAN,
      },
      {
        say: 'Set Sub path to Through drive and play it: the low end buzzes.',
        test: (p) => n(p, 'drive') >= 0.6 && n(p, 'sub') >= 0.5 && p.knobs.subPath === THROUGH,
      },
      {
        say: 'Back to Clean and play it: round again.',
        test: (p) => n(p, 'drive') >= 0.6 && n(p, 'sub') >= 0.5 && p.knobs.subPath === CLEAN,
      },
    ],
  },
  {
    id: 'unison',
    title: 'Detune and unison',
    intro:
      'Unison stacks copies of the oscillator, its voices. Detune pulls them slightly out of tune with each other, and the small clashes make one note sound wide.',
    knobs: ['voices', 'detune'],
    start: { cutoff: 4000, detune: 0 },
    listen:
      'One voice is a single thin line. Five, detuned, shimmer like a section. Too much detune turns sour.',
    challenge: [
      {
        say: 'Pick 5 voices, turn Detune past 50% and play: wide.',
        test: (p) => n(p, 'voices') >= FIVE && n(p, 'detune') >= 0.5,
      },
      {
        say: 'Pull Detune under 10% and play: one narrow note again.',
        test: (p) => n(p, 'voices') >= FIVE && n(p, 'detune') <= 0.1,
      },
    ],
  },
]

/** Every Lab Synth knob as a step opens: the defaults, then the step's own start. */
export function labStart(step: LabStep): KnobValues {
  return { ...defaultKnobs(LAB_SYNTH), ...step.start }
}

/** The next part still to pass after a note played as `play`, from part `part`. */
export function labAdvance(step: LabStep, part: number, play: LabPlay): number {
  return step.challenge[part]?.test(play) ? part + 1 : part
}

export interface LabGroup {
  /** A word the steps use (checklist rule 10). */
  title: string
  knobs: readonly LabKnob[]
  /** The "?" by its title: names the knobs no step teaches, and what to listen for. */
  help?: { about: string; text: string }
}

/** The editor's columns (P6-T2): every Lab Synth knob once, grouped as the steps teach them. */
export const LAB_GROUPS: readonly LabGroup[] = [
  { title: 'Oscillator', knobs: ['wave', 'voices', 'detune', 'glide'] },
  {
    title: 'Filter',
    knobs: ['cutoff', 'resonance', 'filterEnv', 'filterDecay'],
    // P6-T11: a "?", not a ninth step (the two knobs only add to Filter and Envelopes) nor a
    // visible line (it pushed the editor 58px past the card at 1280×720)
    help: {
      about: 'Filter env and Filter decay',
      text: 'Filter env opens Cutoff as each note starts, and Filter decay closes it again: listen for a bright snap at the start of each note that turns darker as it holds.',
    },
  },
  { title: 'Envelopes', knobs: ['attack', 'decay', 'sustain', 'release'] },
  { title: 'Wobble', knobs: ['wobble', 'wobbleRate'] },
  { title: 'Drive and sub', knobs: ['drive', 'sub', 'subPath'] },
]

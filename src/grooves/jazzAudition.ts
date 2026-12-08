// P10-T3's audition backing: the brushes, upright bass and comping keys over a plain two-feel, so
// the taste round hears the sounds before P10-T4's grooves exist. Not in GROOVES (the picker,
// Learn's items): Jam's chart offers it as its drums and bass. Original, as every groove.
// shortcut: straight 8ths and a fixed root-5th bass; P10-T4's grooves (swung, walking) replace it,
// and a chart saved with it falls back to the default backing (src/storage/settings.ts).

import type { Groove } from './groove.ts'
import { GROOVES } from './library.ts'

/** ii-V-I in C at 96: ride on the beats, a slap on 2 and 4 swirled into from 1 and 3. */
const PATTERN: Omit<Groove, 'id' | 'name' | 'parts'> = {
  tempo: 96,
  swing: 0,
  kit: 'brushes',
  key: { tonic: 0, mode: 'major' },
  bars: 4,
  progression: [
    { rn: 'ii7', beats: 4 },
    { rn: 'V7', beats: 4 },
    { rn: 'Imaj7', beats: 8 },
  ],
  drums: {
    kick: [0.5, 0, 0, 0, 0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0, 0, 0],
    clap: [0.8, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0, 0, 0], // the swirl
    snare: [0, 0, 0, 0, 0.9, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0], // the slap
    hat: [0, 0, 0.35, 0, 0, 0, 0.35, 0, 0, 0, 0.35, 0, 0, 0, 0.35, 0], // taps
    openHat: [0.7, 0, 0, 0, 0.55, 0, 0, 0, 0.7, 0, 0, 0, 0.55, 0, 0, 0], // the ride
  },
  bass: {
    steps: 16,
    register: 36,
    notes: [
      { step: 0, length: 7, velocity: 0.85, degree: 1 },
      { step: 8, length: 7, velocity: 0.75, degree: 5 },
    ],
  },
  chords: {
    steps: 16,
    // 3rd, 7th and root above, low: a soft comp under the solo
    voicing: [1, 3, 4],
    register: 50,
    hits: [
      { step: 0, length: 5, velocity: 0.55 },
      { step: 10, length: 2, velocity: 0.45 },
    ],
  },
  soloScale: 'major',
  altScales: ['major pentatonic'],
}

/** The two keys to hear it with: the mellow EP and the grand. */
export const JAZZ_AUDITION: readonly Groove[] = [
  { ...PATTERN, id: 'jazz-audition-ep', name: 'Jazz sounds: EP (audition)', parts: 'jazz-ep' },
  {
    ...PATTERN,
    id: 'jazz-audition-grand',
    name: 'Jazz sounds: grand (audition)',
    parts: 'jazz-grand',
  },
]

/** What Jam's chart can play over: the grooves, then the audition. */
export const BACKINGS: readonly Groove[] = [...GROOVES, ...JAZZ_AUDITION]

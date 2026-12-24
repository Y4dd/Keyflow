// The grooves the app ships. Original patterns, not modelled on any song or named after anyone.
// Bass degrees are chord-relative, so they're picked to stay in the key under every chord
// (library.test.ts checks it); chord voicings stay chord tones.
//
// The funk and soul grooves play an eight-bar arrangement (P14-T2) over their four-bar loop: one bar
// four times, a fuller second half whose bar 6 moves a stab, and a fill at the end of bar 8, where
// the stabs leave room and the bass leads back to the one. A bar's own bass keeps to chord tones (and
// the vamp's 4th), so it holds under any chord a chart or a comping run puts there.

import type { Progression } from '../music/progressions.ts'
import {
  BEATS_PER_BAR,
  STEPS_PER_BEAT,
  type BassNote,
  type DrumVoice,
  type Groove,
  type Hit,
} from './groove.ts'

const BAR_STEPS = BEATS_PER_BAR * STEPS_PER_BEAT

/** One beat's four 16ths, repeated for a bar. */
const everyBeat = (beat: number[]) => [...beat, ...beat, ...beat, ...beat]

/** The arrangement's eight bars: `bar` four times, then `fuller` with bar 6 its own, and the last. */
const eight = <T>(bar: T, fuller: T, six: T, last: T): T[] => [
  bar,
  bar,
  bar,
  bar,
  fuller,
  six,
  fuller,
  last,
]

type Drums = Groove['drums']

/** One-bar drum patterns end to end; a voice a bar leaves out rests in it. */
function drumForm(bars: Drums[]): Drums {
  const voices = new Set(bars.flatMap((b) => Object.keys(b) as DrumVoice[]))
  const rest = Array<number>(BAR_STEPS).fill(0)
  return Object.fromEntries([...voices].map((v) => [v, bars.flatMap((b) => b[v] ?? rest)]))
}

/** One-bar bass or chord patterns end to end. */
const form = <H extends Hit>(bars: H[][]): H[] =>
  bars.flatMap((hits, b) => hits.map((h) => ({ ...h, step: b * BAR_STEPS + h.step })))

const VAMP_DRUMS: Drums = {
  kick: [1, 0, 0, 0, 0, 0, 0.8, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.3],
  hat: [0.7, 0.4, 0.6, 0.4, 0.7, 0.4, 0.6, 0.4, 0.7, 0.4, 0.6, 0.4, 0.7, 0.4, 0.6, 0],
  openHat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5],
}
/** A clap on the backbeat, a kick under the bass's octave, a ghost snare. */
const VAMP_FULLER: Drums = {
  ...VAMP_DRUMS,
  kick: [1, 0, 0, 0.5, 0, 0, 0.8, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0.2, 0, 0, 1, 0, 0, 0.3],
  clap: [0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0, 0, 0, 0.4, 0, 0, 0],
}
/** Kick, bass and stab together on the "and" of 4, into the IV. */
const VAMP_PUSH: Drums = {
  ...VAMP_FULLER,
  kick: [1, 0, 0, 0.5, 0, 0, 0.8, 0, 0, 0, 1, 0, 0, 0, 0.6, 0],
}
/** The hats stop on beat 4, and the snare climbs into the one. */
const VAMP_FILL: Drums = {
  kick: VAMP_FULLER.kick,
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0.2, 0, 0.4, 0.8, 0, 0.45, 0.65],
  clap: [0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  hat: [0.7, 0.4, 0.6, 0.4, 0.7, 0.4, 0.6, 0.4, 0.7, 0.4, 0.6, 0.4, 0, 0, 0, 0],
}
const VAMP_BASS: BassNote[] = [
  { step: 0, length: 3, velocity: 1, degree: 1 },
  { step: 3, length: 1, velocity: 0.7, degree: 8 },
  { step: 6, length: 2, velocity: 0.9, degree: 7, octave: -1 },
  { step: 10, length: 2, velocity: 0.9, degree: 5 },
  { step: 14, length: 1, velocity: 0.6, degree: 4 },
]
/** Under the fill, the root again, then the 3rd and 4th below: over the IV they climb into the i. */
const VAMP_BASS_LAST: BassNote[] = [
  ...VAMP_BASS.slice(0, 3),
  { step: 10, length: 2, velocity: 0.9, degree: 1 },
  { step: 12, length: 2, velocity: 0.8, degree: 3, octave: -1 },
  { step: 14, length: 1, velocity: 0.75, degree: 4, octave: -1 },
]
const VAMP_STABS: Hit[] = [
  { step: 2, length: 1, velocity: 0.75 },
  { step: 7, length: 2, velocity: 0.65 },
  { step: 12, length: 1, velocity: 0.6 },
]
const VAMP_STABS_PUSH: Hit[] = [...VAMP_STABS.slice(0, 2), { step: 14, length: 1, velocity: 0.65 }]

export const ELECTRO_FUNK_VAMP: Groove = {
  id: 'electro-funk-vamp',
  name: 'Electro-funk vamp',
  tempo: 108,
  swing: 0.15,
  rhythmStyle: 'Funk',
  kit: 'machine',
  key: { tonic: 2, mode: 'minor' },
  bars: 4,
  progression: [
    { rn: 'i7', beats: 8 },
    { rn: 'IV7', beats: 8 },
  ],
  drums: drumForm(eight(VAMP_DRUMS, VAMP_FULLER, VAMP_PUSH, VAMP_FILL)),
  bass: {
    steps: 8 * BAR_STEPS,
    register: 36,
    notes: form(eight(VAMP_BASS, VAMP_BASS, VAMP_BASS, VAMP_BASS_LAST)),
  },
  chords: {
    steps: 8 * BAR_STEPS,
    voicing: [1, 3, 4],
    register: 57,
    hits: form(eight(VAMP_STABS, VAMP_STABS, VAMP_STABS_PUSH, VAMP_STABS.slice(0, 2))),
  },
  soloScale: 'minor pentatonic',
  altScales: ['dorian', 'minor blues'],
}

const SOUL_DRUMS: Drums = {
  kick: [1, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0.9, 0, 0, 0, 0, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0.2, 0, 0, 0, 0, 1, 0, 0, 0.25],
  hat: [0.6, 0, 0.35, 0.2, 0.6, 0, 0.35, 0, 0.6, 0, 0.35, 0.2, 0.6, 0, 0.35, 0],
}
/** The hats run in 16ths, with a ghost snare and a kick under the bass's last note. */
const SOUL_FULLER: Drums = {
  kick: [1, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0.9, 0, 0, 0, 0.45, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0.2, 0, 0.2, 0, 0, 1, 0, 0, 0.25],
  hat: everyBeat([0.6, 0.2, 0.35, 0.25]),
}
/** A soft roll on beat 4. */
const SOUL_FILL: Drums = {
  kick: SOUL_DRUMS.kick,
  snare: [0, 0, 0, 0, 1, 0, 0, 0.2, 0, 0.2, 0, 0, 0.85, 0.3, 0.45, 0.65],
  hat: [0.6, 0.2, 0.35, 0.25, 0.6, 0.2, 0.35, 0.25, 0.6, 0.2, 0.35, 0.25, 0, 0, 0, 0],
}
const SOUL_BASS: BassNote[] = [
  { step: 0, length: 5, velocity: 0.95, degree: 1 },
  { step: 6, length: 1, velocity: 0.7, degree: 5, octave: -1 },
  { step: 7, length: 1, velocity: 0.8, degree: 1 },
  { step: 10, length: 2, velocity: 0.85, degree: 3 },
  { step: 12, length: 2, velocity: 0.8, degree: 5 },
  // The chord's 7th below, before the next chord.
  { step: 14, length: 2, velocity: 0.7, degree: 7, octave: -1 },
]
/** Down the V's 7th, 5th and 3rd, a half step under the I's root. */
const SOUL_BASS_LAST: BassNote[] = [
  ...SOUL_BASS.slice(0, 3),
  { step: 10, length: 2, velocity: 0.85, degree: 7, octave: -1 },
  { step: 12, length: 2, velocity: 0.8, degree: 5, octave: -1 },
  { step: 14, length: 2, velocity: 0.75, degree: 3, octave: -1 },
]
const SOUL_CHORDS: Hit[] = [
  { step: 0, length: 6, velocity: 0.55 },
  { step: 10, length: 5, velocity: 0.5 },
]

/** A laid-back backbeat in E♭ major: a held chord on the one, a push into beat 3, ghost snares. */
export const SOUL_GROOVE: Groove = {
  id: 'soul-groove',
  name: 'Soul groove',
  tempo: 84,
  swing: 0.3,
  rhythmStyle: 'Soul',
  kit: 'funk',
  key: { tonic: 3, mode: 'major' },
  bars: 4,
  progression: [
    { rn: 'Imaj7', beats: 4 },
    { rn: 'vi7', beats: 4 },
    { rn: 'ii7', beats: 4 },
    { rn: 'V7', beats: 4 },
  ],
  drums: drumForm(eight(SOUL_DRUMS, SOUL_FULLER, SOUL_FULLER, SOUL_FILL)),
  bass: {
    steps: 8 * BAR_STEPS,
    register: 36,
    notes: form(eight(SOUL_BASS, SOUL_BASS, SOUL_BASS, SOUL_BASS_LAST)),
  },
  chords: {
    steps: 8 * BAR_STEPS,
    voicing: [1, 2, 3, 4],
    register: 55,
    hits: form(
      eight(
        SOUL_CHORDS,
        SOUL_CHORDS,
        [SOUL_CHORDS[0]!, { step: 7, length: 6, velocity: 0.5 }], // early, with the kick
        [SOUL_CHORDS[0]!, { step: 10, length: 2, velocity: 0.5 }],
      ),
    ),
  },
  soloScale: 'major pentatonic',
  altScales: ['major'],
}

const SLOW_DRUMS: Drums = {
  kick: [1, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0.4],
  snare: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  clap: [0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0],
  rim: [0, 0, 0, 0, 0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0.25, 0, 0],
  hat: everyBeat([0.45, 0.2, 0.3, 0.2]),
}
/** Ghost snares around the backbeat, and an open hat before the next bar. */
const SLOW_FULLER: Drums = {
  ...SLOW_DRUMS,
  snare: [0, 0, 0, 0, 0, 0.2, 0, 0, 1, 0, 0, 0.2, 0, 0, 0, 0],
  openHat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.4, 0],
}
const SLOW_FILL: Drums = {
  ...SLOW_DRUMS,
  kick: [1, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0],
  snare: [0, 0, 0, 0, 0, 0.2, 0, 0, 1, 0, 0, 0.2, 0.45, 0, 0.4, 0.6],
  hat: [0.45, 0.2, 0.3, 0.2, 0.45, 0.2, 0.3, 0.2, 0.45, 0.2, 0.3, 0.2, 0, 0, 0, 0],
}
const SLOW_BASS: BassNote[] = [
  { step: 0, length: 6, velocity: 0.9, degree: 1 },
  { step: 6, length: 2, velocity: 0.6, degree: 5, octave: -1 },
  { step: 10, length: 3, velocity: 0.8, degree: 3 },
  { step: 14, length: 2, velocity: 0.7, degree: 5 },
]
/** The 5th then the 3rd: over the I, a half step under the IV's root. */
const SLOW_BASS_LAST: BassNote[] = [
  ...SLOW_BASS.slice(0, 2),
  { step: 10, length: 3, velocity: 0.8, degree: 5 },
  { step: 14, length: 2, velocity: 0.75, degree: 3 },
]
const SLOW_CHORDS: Hit[] = [
  { step: 0, length: 10, velocity: 0.5 },
  { step: 10, length: 6, velocity: 0.38 },
]

/** Half-time and lush in D♭ major: the snare and clap on beat 3, chords left ringing. */
export const SLOW_JAM: Groove = {
  id: 'slow-jam',
  name: 'Slow jam',
  tempo: 70,
  swing: 0.3,
  rhythmStyle: 'Soul',
  kit: 'machine',
  key: { tonic: 1, mode: 'major' },
  bars: 4,
  progression: [
    { rn: 'IVmaj7', beats: 4 },
    { rn: 'iii7', beats: 4 },
    { rn: 'ii7', beats: 4 },
    { rn: 'Imaj7', beats: 4 },
  ],
  drums: drumForm(eight(SLOW_DRUMS, SLOW_FULLER, SLOW_FULLER, SLOW_FILL)),
  bass: {
    steps: 8 * BAR_STEPS,
    register: 36,
    notes: form(eight(SLOW_BASS, SLOW_BASS, SLOW_BASS, SLOW_BASS_LAST)),
  },
  chords: {
    steps: 8 * BAR_STEPS,
    // 3rd, 7th, root and 5th above: wide and open.
    voicing: [1, 3, 4, 6],
    register: 52,
    hits: form(
      eight(
        SLOW_CHORDS,
        SLOW_CHORDS,
        [
          { step: 0, length: 6, velocity: 0.5 },
          { step: 6, length: 10, velocity: 0.38 }, // early, with the rim
        ],
        [SLOW_CHORDS[0]!, { step: 10, length: 2, velocity: 0.38 }],
      ),
    ),
  },
  soloScale: 'major pentatonic',
  altScales: ['major'],
}

const DRIFT_DRUMS: Drums = {
  kick: [1, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0.8, 0, 0, 0, 0, 0],
  snare: [0, 0, 0, 0, 0.85, 0, 0, 0, 0, 0, 0, 0, 0.85, 0, 0, 0.2],
  rim: [0, 0, 0.2, 0, 0, 0, 0, 0, 0, 0.2, 0, 0, 0, 0, 0, 0],
  hat: everyBeat([0.5, 0.25, 0.4, 0.2]),
}
/** Ghost snares into the kick and the backbeat, and an open hat at the bar's end. */
const DRIFT_FULLER: Drums = {
  ...DRIFT_DRUMS,
  snare: [0, 0, 0, 0, 0.85, 0, 0.15, 0, 0, 0, 0, 0.2, 0.85, 0, 0, 0.2],
  openHat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.35, 0],
}
const DRIFT_FILL: Drums = {
  kick: DRIFT_DRUMS.kick,
  snare: [0, 0, 0, 0, 0.85, 0, 0.15, 0, 0, 0, 0, 0.3, 0.75, 0, 0.35, 0.55],
  rim: [0, 0, 0.2, 0, 0, 0, 0, 0, 0, 0.2, 0, 0, 0, 0.3, 0, 0],
  hat: [0.5, 0.25, 0.4, 0.2, 0.5, 0.25, 0.4, 0.2, 0.5, 0.25, 0.4, 0.2, 0, 0, 0, 0],
}
const DRIFT_BASS: BassNote[] = [
  { step: 0, length: 5, velocity: 0.95, degree: 1 },
  { step: 6, length: 1, velocity: 0.6, degree: 5, octave: -1 },
  { step: 7, length: 2, velocity: 0.7, degree: 7, octave: -1 },
  { step: 10, length: 2, velocity: 0.8, degree: 1 },
  { step: 12, length: 2, velocity: 0.75, degree: 3 },
  // A step down from the 3rd before the next chord.
  { step: 14, length: 2, velocity: 0.65, degree: 2 },
]
/** Up the ♭VII's 5th, 7th and root into the i's. */
const DRIFT_BASS_LAST: BassNote[] = [
  ...DRIFT_BASS.slice(0, 3),
  { step: 10, length: 2, velocity: 0.8, degree: 5, octave: -1 },
  { step: 12, length: 2, velocity: 0.75, degree: 7, octave: -1 },
  { step: 14, length: 2, velocity: 0.75, degree: 1 },
]
const DRIFT_CHORDS: Hit[] = [
  { step: 2, length: 6, velocity: 0.5 },
  { step: 10, length: 4, velocity: 0.42 },
  { step: 15, length: 1, velocity: 0.35 },
]

/** F minor at 80, neo-soul: heavily swung 16ths, a lazy kick, rootless ninth chords left ringing. */
export const NEO_SOUL_DRIFT: Groove = {
  id: 'neo-soul-drift',
  name: 'Neo-soul drift',
  tempo: 80,
  swing: 0.5,
  rhythmStyle: 'Soul',
  kit: 'soul',
  key: { tonic: 5, mode: 'minor' },
  bars: 4,
  progression: [
    { rn: 'i9', beats: 4 },
    { rn: 'iv9', beats: 4 },
    { rn: 'bVImaj7', beats: 4 },
    { rn: 'bVII9', beats: 4 },
  ],
  drums: drumForm(eight(DRIFT_DRUMS, DRIFT_FULLER, DRIFT_FULLER, DRIFT_FILL)),
  bass: {
    steps: 8 * BAR_STEPS,
    register: 36,
    notes: form(eight(DRIFT_BASS, DRIFT_BASS, DRIFT_BASS, DRIFT_BASS_LAST)),
  },
  chords: {
    steps: 8 * BAR_STEPS,
    // 3rd, 7th and 9th on the ninth chords: rootless, the bass has the root.
    voicing: [1, 3, 4],
    register: 53,
    hits: form(
      eight(
        DRIFT_CHORDS,
        DRIFT_CHORDS,
        [
          { step: 2, length: 5, velocity: 0.5 },
          { step: 7, length: 5, velocity: 0.42 }, // early, with the kick
          DRIFT_CHORDS[2]!,
        ],
        [DRIFT_CHORDS[0]!, { step: 10, length: 2, velocity: 0.42 }],
      ),
    ),
  },
  soloScale: 'minor pentatonic',
  altScales: ['dorian', 'minor blues'],
}

// Cool jazz (P10-T4): brushes, swung 8ths, a line from the changes (P10-T2) and the jazz backing
// (P10-T3). Each keeps a plain bass pattern and voicing too: an empty pattern mutes the line, and the
// voicing is what the other chord styles play.

/** The bass pattern under a line: it isn't played, but empty would mute the part (you play bass). */
const UNDER_LINE: Groove['bass']['notes'] = [
  { step: 0, length: 7, velocity: 0.85, degree: 1 },
  { step: 8, length: 7, velocity: 0.75, degree: 5 },
]

/** A ballad in F at 66: a I–vi–ii–V turnaround with a ♯11 on I, half notes, brushes swirled. */
export const BRUSHES_BALLAD: Groove = {
  id: 'brushes-ballad',
  name: 'Brushes ballad',
  tempo: 66,
  swing: 0.6,
  swingUnit: 8,
  kit: 'brushes',
  parts: 'jazz-grand',
  key: { tonic: 5, mode: 'major' },
  bars: 4,
  progression: [
    { rn: 'Imaj7#11', beats: 4 },
    { rn: 'vi7', beats: 4 },
    { rn: 'ii7', beats: 4 },
    { rn: 'V7', beats: 4 },
  ],
  drums: {
    kick: [0.4, 0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0],
    clap: [0.8, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0, 0, 0], // the swirl, 1 into 2, 3 into 4
    snare: [0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0], // the slap on 2 and 4
    openHat: [0.5, 0, 0, 0, 0.4, 0, 0, 0, 0.5, 0, 0, 0, 0.4, 0, 0.3, 0], // the ride, a skip into 1
  },
  bass: { steps: 16, register: 36, notes: UNDER_LINE, line: 'two', seed: 3 },
  chords: {
    steps: 16,
    voicing: [1, 3, 4],
    register: 50,
    style: 'jazz',
    hits: [
      { step: 0, length: 6, velocity: 0.5 },
      { step: 6, length: 2, velocity: 0.45 },
    ],
  },
  soloScale: 'major pentatonic',
  altScales: ['major'],
  chordScales: true,
}

/** Medium swing in B♭ at 132: ii–V–I two bars each, a walking line, the ride's skip. */
export const MEDIUM_SWING: Groove = {
  id: 'medium-swing',
  name: 'Medium swing',
  tempo: 132,
  swing: 0.8,
  swingUnit: 8,
  kit: 'brushes',
  parts: 'jazz-ep',
  key: { tonic: 10, mode: 'major' },
  bars: 6,
  progression: [
    { rn: 'ii7', beats: 8 },
    { rn: 'V7', beats: 8 },
    { rn: 'Imaj7', beats: 8 },
  ],
  drums: {
    kick: [0.3, 0, 0, 0, 0.25, 0, 0, 0, 0.3, 0, 0, 0, 0.25, 0, 0, 0], // feathered quarters
    clap: [0.6, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0], // the swirl from 1 and 3
    snare: [0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0],
    hat: [0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0, 0, 0, 0.4, 0, 0, 0], // a tap on 2 and 4
    openHat: [0.6, 0, 0, 0, 0.5, 0, 0.35, 0, 0.6, 0, 0, 0, 0.5, 0, 0.35, 0], // ding, ding-a, ding
  },
  bass: { steps: 16, register: 36, notes: UNDER_LINE, line: 'walk', seed: 7 },
  chords: {
    steps: 16,
    voicing: [1, 3, 4],
    register: 50,
    style: 'jazz',
    hits: [
      { step: 0, length: 6, velocity: 0.5 },
      { step: 6, length: 2, velocity: 0.45 },
    ],
  },
  soloScale: 'major',
  altScales: ['major pentatonic'],
  chordScales: true,
}

/** C minor at 116: iiø7–V7♭9–i7, walking, the ride a touch harder. */
export const MINOR_WALK: Groove = {
  id: 'minor-walk',
  name: 'Minor walk',
  tempo: 116,
  swing: 0.7,
  swingUnit: 8,
  kit: 'brushes',
  parts: 'jazz-grand',
  key: { tonic: 0, mode: 'minor' },
  bars: 4,
  progression: [
    { rn: 'iiø7', beats: 4 },
    { rn: 'V7b9', beats: 4 },
    { rn: 'i7', beats: 8 },
  ],
  drums: {
    kick: [0.35, 0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0],
    clap: [0, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 0.65, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0, 0],
    hat: [0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0, 0, 0, 0.4, 0, 0, 0],
    openHat: [0.65, 0, 0, 0, 0.55, 0, 0.4, 0, 0.65, 0, 0, 0, 0.55, 0, 0.4, 0],
  },
  bass: { steps: 16, register: 36, notes: UNDER_LINE, line: 'walk', seed: 11 },
  chords: {
    steps: 16,
    voicing: [1, 3, 4],
    register: 50,
    style: 'jazz',
    hits: [
      { step: 0, length: 6, velocity: 0.5 },
      { step: 6, length: 2, velocity: 0.45 },
    ],
  },
  soloScale: 'minor pentatonic',
  altScales: ['dorian', 'minor blues'],
  chordScales: true,
}

/** The first one opens when the app starts. */
export const GROOVES: readonly Groove[] = [
  ELECTRO_FUNK_VAMP,
  SOUL_GROOVE,
  SLOW_JAM,
  NEO_SOUL_DRIFT,
  BRUSHES_BALLAD,
  MEDIUM_SWING,
  MINOR_WALK,
]

/**
 * The groove a progression's run opens over: `current` if it fits, else the first of the
 * progression's mode. A shaped run (shells, rootless) fits only a jazz groove, and opens over a
 * walking swing (P10-T7 audit): the ballad's range tops out at 86 BPM, too low to ramp a ii–V–I.
 */
export function grooveFor(
  p: Pick<Progression, 'mode' | 'voicing'>,
  current?: Groove,
  grooves: readonly Groove[] = GROOVES,
): Groove {
  const ofMode = (g: Groove) => g.key.mode === p.mode
  if (!p.voicing) return current && ofMode(current) ? current : grooves.find(ofMode)!
  if (current && ofMode(current) && current.chords.style === 'jazz') return current
  return [MEDIUM_SWING, MINOR_WALK].find(ofMode)!
}

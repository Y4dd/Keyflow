// The ear games' shared pieces (P4-T4). Pure: no DOM, no Tone, no React. An ear game is a
// function from its item's argument and a key to an `ear` drill (src/practice/drills.ts): what
// the prompt plays on the EP keys (its cue), when the question sounds, a judge for the keys, a
// target time and its hint ladder. Each game is its own file beside this one, registered in
// drills.ts's EAR_GAMES; its units are in src/practice/curriculum.ts.

import { degreeOfNumber } from '../../music/degrees.ts'

/** One note of a prompt, on the EP keys: seconds from the prompt's start, velocity 0..1. */
export interface CueNote {
  note: number
  at: number
  dur: number
  velocity: number
}

/** Scale degrees by semitones above home, as item IDs write them (`ear:degree:b3`). */
export const DEGREES = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'] as const

/** "♭3": a degree, `semitones` above home (0..11), for display. */
export const degreeLabel = (semitones: number) => DEGREES[semitones]!.replace('b', '♭')

/**
 * "Higher" or "Lower": which way the nearest right key is from `played`, the answer being any
 * key of pitch class `target` (any octave counts), so the word is true wherever it was played.
 * A tritone away is as near either way, and says Higher.
 * shortcut: on the keyboard's end keys the nearest one can be off it (Lower from C2 to a B);
 * count the keys there if a learner answers that low.
 */
export const toward = (played: number, target: number) =>
  (((target - played) % 12) + 12) % 12 <= 6 ? 'Higher' : 'Lower'

/**
 * A hint key on `note`, `semitones` above home: its degree, in its tag's colour by the degree's
 * number (P4-T7), as Learn's rows colour them: ♭3 is a 3rd's, 2 a 9th's, 4 and 6 the extensions'.
 */
export const degreeKey = (note: number, semitones: number) => ({
  note,
  label: degreeLabel(semitones),
  degree: degreeOfNumber(Number(DEGREES[semitones]!.slice(-1))),
})

/** Seconds from one cadence chord to the next. */
const BEAT = 0.6

/**
 * I–IV–V–I in the major key on `tonic` (a pitch class), close voiced around C3 to B3 over a bass
 * an octave down, so home is set before a question. Lasts CADENCE_END seconds.
 */
export function cadence(tonic: number): CueNote[] {
  const t = 48 + tonic
  const chords = [
    [t - 12, t, t + 4, t + 7],
    [t - 7, t, t + 5, t + 9],
    [t - 5, t - 1, t + 2, t + 7],
    [t - 12, t, t + 4, t + 7],
  ]
  return chords.flatMap((notes, i) =>
    notes.map((note) => ({ note, at: i * BEAT, dur: i === 3 ? 0.9 : 0.5, velocity: 0.55 })),
  )
}

/** When the cadence's last chord has rung: a question after it is heard against home. */
export const CADENCE_END = 3 * BEAT + 0.9

// A tone's degree as its tag's colour (P4-T7): the root, 3rd, 5th, 7th and 9th each have one,
// and the 11th and 13th share one. Taken from the interval's number, never its semitones: a ♯9
// sits where a minor 3rd does and a 6th where a °7 does. Pure: no DOM, no Tone.

import { Interval } from 'tonal'
import { pc } from './harmony.ts'

export const DEGREES = ['R', '3', '5', '7', '9', 'ext'] as const
export type Degree = (typeof DEGREES)[number]

/**
 * A played chord tone's numeral (P12-T7): the chord member, whatever its quality (a minor 3rd is
 * III, a ♭7 VII), since the note name beside it says which; no ♭, which would read as a chord
 * (♭III). The 11th and 13th share a degree, so they get none.
 */
export const DEGREE_NUMERAL: Record<Degree, string | null> = {
  R: 'I',
  '3': 'III',
  '5': 'V',
  '7': 'VII',
  '9': 'IX',
  ext: null,
}

/** From an interval's number (1, 3, 9, 13…): a 2nd is the 9th's, a 4th and 6th the extensions'. */
export function degreeOfNumber(num: number): Degree {
  const d = ((num - 1) % 7) + 1
  return d === 1 ? 'R' : d === 3 ? '3' : d === 5 ? '5' : d === 7 ? '7' : d === 2 ? '9' : 'ext'
}

/** Each pitch class's degree, from tonal's intervals ("1P", "3m", "9A") over a root. */
export const degreesOf = (root: number, intervals: readonly string[]): Map<number, Degree> =>
  new Map(
    intervals.map((i) => [pc(root + Interval.semitones(i)!), degreeOfNumber(Interval.get(i).num!)]),
  )

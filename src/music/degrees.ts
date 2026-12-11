// A tone's degree as its tag's colour (P4-T7): the root, 3rd, 5th, 7th and 9th each have one,
// and the 11th and 13th share one. Taken from the interval's number, never its semitones: a ♯9
// sits where a minor 3rd does and a 6th where a °7 does. Pure: no DOM, no Tone.

import { Interval } from 'tonal'
import { pc } from './harmony.ts'

export const DEGREES = ['R', '3', '5', '7', '9', 'ext'] as const
export type Degree = (typeof DEGREES)[number]

/**
 * A played chord tone's degree as the words write it (P12-T10): 1, ♭3, 5, ♭7, 9 over the chord's
 * root, the accidental from the interval's quality. The 11th and 13th share a tag, so they get none.
 */
export const degreeNamesOf = (root: number, intervals: readonly string[]): Map<number, string> =>
  new Map(
    intervals.flatMap((i) => {
      const { num, alt } = Interval.get(i)
      if (degreeOfNumber(num!) === 'ext') return []
      const sign = alt! < 0 ? '♭'.repeat(-alt!) : '♯'.repeat(alt!)
      return [[pc(root + Interval.semitones(i)!), sign + (num === 2 ? 9 : num)] as const]
    }),
  )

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

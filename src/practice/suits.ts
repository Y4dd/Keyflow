// What suits a groove in the menus (P14-T6): Comp's Chords and Rhythm and Jam's Exercise list the
// groove's own choices first and the rest after. It only sorts them: nothing is left out for not
// suiting. Pure: no DOM, no Tone, no React.

import { CHART_ID } from '../grooves/chart.ts'
import type { Groove } from '../grooves/groove.ts'
import { grooveFor } from '../grooves/library.ts'
import { RHYTHMS, type Rhythm } from '../grooves/rhythms.ts'
import { chordOf, pc, scalePcs, type Chord } from '../music/harmony.ts'
import { PROGRESSIONS, type Progression } from '../music/progressions.ts'
import { EXERCISES, exerciseFits, type Exercise, type ExerciseId } from './exercises.ts'

export interface Choices<T> {
  /** What suits the groove; empty when nothing stands out, as over a chart of other chords. */
  first: T[]
  rest: T[]
}

const split = <T>(all: readonly T[], suits: (x: T) => boolean): Choices<T> => ({
  first: all.filter(suits),
  rest: all.filter((x) => !suits(x)),
})

/** A chord by its bass, its root and its tones up to the 7th: a groove's i9 is a progression's i7. */
const upTo7th = (c: Chord) => [c.bass ?? c.root, c.root, ...c.tones.slice(0, 4)].join(' ')

/**
 * Progressions made only of chords the groove already plays, the one using most of them first. One
 * in a jazz shape suits only a jazz groove, and never Jam's chart, which it would switch away from.
 */
export function progressionsFor(g: Groove): Choices<Progression> {
  const played = new Set(g.progression.map(({ rn }) => upTo7th(chordOf(rn, 0))))
  const { first, rest } = split(
    PROGRESSIONS,
    (p) =>
      grooveFor(p, g) === g &&
      !(p.voicing && g.id === CHART_ID) &&
      p.numerals.every((rn) => played.has(upTo7th(chordOf(rn, 0)))),
  )
  return { first: first.sort((a, b) => b.numerals.length - a.numerals.length), rest }
}

/** The rhythms in the groove's style. Over swung 8ths, only one with no hit between them. */
export const rhythmsFor = (g: Pick<Groove, 'rhythmStyle' | 'swingUnit'>): Choices<Rhythm> =>
  split(RHYTHMS, (r) =>
    g.swingUnit === 8 ? r.hits.every((h) => h.step % 2 === 0) : r.style === g.rhythmStyle,
  )

/**
 * The exercises about something this groove has: a scale that holds every chord's 3rd (Today's rule
 * for Target the 3rd, thirdsScale), a blues scale, 16th swing for the calls. The others work over
 * any groove. One that can't run over it isn't listed, unless it's the one `chosen`.
 */
export function exercisesFor(g: Groove, chosen: ExerciseId | null = null): Choices<Exercise> {
  const scales = [g.soloScale, ...g.altScales]
  const chords = g.progression.map(({ rn }) => chordOf(rn, 0))
  // a chart's sus or power chord has no 3rd to target: its second tone is a 4th or a 5th
  const thirds = chords.map((c) => pc(c.tones[1]!))
  const allThirds = chords.every((c, i) => [3, 4].includes(pc(thirds[i]! - c.root)))
  const has: Partial<Record<ExerciseId, boolean>> = {
    third: allThirds && scales.some((s) => thirds.every((t) => scalePcs(s, 0).includes(t))),
    blue: scales.includes('minor blues'),
    answer: exerciseFits('answer', g),
  }
  return split(
    EXERCISES.filter((x) => exerciseFits(x.id, g) || x.id === chosen),
    (x) => has[x.id] ?? false,
  )
}

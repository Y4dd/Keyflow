import { describe, expect, it } from 'vitest'
import { analyzeSolo } from '../analysis/solo.ts'
import { TAKE_FORMAT, type Take, type TakeEvent } from '../analysis/take.ts'
import { BEATS_PER_BAR, transpose, type Groove } from '../grooves/groove.ts'
import { GROOVES } from '../grooves/library.ts'
import { scaleBend } from '../music/bend.ts'
import { pc, scalePcs, type ScaleId } from '../music/harmony.ts'
import { HIGH_NOTE, LOW_NOTE } from '../ui/canvas/keys.ts'
import { exampleEvents, exampleNotes, examplesOf, type Example } from './examples.ts'
import { checkExercise, exerciseGroove, EXERCISES, type ExerciseId } from './exercises.ts'
import { liftOver } from './drills.ts'
import { thirdsScale } from './today.ts'

const KEYS = Array.from({ length: 12 }, (_, k) => k)
/** The scale Today opens the exercise in over a groove, or null where it doesn't offer it. */
const scaleOn = (id: ExerciseId, g: Groove) =>
  id === 'third' ? thirdsScale(g, g.key.tonic, g.soloScale) : g.soloScale

/** Every example, over every groove Today offers its exercise on, in every key. */
const CASES = EXERCISES.flatMap(({ id }) =>
  examplesOf(id).flatMap((ex, i) =>
    GROOVES.flatMap((own) => {
      const scale = scaleOn(id, own)
      return scale ? [{ what: `${id} ${i + 1} over ${own.name}`, id, ex, own, scale }] : []
    }),
  ),
)
const inKey = (own: Groove, tonic: number) => transpose(own, tonic - own.key.tonic)

/** Hear one's own events as the take they would make, played as the exercise's run. */
function asRun(id: ExerciseId, ex: Example, g: Groove, scale: ScaleId) {
  const { bars } = exerciseGroove(g)
  const events = exampleEvents(exampleNotes(ex, exerciseGroove(g), g.tempo)) as TakeEvent[]
  const barMs = (BEATS_PER_BAR * 60_000) / g.tempo
  const take: Take = {
    ...{ format: TAKE_FORMAT, createdAt: 1, grooveId: g.id, tonic: g.key.tonic, bpm: g.tempo },
    ...{ scale, countIn: true, lengthMs: (bars + 1) * barMs, events },
    ...{ offsetMs: null, offsetLeadMs: null, leadMs: null },
  }
  const counted = events.flatMap((e) => (e.kind === 'noteOn' && e.at < barMs ? [pc(e.note)] : []))
  const a = analyzeSolo(take, g)
  const chosen = id === 'three' ? { chosen: counted } : {}
  return { a, bars, check: checkExercise(id, a, { groove: g, scale, bars, ...chosen }) }
}

describe('the examples Hear one plays', () => {
  it('has two for the first groove’s, one for the rest, none for Answer the groove', () => {
    expect(EXERCISES.map((e) => [e.id, examplesOf(e.id).length])).toEqual([
      ['three', 2],
      ['rest', 1],
      ['motif', 2],
      ['third', 2],
      ['slide', 2],
      ['bend', 2],
      ['space', 1],
      ['blue', 1],
      ['answer', 0],
    ])
  })

  it.each(CASES)('$what meets its goal in every key', ({ id, ex, own, scale }) => {
    for (const tonic of KEYS)
      expect(asRun(id, ex, inKey(own, tonic), scale).check).toMatchObject({ met: true, misses: 0 })
  })

  it.each(CASES)('$what stays on the keyboard, above the split too', ({ ex, own }) => {
    for (const tonic of KEYS) {
      const keys = exampleNotes(ex, exerciseGroove(inKey(own, tonic)), own.tempo).map((n) => n.note)
      const [low, high] = [Math.min(...keys), Math.max(...keys)]
      expect(low).toBeGreaterThanOrEqual(LOW_NOTE)
      expect(high + liftOver(low, 55)).toBeLessThanOrEqual(HIGH_NOTE)
    }
  })

  it.each(CASES)('$what keeps to the scale shown, but its 3rds and blue note', (c) => {
    const { id, ex, own, scale } = c
    const g = inKey(own, own.key.tonic)
    const { a } = asRun(id, ex, g, scale)
    const scaled = scalePcs(scale, g.key.tonic)
    const out = a.notes.filter((n) => !scaled.includes(pc(n.note.note)))
    // the ♭5, and the 4th beside it in a major pentatonic, are what Blue note asks for
    const blue = [5, 6].map((s) => pc(g.key.tonic + s))
    expect(out.filter((n) => id !== 'blue' || !blue.includes(pc(n.note.note)))).toEqual([])
  })

  it('bends only up a whole tone to a note of the scale, whichever of the groove’s is on', () => {
    const bending = CASES.filter((c) => c.id === 'bend')
    expect(bending.length).toBe(2 * GROOVES.length)
    for (const { ex, own } of bending) {
      const bent = exampleNotes(ex, exerciseGroove(own), own.tempo).filter((n) => n.bend)
      expect(bent.length).toBeGreaterThan(1)
      for (const n of bent)
        for (const s of [own.soloScale, ...own.altScales])
          expect(scaleBend(n.note, n.bend, scalePcs(s, own.key.tonic)), `${own.name}, ${s}`).toBe(2)
    }
  })

  it.each(CASES)('$what rests a beat or more, and ends before the run does', (c) => {
    const { a, bars } = asRun(c.id, c.ex, c.own, c.scale)
    expect(a.phrases.length).toBeGreaterThan(1)
    // the groove stops itself a look-ahead early: the last note is let go of before that
    expect(a.notes.at(-1)!.endTick).toBeLessThanOrEqual((bars * 4 - 0.5) * 192)
    // an ending: the last note is a chord tone, held a beat or more
    const last = a.notes.at(-1)!
    expect(last.chordTone || last.endTick - last.tick >= 192).toBe(true)
  })
})

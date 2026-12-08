import { describe, expect, it } from 'vitest'
import { chordOf, pc } from '../music/harmony.ts'
import { BEATS_PER_BAR, STEPS_PER_BEAT, type Groove, type ProgressionStep } from './groove.ts'
import { LINE_ABOVE, LINE_BELOW, lineNotes, type BassLine } from './walk.ts'

const REGISTER = 36

const grooveOf = (
  progression: ProgressionStep[],
  tonic: number,
  line: BassLine,
  seed = 0,
  mode: 'major' | 'minor' = 'major',
): Pick<Groove, 'key' | 'progression' | 'soloScale' | 'bass'> => ({
  key: { tonic, mode },
  progression,
  soloScale: 'major',
  bass: {
    steps: 16,
    register: REGISTER,
    notes: [{ step: 0, length: 4, velocity: 1, degree: 1 }],
    line,
    seed,
  },
})

const II_V_I = [
  { rn: 'ii7', beats: 4 },
  { rn: 'V7', beats: 4 },
  { rn: 'Imaj7', beats: 8 },
]
// two bars each, as P10-T4's medium swing has it
const II_V_I_LONG = [
  { rn: 'ii7', beats: 8 },
  { rn: 'V7', beats: 8 },
  { rn: 'Imaj7', beats: 16 },
]
// the turnaround, two beats each
const TURNAROUND = [
  { rn: 'Imaj7', beats: 2 },
  { rn: 'vi7', beats: 2 },
  { rn: 'ii7', beats: 2 },
  { rn: 'V7', beats: 2 },
]
const MINOR = [
  { rn: 'iiø7', beats: 4 },
  { rn: 'V7', beats: 4 },
  { rn: 'i7', beats: 8 },
]
const SLASH = [
  { rn: 'I/3', beats: 4 },
  { rn: 'IVmaj7', beats: 4 },
]

const JAZZ = [
  { rn: 'I6/9', beats: 4 },
  { rn: 'IVmaj7#11', beats: 4 },
  { rn: 'ii11', beats: 4 },
  { rn: 'V7alt', beats: 4 },
]
const MINOR_B9 = [
  { rn: 'iiø7', beats: 4 },
  { rn: 'V7b9', beats: 4 },
  { rn: 'i7', beats: 8 },
]

const CASES: [string, ProgressionStep[], 'major' | 'minor'][] = [
  ['ii–V–I', II_V_I, 'major'],
  ['ii–V–I, two bars each', II_V_I_LONG, 'major'],
  ['the turnaround', TURNAROUND, 'major'],
  ['minor ii–V–i', MINOR, 'minor'],
  ['a slash chord', SLASH, 'major'],
  // P10-T1's jazz qualities, as P10-T4's grooves use them
  ['jazz colours', JAZZ, 'major'],
  ['minor with 7♭9', MINOR_B9, 'minor'],
]
const KEYS = [0, 2, 5, 7, 10] // C, D, F, G, B♭
const BARS = 16

/** The line over `bars` bars, with each note's chord and whether a new chord starts there. */
function walk(g: ReturnType<typeof grooveOf>, bars = BARS) {
  return Array.from({ length: bars }, (_, b) => lineNotes(g, b)).flat()
}
const total = (p: ProgressionStep[]) => p.reduce((s, c) => s + c.beats, 0)
/** The chord at a beat and whether it starts there. */
function chordAt(p: ProgressionStep[], tonic: number, beat: number) {
  let t = beat % total(p)
  for (const c of p) {
    if (t < c.beats) return { ...chordOf(c.rn, tonic), starts: t === 0 }
    t -= c.beats
  }
  throw new Error('unreachable')
}

describe('the walking line (P10-T2)', () => {
  for (const [name, p, mode] of CASES)
    for (const tonic of KEYS)
      for (const seed of [0, 1, 7])
        it(`walks ${name} in ${tonic}, seed ${seed}`, () => {
          const notes = walk(grooveOf(p, tonic, 'walk', seed, mode))
          // four quarter notes a bar
          expect(notes.map((n) => n.step)).toEqual(
            Array.from({ length: BARS * BEATS_PER_BAR }, (_, i) => i * STEPS_PER_BEAT),
          )
          expect(new Set(notes.map((n) => n.length))).toEqual(new Set([STEPS_PER_BEAT]))
          notes.forEach((n, i) => {
            const beat = n.step / STEPS_PER_BEAT
            const chord = chordAt(p, tonic, beat)
            // in range
            expect(n.note).toBeGreaterThanOrEqual(REGISTER - LINE_BELOW)
            expect(n.note).toBeLessThanOrEqual(REGISTER + LINE_ABOVE)
            // a new chord opens on its root, or its slash bass, at or above the register
            if (chord.starts) {
              expect(pc(n.note)).toBe(chord.bass ?? chord.root)
              expect(n.note - REGISTER).toBeLessThan(12)
              expect(n.note).toBeGreaterThanOrEqual(REGISTER)
            }
            // beat 1 is a chord tone
            if (beat % BEATS_PER_BAR === 0)
              expect([...chord.tones, chord.bass]).toContain(pc(n.note))
            // the beat before a new chord steps into it by a half or whole step
            const next = notes[i + 1]
            if (next && chordAt(p, tonic, beat + 1).starts && !chord.starts)
              expect([1, 2]).toContain(Math.abs(next.note - n.note))
          })
        })

  it('steps into each bar line by a half or whole step, inside a chord too', () => {
    const notes = walk(grooveOf(II_V_I_LONG, 0, 'walk', 3))
    for (let b = 1; b < BARS; b++) {
      const into = notes[b * BEATS_PER_BAR]!.note - notes[b * BEATS_PER_BAR - 1]!.note
      expect([1, 2]).toContain(Math.abs(into))
    }
  })

  it('gives the same line for the same chart and seed, and another for another seed', () => {
    const line = (seed: number) => walk(grooveOf(II_V_I_LONG, 5, 'walk', seed)).map((n) => n.note)
    expect(line(4)).toEqual(line(4))
    expect(line(4)).not.toEqual(line(5))
    // a bar alone is the same as in the run, so the player can build bars one at a time
    expect(lineNotes(grooveOf(II_V_I_LONG, 5, 'walk', 4), 9)).toEqual(
      walk(grooveOf(II_V_I_LONG, 5, 'walk', 4)).slice(36, 40),
    )
  })

  it('walks a chord too thin for its scale, a power chord, in every key (review)', () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (const seed of [0, 1, 2, 3]) {
        const notes = walk(grooveOf([{ rn: 'I5', beats: 4 }], tonic, 'walk', seed), 4)
        expect(notes).toHaveLength(16)
      }
  })

  it('plays nothing without a line', () => {
    const g = grooveOf(II_V_I, 0, 'walk')
    expect(lineNotes({ ...g, bass: { ...g.bass, line: undefined } }, 0)).toEqual([])
  })
})

describe('the two-feel line (P10-T2)', () => {
  for (const [name, p, mode] of CASES)
    for (const tonic of KEYS)
      it(`plays ${name} in ${tonic} in half notes`, () => {
        const notes = walk(grooveOf(p, tonic, 'two', 2, mode))
        notes.forEach((n, i) => {
          const beat = n.step / STEPS_PER_BEAT
          const chord = chordAt(p, tonic, beat)
          expect(n.note).toBeGreaterThanOrEqual(REGISTER - LINE_BELOW)
          expect(n.note).toBeLessThanOrEqual(REGISTER + LINE_ABOVE)
          // on the bar's halves, each holding to the next note
          expect(n.step % (2 * STEPS_PER_BEAT)).toBe(0)
          if (notes[i + 1]) expect(n.step + n.length).toBe(notes[i + 1]!.step)
          if (chord.starts) expect(pc(n.note)).toBe(chord.bass ?? chord.root)
          else {
            // beat 3: the 5th, or a step into the next chord
            const next = notes[i + 1]
            // the 5th by interval: a ♭5 or ♯5 where the chord has no perfect one (7alt)
            const fifth =
              pc(n.note - chord.root) === 7 ||
              (!chord.tones.includes(pc(chord.root + 7)) && chord.tones.includes(pc(n.note)))
            const into =
              next !== undefined &&
              chordAt(p, tonic, next.step / STEPS_PER_BEAT).starts &&
              [1, 2].includes(Math.abs(next.note - n.note))
            if (beat % BEATS_PER_BAR === 0) expect(chord.tones).toContain(pc(n.note))
            else expect(fifth || into).toBe(true)
          }
        })
      })

  it('never strikes the next root on beat 3: V7 to ii7 takes an approach (review)', () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (const seed of [0, 1, 2, 3]) {
        const p = [
          { rn: 'ii7', beats: 4 },
          { rn: 'V7', beats: 4 },
        ]
        const notes = walk(grooveOf(p, tonic, 'two', seed), 8)
        notes.forEach((n, i) => {
          const next = notes[i + 1]
          if (next && next.step % (BEATS_PER_BAR * STEPS_PER_BEAT) === 0)
            expect(next.note).not.toBe(n.note)
        })
      }
  })

  it('plays root then 5th over a whole bar of one chord', () => {
    const notes = lineNotes(grooveOf(II_V_I, 0, 'two', 0), 0)
    expect(notes.map((n) => [n.step, n.length])).toEqual([
      [0, 8],
      [8, 8],
    ])
    expect(pc(notes[0]!.note)).toBe(2) // D, the ii's root
  })
})

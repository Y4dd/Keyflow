import type { Grade } from 'ts-fsrs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { InputEvent } from '../../input/types.ts'
import { createAttempt, drillOf } from '../drills.ts'
import { hintsFor, rate, RATING, targetOf } from '../grading.ts'
import { LENGTH, phraseLength } from './phrase.ts'
import { cadence } from './shell.ts'

const ear = (item: string, tonic: number, length?: number) => {
  const d = drillOf(item, { tonic, length })
  if (d.kind !== 'ear') throw new Error('not an ear drill')
  return d
}
/** The phrase: the cue's notes after the cadence. */
const phraseOf = (d: ReturnType<typeof ear>) => d.cue.slice(cadence(0).length).map((n) => n.note)
const on = (note: number, time: number): InputEvent => ({
  kind: 'noteOn',
  note,
  velocity: 0.8,
  time,
  source: 'sim',
})
/** Plays notes 300 ms apart from the question into a fresh attempt. */
const play = (d: ReturnType<typeof ear>, notes: number[], from = d.askAt * 1000 + 300) => {
  const a = createAttempt(d, d.askAt * 1000)
  notes.forEach((note, i) => a.apply(on(note, from + i * 300), [note]))
  return a.state()
}

/** mulberry32: a seeded random number, so a run is the same every time. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

describe('ear:phrase', () => {
  afterEach(() => vi.restoreAllMocks())

  it('starts and ends on 1, 3 or 5 in every draw, even the rare ones', () => {
    // The blue pool's 2-note phrases once ended on ♭7 about once in 800 draws (a retry loop gave
    // up). Always taking the first or the last option is the walk's worst case, which broke that
    // loop every time; a seeded sample covers the rest.
    const draws: [() => number, number][] = [
      [() => 0, 1],
      [() => 0.999999, 1],
      [seeded(1), 100],
    ]
    for (const [random, times] of draws) {
      vi.spyOn(Math, 'random').mockImplementation(random)
      for (const pool of ['home', 'major', 'blue'])
        for (let n = LENGTH.min; n <= LENGTH.max; n++)
          for (let i = 0; i < times; i++) {
            const notes = phraseOf(ear(`ear:phrase:${pool}`, 0, n))
            for (const m of [notes[0]!, notes.at(-1)!]) expect([0, 4, 7]).toContain((m + 24) % 12)
          }
    }
  })

  it('plays the cadence, then n notes of the pool in the key, starting and ending on 1 3 5', () => {
    const pools = { home: [0, 4, 7], major: [0, 2, 4, 5, 7, 9, 11], blue: [0, 2, 3, 4, 7, 9, 10] }
    for (const [pool, steps] of Object.entries(pools))
      for (let tonic = 0; tonic < 12; tonic++)
        for (let n = LENGTH.min; n <= LENGTH.max; n++) {
          const d = ear(`ear:phrase:${pool}`, tonic, n)
          const notes = phraseOf(d)
          expect(d.cue.slice(0, -n)).toEqual(cadence(tonic))
          expect(notes).toHaveLength(n)
          const home = 60 + tonic
          for (const m of notes) {
            expect(steps).toContain((m - home + 24) % 12)
            expect(m).toBeGreaterThanOrEqual(home - 5)
            expect(m).toBeLessThanOrEqual(home + 12)
          }
          for (const m of [notes[0]!, notes.at(-1)!])
            expect([0, 4, 7]).toContain((m - home + 24) % 12)
          expect(notes.every((m, i) => i === 0 || m !== notes[i - 1])).toBe(true)
          // the question is the last note: the call is over
          expect(d.askAt).toBe(d.cue.at(-1)!.at)
        }
  })

  it('names the key and the length, never the notes', () => {
    const d = ear('ear:phrase:major', 3, 4)
    expect(d.detail).toBe('In E♭ major: the chords set home, then 4 notes play. Any octave.')
    expect(d.solution).toMatch(/^(\S+ ){3}\S+: (\S+ ){3}\S+$/)
  })

  it('takes the whole phrase in any octave, timed from its last note', () => {
    const d = ear('ear:phrase:major', 0, 3)
    const notes = phraseOf(d)
    const s = play(
      d,
      notes.map((m) => m + 12),
    )
    expect(s).toMatchObject({ done: true, wrongNotes: 0 })
    expect(s.ms).toBe(300 + 2 * 300)
  })

  it('wants each note where the phrase put it, and starts again after a slip', () => {
    const d = ear('ear:phrase:home', 0, 3)
    const notes = phraseOf(d)
    // the second note an octave off is wrong, and said so: the phrase moves together
    const off = play(d, [notes[0]!, notes[1]! + 12])
    expect(off).toMatchObject({ done: false, wrongNotes: 1 })
    expect(off).toMatchObject({ say: 'Note 2: an octave lower. From the top.', played: null })
    expect(play(d, [notes[0]!, notes[1]! - 12]).say).toBe('Note 2: an octave higher. From the top.')
    // another note gets a direction from it and is named under it, never the one wanted
    const slip = play(d, [notes[0]!, 61])
    expect(slip.say).toBe(`Note 2 is ${61 < notes[1]! ? 'higher' : 'lower'}. From the top.`)
    expect(slip.played).toMatch(/^You played ♭2, \S+\.$/)
    // a wrong first note: the nearest right key, any octave
    const first = play(d, [notes[0]! + 13])
    expect(first.say).toBe('Note 1 is lower. From the top.')
    // then the whole phrase from the top answers it
    expect(play(d, [notes[0]!, 61, ...notes])).toMatchObject({ done: true, wrongNotes: 1 })
    // a slip onto the first note counts as starting again from it
    const a = createAttempt(d, 0)
    a.apply(on(notes[0]!, 100), [])
    a.apply(on(notes[0]! + 12, 200), []) // a phrase moves a 6th at most, so this is a slip
    a.apply(on(notes[1]! + 12, 300), [])
    a.apply(on(notes[2]! + 12, 400), [])
    expect(a.state()).toMatchObject({ done: true, wrongNotes: 1 })
  })

  it('ignores keys played along with the call', () => {
    const d = ear('ear:phrase:home', 5, 2)
    const notes = phraseOf(d)
    const s = play(d, [notes[0]!, 50, ...notes], d.askAt * 1000 - 500)
    // the first two land before the question; only the phrase after counts
    expect(s).toMatchObject({ done: true, wrongNotes: 0 })
  })

  it('gives more time to a longer phrase', () => {
    const t = (n: number) => targetOf(ear('ear:phrase:major', 0, n)).ms
    expect(t(2)).toBe(4000)
    expect(t(5)).toBeGreaterThan(t(4))
    const d = ear('ear:phrase:major', 0, 2)
    const r = (ms: number) => rate({ done: true, ms, hintLevel: 0, wrongNotes: 0 }, targetOf(d))
    expect([r(1500), r(3000), r(5000)]).toEqual([RATING.easy, RATING.good, RATING.hard])
  })

  it('hints the first note from home, then the notes, then the order', () => {
    const d = ear('ear:phrase:major', 7, 4) // G major
    const notes = phraseOf(d)
    const [first, which, order] = hintsFor(d)
    expect(first!.keys.map((k) => k.note)).toContain(67)
    expect(first!.keys.map((k) => k.note)).toContain(notes[0])
    expect(new Set(which!.keys.map((k) => k.note))).toEqual(new Set(notes))
    expect(first!.keys.find((k) => k.note === 67)).toEqual({ note: 67, label: '1', degree: 'R' })
    expect(order!.say).toContain(d.solution)
    expect(order!.level).toBe(3)
  })

  it('colours the blue notes by their degree, as Learn does: ♭3 a 3rd, ♭7 a 7th', () => {
    const tag = { '1': 'R', '2': '9', '♭3': '3', '3': '3', '5': '5', '6': 'ext', '♭7': '7' }
    for (let i = 0; i < 20; i++)
      for (const k of hintsFor(ear('ear:phrase:blue', 7, 5)).flatMap((h) => h.keys))
        expect(k.degree).toBe(tag[k.label as keyof typeof tag])
  })

  it('refuses an unknown pool', () => {
    expect(() => drillOf('ear:phrase:dorian')).toThrow()
    expect(() => drillOf('ear:phrase:toString')).toThrow()
  })
})

describe('phraseLength', () => {
  const t = (rating: number, hintLevel = 0) => ({ rating: rating as Grade, hintLevel })
  const ok = t(RATING.good)
  const again = t(RATING.again)
  it('starts at 2, grows after three right in a row or one Easy, shrinks after an Again', () => {
    expect(phraseLength([])).toBe(2)
    expect(phraseLength([ok, ok])).toBe(2)
    expect(phraseLength([ok, ok, ok])).toBe(3)
    expect(phraseLength([t(RATING.easy)])).toBe(3)
    expect(phraseLength([ok, ok, ok, ok, ok, again])).toBe(2)
    expect(phraseLength(Array(40).fill(ok))).toBe(5)
    expect(phraseLength(Array(10).fill(again))).toBe(2)
    expect(phraseLength([ok, ok, again, ok, ok, ok])).toBe(3) // the streak starts again
  })

  it('doesn’t count an answer helped to its notes as right', () => {
    const helped = t(RATING.hard, 2) // at 2 notes, hint 2 lights the whole phrase
    expect(phraseLength(Array(10).fill(helped))).toBe(2)
    expect(phraseLength([ok, ok, helped, ok])).toBe(2)
    expect(phraseLength([ok, ok, t(RATING.hard, 1)])).toBe(3) // the first note shown: still heard
  })

  it('settles a simulated learner at about 80% right, attempts back to back', () => {
    // mulberry32: a seeded random number, so the run is the same every time
    let seed = 7
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296
    }
    // right most of the time at 2 or 3 notes, less at 4, rarely at 5
    const skill: Record<number, number> = { 2: 0.97, 3: 0.9, 4: 0.75, 5: 0.5 }
    const tries: { rating: Grade; hintLevel: number }[] = []
    for (let i = 0; i < 4000; i++) tries.push(random() < skill[phraseLength(tries)]! ? ok : again)
    const right = tries.slice(200).filter((x) => x.rating > 1).length / (tries.length - 200)
    expect(right).toBeGreaterThan(0.75)
    expect(right).toBeLessThan(0.85)
  })
})

import { describe, expect, it } from 'vitest'
import type { InputEvent } from '../../input/types.ts'
import { createAttempt, drillOf, type Drill } from '../drills.ts'
import { hintsFor, rate, RATING, targetOf } from '../grading.ts'
import { cadence, DEGREES } from './shell.ts'

const ear = (item: string, tonic: number) => {
  const d = drillOf(item, { tonic })
  if (d.kind !== 'ear') throw new Error('not an ear drill')
  return d
}
const on = (note: number, time: number): InputEvent => ({
  kind: 'noteOn',
  note,
  velocity: 0.8,
  time,
  source: 'sim',
})
/** Plays notes at the given times (ms) into an attempt shown at 0. */
const play = (d: Drill, notes: [number, number][]) => {
  const a = createAttempt(d, d.kind === 'ear' ? d.askAt * 1000 : 0)
  for (const [note, time] of notes) a.apply(on(note, time), [note])
  return a.state()
}

describe('ear:degree', () => {
  it('builds every degree in every key: the cadence, then the note above home', () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (const [step, deg] of DEGREES.entries()) {
        const d = ear(`ear:degree:${deg}`, tonic)
        const question = d.cue.at(-1)!
        expect(d.cue.slice(0, -1)).toEqual(cadence(tonic))
        expect(question).toMatchObject({ note: 60 + tonic + step, at: d.askAt })
        expect(Math.max(...d.cue.slice(0, -1).map((n) => n.at + n.dur))).toBeLessThan(d.askAt)
      }
  })

  it('names the key, never the answer', () => {
    const d = ear('ear:degree:5', 3)
    expect(d.detail).toContain('E♭ major')
    expect(`${d.prompt} ${d.detail}`).not.toMatch(/B♭|\b5\b/)
    expect(d.solution).toBe('5, B♭')
  })

  it('takes the note in any octave, timed from the question', () => {
    const d = ear('ear:degree:b3', 2) // F in D major
    const ask = d.askAt * 1000
    const s = play(d, [
      [62, 500], // played along with the cadence: not an answer
      [64, ask + 300], // E, the 2
      [77, ask + 1200], // F an octave up
    ])
    expect(s).toMatchObject({ done: true, wrongNotes: 1 })
    expect(s.ms).toBeCloseTo(1200)
    const wrong = play(d, [[66, ask + 100]])
    // a direction to the nearest F, never the note: then what was played
    expect(wrong).toMatchObject({
      done: false,
      say: 'Lower than that.',
      played: 'You played 3, F♯.',
    })
    // just under home, 1 is one key up, though 7 is a higher degree than 1
    const home = ear('ear:degree:1', 2)
    expect(play(home, [[61, home.askAt * 1000 + 100]])).toMatchObject({
      say: 'Higher than that.',
      played: 'You played 7, C♯.',
    })
  })

  it('ignores keys under a replayed prompt, and counts only keys it took as tried', () => {
    const d = ear('ear:degree:5', 0)
    const ask = d.askAt * 1000
    const a = createAttempt(d, ask)
    a.apply(on(60, 100), [60]) // along with the cadence
    expect(a.state()).toMatchObject({ tried: false, wrongNotes: 0 })
    a.apply(on(62, ask + 100), [62])
    expect(a.state()).toMatchObject({ tried: true, wrongNotes: 1 })
    a.hush(ask + 5000) // Hear it again at ask + 2000: its question at ask + 5000
    a.apply(on(64, ask + 2500), [64])
    expect(a.state().wrongNotes).toBe(1)
    a.apply(on(67, ask + 5600), [67])
    expect(a.state()).toMatchObject({ done: true, wrongNotes: 1 })
    expect(a.state().ms).toBeCloseTo(5600) // the replay's time counts
  })

  it('rates against its own target', () => {
    const d = ear('ear:degree:1', 0)
    expect(targetOf(d)).toEqual({ ms: 4000, easyMs: 2000 })
    const r = (ms: number) => rate({ done: true, ms, hintLevel: 0, wrongNotes: 0 }, targetOf(d))
    expect([r(1500), r(3000), r(5000)]).toEqual([RATING.easy, RATING.good, RATING.hard])
  })

  it('hints home, then the scale, then the answer', () => {
    const [home, scale, answer] = hintsFor(ear('ear:degree:b7', 7)) // F in G major
    expect(home!.keys).toEqual([{ note: 67, label: '1', degree: 'R' }])
    expect(scale!.say).toContain('between two of these')
    expect(scale!.keys.map((k) => k.label)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
    // in the tags' colours, as Learn's rows: a 2nd is the 9th's, a 4th and 6th the extensions'
    expect(scale!.keys.map((k) => k.degree)).toEqual(['R', '9', '3', 'ext', '5', 'ext', '7'])
    expect(hintsFor(ear('ear:degree:6', 7))[1]!.say).toContain('one of these')
    expect(answer!.keys).toEqual([{ note: 77, label: '♭7', degree: '7' }])
    // for 1, home is the answer: no anchor step
    expect(hintsFor(ear('ear:degree:1', 7)).map((h) => h.level)).toEqual([2, 3])
  })

  it('refuses an unknown degree or game, and picks a key when none is given', () => {
    expect(() => drillOf('ear:degree:9')).toThrow()
    expect(() => drillOf('ear:nope:1')).toThrow()
    expect(() => drillOf('ear:toString:1')).toThrow()
    const home = ear('ear:degree:1', 0).cue.at(-1)!.note
    expect(home).toBe(60)
    const random = drillOf('ear:degree:1')
    expect(random.kind === 'ear' && random.cue.at(-1)!.note).toBeGreaterThanOrEqual(60)
  })
})

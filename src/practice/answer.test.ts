import { describe, expect, it } from 'vitest'
import { pc } from '../music/harmony.ts'
import { MINOR_PENTATONIC, phraseOf } from './ear/phrase.ts'
import {
  answerCalls,
  answerGrade,
  answerLine,
  answerOf,
  answerRun,
  callShape,
  inGap,
} from './answer.ts'

describe('the minor pentatonic pool', () => {
  it('walks only 1 ♭3 4 5 ♭7, starting and ending on 1, ♭3 or 5, at every length', () => {
    for (let n = 2; n <= 5; n++)
      for (let i = 0; i < 200; i++) {
        const notes = phraseOf(MINOR_PENTATONIC, 62, n) // D
        expect(notes).toHaveLength(n)
        for (const m of notes) expect(MINOR_PENTATONIC).toContain(pc(m - 62))
        for (const m of [notes[0]!, notes.at(-1)!]) expect([0, 3, 7]).toContain(pc(m - 62))
      }
  })
})

describe('the calls', () => {
  it('fit a call into its bars on the beat, longer when the notes need it', () => {
    expect(callShape(2, 1)).toEqual({ bars: 1, step: 2 })
    expect(callShape(4, 1)).toEqual({ bars: 1, step: 1 })
    expect(callShape(5, 1)).toEqual({ bars: 2, step: 1 })
    expect(callShape(3, 2)).toEqual({ bars: 2, step: 2 })
  })

  it('alternate call and gap of the same length over the run, each call on its own notes', () => {
    const calls = answerCalls({ runBars: 8, callBars: 1, n: 3, tonic: 2, mode: 'minor' })
    expect(calls).toHaveLength(4)
    expect(calls.map((c) => c.at[0])).toEqual([0, 8, 16, 24]) // beats from the run's first bar
    expect(calls[1]!.at).toEqual([8, 9, 10])
    expect(calls.map((c) => c.gap)).toEqual([
      [4, 8],
      [12, 16],
      [20, 24],
      [28, 32],
    ])
    const two = answerCalls({ runBars: 8, callBars: 2, n: 3, tonic: 2, mode: 'minor' })
    expect(two.map((c) => c.gap)).toEqual([
      [8, 16],
      [24, 32],
    ])
  })
})

describe('whose turn it is (P14-T7)', () => {
  it('changes on the bar: yours from a gap’s first beat to its end, else the groove’s', () => {
    const calls = answerCalls({ runBars: 8, callBars: 1, n: 3, tonic: 2, mode: 'minor' })
    const yours = (beat: number) => inGap(calls, beat)
    expect([-4, 0, 3.99, 4, 7.99, 8, 12].map(yours)).toEqual([
      false,
      false,
      false,
      true,
      true,
      false,
      true,
    ])
  })
})

describe('an answer', () => {
  const notes = [62, 65, 69] // D F A in D minor: 1 ♭3 5
  const names = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']

  it('is right in any octave, Good clean, Hard after a slip, Again unfinished', () => {
    const clean = answerOf(notes, [74, 77, 81], 2, names)
    expect(clean).toMatchObject({ right: true, slips: 0 })
    expect(answerGrade(clean)).toBe(3)
    const slipped = answerOf(notes, [62, 67, 62, 65, 69], 2, names)
    expect(slipped).toMatchObject({ right: true, slips: 1, wrong: '4' })
    expect(answerGrade(slipped)).toBe(2)
    expect(answerGrade(answerOf(notes, [62, 65], 2, names))).toBe(1)
    expect(answerGrade(answerOf(notes, [], 2, names))).toBe(1)
  })

  it('names the call’s degrees after it, and the first wrong note', () => {
    expect(answerLine(answerOf(notes, [62, 65, 69], 2, names))).toBe('Right: 1, ♭3, then 5.')
    expect(answerLine(answerOf(notes, [62, 67, 69], 2, names))).toBe(
      'It was 1, ♭3, then 5. You played 4.',
    )
    expect(answerLine(answerOf([69, 65], [], 2, names))).toBe('It was 5, then ♭3.')
    expect(answerLine(answerOf([62], [], 2, names))).toBe('It was 1.')
    // true of the attempt: right after a slip says so; the right note an octave out isn't wrong
    expect(answerLine(answerOf(notes, [67, 62, 65, 69], 2, names))).toBe(
      'Right after a slip: 1, ♭3, then 5.',
    )
    expect(answerLine(answerOf(notes, [62, 77], 2, names))).toBe('It was 1, ♭3, then 5.')
  })
})

describe('the run', () => {
  const a = (right: boolean, slips = 0) => ({ right, slips, wrong: null, degrees: [] })

  it('is Good all clean, Hard with a slip or a miss, Again under half right', () => {
    expect(answerRun([a(true), a(true)], 0).rating).toBe(3)
    expect(answerRun([a(true), a(true, 1)], 0).rating).toBe(2)
    expect(answerRun([a(true), a(false), a(true), a(true)], 0).rating).toBe(2)
    expect(answerRun([a(true), a(false), a(false), a(false)], 0)).toMatchObject({
      rating: 1,
      met: false,
      text: '1 of 4 calls played back.',
    })
  })

  it('is held at Hard by help on the keys, and says so only then', () => {
    const r = answerRun([a(true), a(true)], 3)
    expect(r.rating).toBe(2)
    expect(r.attempt.hintLevel).toBe(3)
    expect(r.text).toBe(
      '2 of 2 calls played back. Help on the keys was on, so it comes back sooner.',
    )
    expect(answerRun([a(true), a(false)], 3).text).toBe('1 of 2 calls played back.')
  })
})

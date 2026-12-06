import { describe, expect, it } from 'vitest'
import { GROOVES } from '../../grooves/library.ts'
import type { InputEvent } from '../../input/types.ts'
import { createAttempt, drillOf } from '../drills.ts'
import { hintsFor, rate, RATING, targetOf } from '../grading.ts'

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
/** Plays notes 200 ms apart from the drill's start. */
const play = (d: ReturnType<typeof ear>, notes: number[]) => {
  const a = createAttempt(d, 0)
  notes.forEach((note, i) => a.apply(on(note, 200 * (i + 1)), [note]))
  return a.state()
}

describe('ear:key', () => {
  it('loops a groove of its mode in the key, with no prompt notes and no wait', () => {
    for (const mode of ['minor', 'major'])
      for (let tonic = 0; tonic < 12; tonic++) {
        const d = ear(`ear:key:${mode}`, tonic)
        expect(d.loop!.tonic).toBe(tonic)
        expect(GROOVES.find((g) => g.id === d.loop!.groove)!.key.mode).toBe(mode)
        expect(d).toMatchObject({ cue: [], askAt: 0 })
      }
  })

  it('never names home before it’s found', () => {
    const d = ear('ear:key:minor', 2)
    expect(`${d.prompt} ${d.detail}`).not.toMatch(/\bD\b/)
    expect(d.solution).toBe('D is home, D minor')
  })

  it('takes home played twice in a row, in any octave; the hunt before is free', () => {
    const d = ear('ear:key:minor', 2) // D
    const s = play(d, [60, 64, 65, 67, 62, 74])
    expect(s).toMatchObject({ done: true, wrongNotes: 0 })
    expect(s.ms).toBe(1200)
    expect(play(d, [62])).toMatchObject({ done: false, tried: true }) // once is still the hunt
  })

  it('counts each wrong note played twice as a try, and says so', () => {
    const d = ear('ear:key:major', 7) // G
    const a = createAttempt(d, 0)
    for (const [note, t] of [
      [72, 100],
      [72, 200], // C twice: a try
      [74, 300],
      [74, 400], // D twice: another
    ])
      a.apply(on(note!, t!), [])
    expect(a.state()).toMatchObject({
      done: false,
      wrongNotes: 2,
      say: 'Keep hunting.',
      played: 'D twice isn’t home: 2 tries so far.',
    })
    a.apply(on(74, 500), []) // a third D starts a new pair, not a third try
    expect(a.state().wrongNotes).toBe(2)
    a.apply(on(67, 600), [])
    a.apply(on(55, 700), [])
    expect(a.state()).toMatchObject({ done: true, wrongNotes: 2 })
  })

  it('keeps counting tries across Hear it again', () => {
    const d = ear('ear:key:minor', 0)
    const a = createAttempt(d, 0)
    a.apply(on(62, 100), [])
    a.apply(on(62, 200), [])
    a.hush(300) // Hear it again: a fresh judge
    a.apply(on(64, 400), [])
    a.apply(on(64, 500), [])
    expect(a.state()).toMatchObject({
      wrongNotes: 2,
      say: 'Keep hunting.',
      played: 'E twice isn’t home: 2 tries so far.',
    })
  })

  it('rates against its own target', () => {
    const d = ear('ear:key:minor', 0)
    expect(targetOf(d)).toEqual({ ms: 15000, easyMs: 7500 })
    const r = (ms: number, wrongNotes = 0) =>
      rate({ done: true, ms, hintLevel: 0, wrongNotes }, targetOf(d))
    expect([r(5000), r(5000, 1), r(12000), r(20000)]).toEqual([
      RATING.easy,
      RATING.good,
      RATING.good,
      RATING.hard,
    ])
  })

  it('hints the bass, then home among its 4th and 5th unnamed, then home', () => {
    const [bass, three, answer] = hintsFor(ear('ear:key:major', 7))
    expect(bass!.keys).toEqual([])
    expect(three!.keys).toEqual([67, 72, 74].map((note) => ({ note, label: '?' })))
    expect(three!.keys.every((k) => !('degree' in k))).toBe(true) // a colour would answer
    expect(answer!.keys).toEqual([{ note: 67, label: '1', degree: 'R' }])
  })

  it('refuses an unknown mode', () => {
    expect(() => drillOf('ear:key:dorian')).toThrow()
  })
})

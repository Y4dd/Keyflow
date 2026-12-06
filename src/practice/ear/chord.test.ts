import { describe, expect, it } from 'vitest'
import type { InputEvent } from '../../input/types.ts'
import { createAttempt, drillOf } from '../drills.ts'
import { hintsFor, targetOf } from '../grading.ts'
import { missOf, qualityOf } from './chord.ts'

const ear = (item: string, tonic: number) => {
  const d = drillOf(item, { tonic })
  if (d.kind !== 'ear') throw new Error('not an ear drill')
  return d
}
const ev = (kind: 'noteOn' | 'noteOff', note: number, time: number): InputEvent =>
  kind === 'noteOn'
    ? { kind, note, velocity: 0.8, time, source: 'sim' }
    : { kind, note, time, source: 'sim' }
/** Presses the notes one by one at `time` (ms), with the keys held as they go down. */
const press = (a: ReturnType<typeof createAttempt>, notes: number[], time: number) => {
  notes.forEach((n, i) => a.apply(ev('noteOn', n, time), notes.slice(0, i + 1)))
  return a.state()
}

describe('qualityOf', () => {
  it('reads each quality on any root, in any octave or inversion', () => {
    const shapes: Record<string, number[]> = {
      maj: [0, 4, 7],
      min: [0, 3, 7],
      '7': [0, 4, 7, 10],
      m7: [0, 3, 7, 10],
      maj7: [0, 4, 7, 11],
    }
    for (const [id, steps] of Object.entries(shapes))
      for (let root = 36; root < 48; root++) {
        const notes = steps.map((s) => root + s)
        expect(qualityOf(notes)).toBe(id)
        expect(
          qualityOf([notes[1]!, notes[2]!, notes[0]! + 12, notes[0]! + 24, ...notes.slice(3)]),
        ).toBe(id)
      }
  })

  it('reads a 7th chord as a 7th, never a triad, and other sets as none', () => {
    expect(qualityOf([60, 64, 67, 70])).toBe('7') // holds C E G too
    expect(qualityOf([60, 63, 66])).toBeNull() // diminished
    expect(qualityOf([60, 64])).toBeNull()
    expect(qualityOf([60, 64, 67, 69])).toBe('m7') // C6 is Am7 by its notes
  })
})

describe('ear:chord', () => {
  it('plays the chord block, then broken, and asks once it has rung', () => {
    const d = ear('ear:chord:m7', 2) // D F A C
    const notes = [50, 53, 57, 60]
    expect(d.cue.slice(0, 4).map((n) => [n.note, n.at])).toEqual(notes.map((n) => [n, 0]))
    expect(d.cue.slice(4).map((n) => n.note)).toEqual(notes)
    const broken = d.cue.slice(4).map((n) => n.at)
    expect(broken.every((at, i) => i === 0 || at > broken[i - 1]!)).toBe(true)
    expect(broken.at(-1)!).toBeLessThan(d.askAt)
    expect(d.cue[0]!.dur).toBeLessThan(broken[0]!) // the block chord stops before the broken one
    expect(d.solution).toBe('a minor 7th, on D')
    expect(`${d.prompt} ${d.detail}`).not.toMatch(/minor|7th|\bD\b/)
  })

  it('takes the quality on any root and voicing, and names a wrong one', () => {
    const d = ear('ear:chord:m7', 2)
    const ask = d.askAt * 1000
    const a = createAttempt(d, ask)
    expect(press(a, [50, 53, 57], 300).tried).toBe(false) // along with the prompt
    expect(press(a, [50, 54, 57], ask + 100).say).toBeNull() // a triad: not yet a 7th chord
    const wrong = press(a, [50, 54, 57, 60], ask + 200) // D7
    expect(wrong).toMatchObject({
      done: false,
      say: 'Darker than that: listen to the second note.',
      played: 'You played a dominant 7th.',
    })
    const right = press(createAttempt(d, ask), [67, 57, 60, 64], ask + 900) // G A C E: Am7
    expect(right).toMatchObject({ done: true, wrongNotes: 0 })
    expect(right.ms).toBeCloseTo(900)
    const rolled = press(createAttempt(d, ask), [50, 53, 57, 60], ask + 400) // D F A, then C
    expect(rolled).toMatchObject({ done: true, wrongNotes: 0 })
  })

  it('lets a released note make it right, and stays quiet until a whole chord is down', () => {
    const d = ear('ear:chord:maj', 0)
    const ask = d.askAt * 1000
    const a = createAttempt(d, ask)
    expect(press(a, [60, 64], ask + 100)).toMatchObject({
      tried: true,
      wrongNotes: 0,
      say: null,
    })
    press(a, [70, 60, 64, 67], ask + 200) // C7 (a C triad on the way would answer)
    expect(a.state()).toMatchObject({
      done: false,
      say: 'Three notes, not four: leave out the 7th.',
      played: 'You played a dominant 7th.',
    })
    a.apply(ev('noteOff', 70, ask + 600), [60, 64, 67])
    expect(a.state()).toMatchObject({ done: true })
    const odd = ear('ear:chord:min', 0)
    const b = createAttempt(odd, odd.askAt * 1000)
    expect(press(b, [60, 63, 66], odd.askAt * 1000 + 50)).toMatchObject({
      say: 'Not that one. Listen again.',
      played: null,
    })
  })

  it.each([
    ['maj', 'min', 'Brighter than that: listen to the middle note.'],
    ['min', 'maj', 'Darker than that: listen to the middle note.'],
    ['m7', 'maj7', 'Darker than that: listen to the second note.'],
    ['maj7', '7', 'Softer than that: listen to the top note.'],
    ['7', 'maj7', 'Bluesier than that: listen to the top note.'],
  ])('points a wrong %s at the note that differs, not at the answer', (asked, heard, act) => {
    expect(missOf(asked, heard).act).toBe(act)
  })

  it('takes nothing from keys held since before the question until one goes down', () => {
    const d = ear('ear:chord:maj', 0)
    const ask = d.askAt * 1000
    const a = createAttempt(d, ask)
    press(a, [60, 64, 67, 72], 500) // held through the prompt (or kept from hint 3's answer)
    a.apply(ev('noteOff', 72, ask + 100), [60, 64, 67])
    a.apply(
      { kind: 'pedal', down: true, time: ask + 150, source: 'sim' } as InputEvent,
      [60, 64, 67],
    )
    expect(a.state().done).toBe(false)
    a.apply(ev('noteOn', 72, ask + 300), [60, 64, 67, 72])
    expect(a.state()).toMatchObject({ done: true })
  })

  it('hints the size and root, then how to hear the 3rd and 7th, then the chord, tagged by degree', () => {
    const [size, steps, chord] = hintsFor(ear('ear:chord:maj7', 7)) // G B D F♯
    expect(size!.say).toBe('It has 4 notes, a 7th chord. Its root is G.')
    expect(size!.keys).toEqual([{ note: 55, label: 'R', degree: 'R' }])
    expect(steps!.say).toContain('Then the 7th')
    expect(steps!.keys).toEqual(size!.keys) // the method only: nothing above the root lit
    expect(chord!.keys.map((k) => [k.note, k.degree])).toEqual([
      [55, 'R'],
      [59, '3'],
      [62, '5'],
      [66, '7'],
    ])
    const [triad, third] = hintsFor(ear('ear:chord:min', 9))
    expect(triad!.say).toBe('It has 3 notes. Its root is A.')
    expect(third!.say).toBe(hintsFor(ear('ear:chord:maj', 9))[1]!.say) // never this chord's answer
    expect(third!.say).not.toContain('7th')
  })

  it('rates against its own target and refuses an unknown quality', () => {
    expect(targetOf(ear('ear:chord:min', 0))).toEqual({ ms: 5000, easyMs: 2500 })
    expect(targetOf(ear('ear:chord:7', 0))).toEqual({ ms: 6000, easyMs: 3000 })
    expect(() => drillOf('ear:chord:dim')).toThrow()
    expect(() => drillOf('ear:chord:toString')).toThrow()
  })
})

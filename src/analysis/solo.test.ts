import { describe, expect, it } from 'vitest'
import { ELECTRO_FUNK_VAMP } from '../grooves/library.ts'
import { analyzeSolo, SOLO } from './solo.ts'
import { TAKE_FORMAT, type Take, type TakeEvent } from './take.ts'

// D minor, i7 (D F A C) for two bars then IV7 (G B D F), looping; at 120 BPM a beat is 500 ms,
// a bar 2000 ms and a 16th 125 ms. The blue note is G♯/A♭ (pitch class 8).
const VAMP = ELECTRO_FUNK_VAMP
const BEAT = 500
const BAR = 2000

function take(events: TakeEvent[], extra: Partial<Take> = {}): Take {
  return {
    format: TAKE_FORMAT,
    createdAt: 1,
    grooveId: VAMP.id,
    tonic: 2,
    bpm: 120,
    scale: 'minor blues',
    countIn: false,
    lengthMs: 8000,
    events,
    offsetMs: null,
    offsetLeadMs: null,
    leadMs: null,
    ...extra,
  }
}

const press = (note: number, start: number, length = 200): TakeEvent[] => [
  { kind: 'noteOn', note, velocity: 0.5, at: start },
  { kind: 'noteOff', note, at: start + length },
]
const played = (...notes: TakeEvent[][]) => notes.flat().sort((a, b) => a.at - b.at)
const solo = (events: TakeEvent[], extra: Partial<Take> = {}) =>
  analyzeSolo(take(events, extra), VAMP)

describe('phrases', () => {
  it('splits at a rest of a beat or more, and measures phrases and the space between', () => {
    const s = solo(
      played(
        press(62, 0),
        press(65, 250),
        press(69, 500), // ends 700
        press(62, 2200), // 1500 ms (3 beats) of space
        press(67, 2450),
      ),
    )
    expect(s.phrases.map((p) => [p.first, p.last, p.count])).toEqual([
      [0, 2, 3],
      [3, 4, 2],
    ])
    expect(s.phrases[0]!.beats).toBeCloseTo(1.4) // 0 to 700 ms
    expect(s.phrases[0]!.gapBeats).toBeNull()
    expect(s.phrases[1]!.gapBeats).toBeCloseTo(3)
    expect(s.notes.map((n) => n.phrase)).toEqual([0, 0, 0, 1, 1])
  })

  it('counts the time with every key up, so a held key carries over a short press', () => {
    const s = solo(played(press(62, 0, 1500), press(65, 700, 100), press(67, 1900, 100)))
    expect(s.phrases).toHaveLength(1) // 400 ms after the held key lets go: under a beat
    expect(solo(played(press(62, 0, 1000), press(67, 1900, 100))).phrases).toHaveLength(2)
  })

  it('reads the contour of each phrase', () => {
    const contour = (...pitches: number[]) =>
      solo(played(...pitches.map((p, i) => press(p, i * 250)))).phrases[0]!.contour
    expect(contour(62, 65, 69)).toBe('rising')
    expect(contour(72, 67, 62)).toBe('falling')
    expect(contour(62, 69, 62)).toBe('arch')
    expect(contour(69, 62, 69)).toBe('valley')
    expect(contour(62, 63, 62)).toBe('flat')
    expect(contour(62)).toBe('flat')
  })

  it('has none for a take with no notes', () => {
    const s = solo([{ kind: 'pedal', down: true, at: 0 }])
    expect(s.phrases).toEqual([])
    expect(s.range).toBeNull()
    expect(s.motif).toMatchObject({ bars: 0, share: null, pattern: null })
  })
})

describe('landings', () => {
  it('reads the chord tone struck at each change, and which tone it is', () => {
    const s = solo(
      played(
        press(62, 0), // i7 on the downbeat: the root
        press(71, 3970), // 30 ms early for IV7: its 3rd (B)
        press(64, 8040), // back on i7: E is no tone
      ),
      { lengthMs: 12_000 },
    )
    expect(s.changes.map((c) => [c.tick / 192, c.note, c.chordTone, c.toneIndex])).toEqual([
      [0, 0, true, 0],
      [8, 1, true, 1],
      [16, 2, false, -1],
    ])
  })

  it('takes the first note struck within a beat of the change, and null when there is none', () => {
    const s = solo(played(press(62, 0), press(71, 4500)), { lengthMs: 8100 })
    expect(s.changes.map((c) => c.note)).toEqual([0, 1, null]) // 500 ms = one beat after: counts
    expect(
      solo(played(press(62, 0), press(71, 4600)), { lengthMs: 8100 }).changes[1]!.note,
    ).toBeNull()
    expect(SOLO.landBeats).toBe(1)
  })

  it('counts chord tones on beats 1 and 3 as the stats do', () => {
    const s = solo(
      played(
        press(62, 0), // beat 1, D: a tone
        press(64, 2 * BEAT + 40), // beat 3, E: not
        press(69, 1 * BEAT), // beat 2: not a strong beat
      ),
    )
    expect(s.strongBeats).toEqual({ notes: 2, chordTones: 1 })
  })

  it('has no changes and no strong beats without the groove', () => {
    const s = analyzeSolo(take(played(press(62, 0))), null)
    expect(s.changes).toEqual([])
    expect(s.strongBeats).toBeNull()
  })

  it('skips the count-in', () => {
    const s = solo(played(press(62, 0), press(62, BAR)), { countIn: true, lengthMs: 10_000 })
    expect(s.notes.map((n) => n.bar)).toEqual([-1, 0])
    expect(s.changes[0]!.tick).toBe(0)
    expect(s.changes[0]!.note).toBe(1)
  })
})

describe('density, range and rhythm motifs', () => {
  it('counts notes per bar, with a pickup in the bar it leads into', () => {
    const s = solo(played(press(62, 0), press(65, 250), press(69, 500), press(62, BAR - 10)), {
      lengthMs: 3 * BAR,
    })
    expect(s.density.perBar).toEqual([3, 1, 0])
    expect(s.density.peak).toBe(3)
    expect(s.density.mean).toBeCloseTo(4 / 3)
    expect(s.range).toEqual({ lowest: 62, highest: 69, span: 7 })
  })

  it('finds a rhythm repeated with different notes, and one that is not', () => {
    const rhythm = (bar: number, notes: number[], slots: number[]) =>
      slots.flatMap((slot, i) => press(notes[i]!, bar * BAR + slot * 125, 100))
    const s = solo(
      played(
        rhythm(0, [62, 65, 69], [0, 2, 4]),
        rhythm(1, [64, 67, 71], [0, 2, 4]), // same rhythm, other notes
        rhythm(2, [62, 65, 69, 72], [0, 1, 2, 3]), // another rhythm
        rhythm(3, [62], [0]), // under motifMinOnsets: carries no rhythm
      ),
      { lengthMs: 4 * BAR },
    )
    expect(s.motif).toEqual({ bars: 3, repeated: 2, share: 2 / 3, pattern: [0, 2, 4] })
  })

  it('takes a rhythm with one slot out among eight as the same, and four with one out as not', () => {
    const bar = (b: number, slots: number[]) =>
      slots.flatMap((slot) => press(62, b * BAR + slot * 125, 50))
    const eight = [0, 2, 4, 6, 8, 10, 12, 14]
    const near = solo(played(bar(0, eight), bar(1, [...eight.slice(0, 7), 15])), {
      lengthMs: 2 * BAR,
    })
    expect(near.motif.share).toBe(1) // shared 7 of 9
    const four = solo(played(bar(0, [0, 2, 4, 6]), bar(1, [0, 2, 4, 7])), { lengthMs: 2 * BAR })
    expect(four.motif.share).toBe(0) // shared 3 of 5
  })
})

describe('glide, bend and the blue note', () => {
  it('marks a press made while the key before it is still down, and not a chord', () => {
    const s = solo(
      played(
        press(62, 0, 600),
        press(65, 400, 300), // pressed over D: a glide
        press(67, 1000, 100), // after F let go: no
        press(60, 2000, 300),
        press(64, 2010, 300), // 10 ms later: a chord, not a glide
      ),
    )
    expect(s.notes.map((n) => n.glide)).toEqual([false, true, false, false, false])
    expect(s.glides).toBe(1)
    expect(s.phrases.map((p) => p.glides)).toEqual([1, 0])
  })

  it('glides over a held drone even when the key pressed just before has let go', () => {
    const s = solo(played(press(50, 0, 3000), press(64, 500, 200), press(65, 1000, 200)))
    expect(s.notes.map((n) => n.glide)).toEqual([false, true, true])
  })

  it('counts bend gestures from leaving zero until back at it, and the deepest', () => {
    const bend = (semitones: number, at: number): TakeEvent => ({ kind: 'bend', semitones, at })
    const s = solo([
      ...press(62, 0, 2000),
      bend(0.5, 100),
      bend(1, 200),
      bend(0, 300),
      bend(-2, 1000),
      bend(0, 1100),
    ])
    expect(s.bends).toEqual({ count: 2, maxSemitones: 2 })
    expect(solo(press(62, 0)).bends).toEqual({ count: 0, maxSemitones: 0 })
  })

  it('tells a blue note passing through from one landed on', () => {
    const s = solo(
      played(
        press(65, 0), // F, beat 1
        press(68, 250), // G♯ between F and A: passing
        press(69, 500),
        press(68, BAR + 20), // G♯ on beat 1: a landing
        press(65, BAR + 500),
        press(68, 2 * BAR + 250), // G♯ ending its phrase: a landing
        press(68, 3 * BAR + 250, 600), // G♯ held over a beat: a landing
        press(65, 3 * BAR + 1000, 100), // keeps the last phrase going
      ),
      { lengthMs: 4 * BAR },
    )
    expect(s.notes.map((n) => n.blue)).toEqual([
      null,
      'passing',
      null,
      'landing',
      null,
      'landing',
      'landing',
      null,
    ])
    expect(s.blue).toEqual({ count: 4, passing: 1, landing: 3 })
  })

  it('finds the blue note in the take’s key', () => {
    // In C (tonic 0) the blue note is F♯, not G♯.
    const s = analyzeSolo(take(played(press(66, 250), press(68, 500)), { tonic: 0 }), null)
    expect(s.blue.count).toBe(1)
  })

  it('still calls a blue note on beat 1 a landing when the groove is gone', () => {
    const s = analyzeSolo(take(played(press(65, 0), press(68, BAR), press(65, BAR + 250))), null)
    expect(s.notes[1]!.blue).toBe('landing')
  })
})

describe('as heard', () => {
  it('lines notes up with the beat using the calibration offset', () => {
    // 80 ms late, calibrated away: heard on the downbeat of bar 1.
    const s = solo(played(press(62, BAR + 80)), { offsetMs: 80 })
    expect(s.notes[0]).toMatchObject({ bar: 1, strong: true })
  })
})

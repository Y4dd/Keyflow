import { describe, expect, it } from 'vitest'
import { rightHand } from '../analysis/comping.ts'
import { analyzeSolo } from '../analysis/solo.ts'
import { TAKE_FORMAT, type Take, type TakeEvent } from '../analysis/take.ts'
import { ELECTRO_FUNK_VAMP } from '../grooves/library.ts'
import { isItemId } from './items.ts'
import {
  EXERCISE,
  EXERCISES,
  checkExercise,
  exerciseGroove,
  exerciseItem,
  exerciseResult,
  landings,
  landingLine,
  threeLine,
  type ExerciseId,
} from './exercises.ts'

// The electro-funk vamp in D minor: Dm7 (D F A C) for two bars, then G7 (G B D F), looping. At
// 120 BPM a beat is 500 ms and a bar 2000 ms; with no count-in, bar n starts at n × 2000 ms.
const VAMP = ELECTRO_FUNK_VAMP
const BEAT = 500
const BAR = 2000
const D4 = 62
const F4 = 65
const G4 = 67
const A4 = 69
const C5 = 72
const AB4 = 68 // the blue note in D: A♭

function take(events: TakeEvent[]): Take {
  return {
    format: TAKE_FORMAT,
    createdAt: 1,
    grooveId: VAMP.id,
    tonic: 2,
    bpm: 120,
    scale: 'minor blues',
    countIn: false,
    lengthMs: 8 * BAR,
    events: events.sort((a, b) => a.at - b.at),
    offsetMs: null,
    offsetLeadMs: null,
    leadMs: null,
  }
}

const press = (note: number, start: number, length = 200): TakeEvent[] => [
  { kind: 'noteOn', note, velocity: 0.5, at: start },
  { kind: 'noteOff', note, at: start + length },
]

/** Each bar's notes, a beat apart from its start, as `pitches(bar)` gives them. */
const bars = (pitches: (bar: number) => number[], which = [0, 1, 2, 3, 4, 5, 6, 7]) =>
  which.flatMap((b) => pitches(b).flatMap((p, i) => press(p, b * BAR + i * BEAT)))

const check = (id: ExerciseId, events: TakeEvent[]) =>
  checkExercise(id, analyzeSolo(take(events), VAMP), { groove: VAMP, scale: 'minor blues' })

describe('the exercises', () => {
  it('each has an item, a name and a sentence for its "?"', () => {
    for (const e of EXERCISES) {
      expect(isItemId(exerciseItem(e.id))).toBe(true)
      expect(e.about).toMatch(/\.$/)
    }
    expect(new Set(EXERCISES.map((e) => e.name)).size).toBe(EXERCISES.length)
  })

  it('plays the groove once for EXERCISE.bars, its chords repeated', () => {
    const g = exerciseGroove(VAMP)
    expect(g.bars).toBe(EXERCISE.bars)
    expect(g.progression.map((s) => s.rn)).toEqual(['i7', 'IV7', 'i7', 'IV7'])
    expect(g.drums).toBe(VAMP.drums)
  })

  it('asks for enough notes to hear the idea, in every exercise', () => {
    for (const e of EXERCISES) {
      const r = check(e.id, [...press(D4, 0), ...press(F4, BAR)])
      expect(r.met).toBe(false)
      expect(r.text).toMatch(/2 notes/)
    }
  })

  it('leaves out the count-in and what comes after the run', () => {
    // with a count-in the take's first bar is bar −1: 5 notes there, and 6 in the bar after the run
    const after = [0, 1, 2, 3, 4, 5].flatMap((i) => press(D4, 9 * BAR + i * 250, 100))
    const counted = bars((b) => (b === 0 ? [D4, F4, A4, C5, D4] : [D4, F4]), [0, 1, 2, 3, 4, 5])
    const t = { ...take([...counted, ...after]), countIn: true, lengthMs: 10 * BAR }
    const r = checkExercise('space', analyzeSolo(t, VAMP), { groove: VAMP, scale: 'minor blues' })
    expect(r).toMatchObject({ met: true, misses: 0 })
  })
})

describe('three-note solo', () => {
  it('meets with three notes in any octave', () => {
    const r = check(
      'three',
      bars((b) => [D4, F4, b % 2 ? A4 - 12 : A4]),
    )
    expect(r).toMatchObject({ met: true, misses: 0, text: 'Only three notes: 1, ♭3 and 5.' })
  })

  it('names the notes used and the three to keep', () => {
    const r = check(
      'three',
      bars((b) => [D4, F4, A4, b === 3 ? C5 : D4]),
    )
    expect(r.met).toBe(false)
    expect(r.misses).toBe(1)
    expect(r.text).toBe(
      'You used 4 notes: D, F, A and C. Keep to D, F and A, and let the rhythm do the work.',
    )
  })

  it('asks for three when fewer are used', () => {
    const r = check(
      'three',
      bars(() => [D4, D4 + 12]),
    )
    expect(r).toMatchObject({ met: false, misses: 2 })
    expect(r.text).toBe('You used D: add two more notes and keep to the three.')
  })
})

describe('three-note solo on the three you chose (P12-T3)', () => {
  const chose = (events: TakeEvent[], chosen = [2, 5, 9]) =>
    checkExercise('three', analyzeSolo(take(events), VAMP), {
      groove: VAMP,
      scale: 'minor blues',
      chosen,
    })

  it('names your three as degrees of the key', () => {
    expect(threeLine([2, 5, 9], 2)).toBe('You chose 1, ♭3 and 5.')
  })

  it('meets on your three in any octave', () => {
    expect(chose(bars((b) => [D4, F4, b % 2 ? A4 - 12 : A4]))).toMatchObject({
      met: true,
      misses: 0,
      text: 'Only your three: 1, ♭3 and 5.',
    })
  })

  it('grades on your three, not the three played most', () => {
    // C, D and F most, A once: the old rule would keep C and count A as the miss
    const r = chose(bars((b) => (b === 0 ? [A4, C5, D4, F4] : [C5, D4, F4])))
    expect(r).toMatchObject({ met: false, misses: 8 })
    expect(r.text).toBe(
      'You chose 1, ♭3 and 5, and played ♭7 too: keep to your three, and let the rhythm do the work.',
    )
  })

  it('asks for the one of your three never played', () => {
    const r = chose(bars(() => [D4, F4, D4 + 12]))
    expect(r).toMatchObject({ met: false, misses: 1 })
    expect(r.text).toBe('You chose 1, ♭3 and 5, but never played 5: use all three.')
  })
})

describe('which did you land on most (P12-T3)', () => {
  // a phrase a bar: two notes on beats 1 and 2, then a rest; it ends on F in bars 0–4, on D after
  const solo = analyzeSolo(take(bars((b) => [A4, b < 5 ? F4 : D4])), VAMP)

  it('counts each phrase’s last note in the run’s bars', () => {
    expect(solo.phrases).toHaveLength(8)
    expect([...landings(solo, 8)]).toEqual([
      [5, 5],
      [2, 3],
    ])
    expect([...landings(solo, 4)]).toEqual([[5, 4]]) // only the run's bars
  })

  it('says yes to the note landed on most, in any octave, and gives the count', () => {
    const l = landings(solo, 8)
    expect(landingLine(F4 - 12, l, 2)).toBe('Yes: 5 of your 8 phrases ended on ♭3.')
    expect(landingLine(D4, l, 2)).toBe('Most of your phrases ended on ♭3: 5 of 8, and 3 on 1.')
    expect(landingLine(C5, l, 2)).toBe('Most of your phrases ended on ♭3: 5 of 8, and none on ♭7.')
    // a tie: either is right
    const tie = new Map([
      [5, 2],
      [2, 2],
    ])
    expect(landingLine(D4, tie, 2)).toBe('Yes: 2 of your 4 phrases ended on 1.')
  })
})

describe('play two, rest two', () => {
  const calls = (b: number) => [D4, F4, A4].slice(0, b % 4 < 2 ? 3 : 0)

  it('meets with notes in bars 1–2 and 5–6 and none in 3–4 and 7–8', () => {
    expect(check('rest', bars(calls))).toMatchObject({ met: true, misses: 0 })
  })

  it('names the first rest bar with notes', () => {
    const r = check('rest', [...bars(calls), ...press(G4, 6 * BAR + BEAT)])
    expect(r).toMatchObject({ met: false, misses: 1 })
    expect(r.text).toMatch(/^Bar 7 had a note/)
  })

  it('needs both calls', () => {
    const r = check('rest', bars(calls, [0, 1, 2, 3]))
    expect(r.text).toMatch(/notes/)
    const late = check('rest', [...bars(calls, [0, 1]), ...bars(() => [D4, F4], [4])])
    expect(late.met).toBe(true)
    const none = check(
      'rest',
      bars(() => [D4, F4, A4, C5], [0, 1]),
    )
    expect(none).toMatchObject({ met: false })
    expect(none.text).toMatch(/^Play something in bars 5–6/)
  })
})

describe('rhythm motif', () => {
  it('meets with one rhythm in four bars, its notes changing', () => {
    const r = check(
      'motif',
      bars((b) => [D4 + (b % 3), F4, A4]),
    )
    expect(r.met).toBe(true)
  })

  /** Three notes on `slots` (16ths) of bar `b`. */
  const rhythm = (b: number, slots: number[], first = D4) =>
    slots.flatMap((slot, i) => press(first + i, b * BAR + slot * 125, 100))

  it('needs one rhythm four times, not two rhythms twice each', () => {
    const a = [0, 4, 8]
    const b = [2, 6, 14]
    const r = check('motif', [
      ...rhythm(0, a),
      ...rhythm(1, a, F4),
      ...rhythm(2, b),
      ...rhythm(3, b, F4),
    ])
    expect(r).toMatchObject({ met: false, misses: 2 })
    expect(r.text).toMatch(/^2 bars shared a rhythm./)
  })

  it('reads the notes of the motif’s bars only', () => {
    // the same riff four times, then one other bar with other notes
    const riff = [0, 1, 2, 3].flatMap((b) => rhythm(b, [0, 4, 8]))
    const r = check('motif', [...riff, ...rhythm(5, [1, 3, 15], A4)])
    expect(r.met).toBe(false)
    expect(r.text).toMatch(/change the notes/)
  })

  it('asks for new notes when the bars repeat exactly', () => {
    const r = check(
      'motif',
      bars(() => [D4, F4, A4]),
    )
    expect(r.met).toBe(false)
    expect(r.text).toMatch(/change the notes/)
  })

  it('asks for the rhythm when no two bars share one', () => {
    // each bar three notes on its own 16th slots, so no two bars match
    const slots = [
      [0, 1, 2],
      [0, 2, 4],
      [0, 4, 8],
      [0, 3, 6],
      [1, 5, 9],
      [2, 7, 12],
      [0, 6, 13],
      [3, 10, 14],
    ]
    const events = slots.flatMap((s, b) =>
      s.flatMap((slot, i) => press(D4 + i, b * BAR + slot * 125, 100)),
    )
    const r = check('motif', events)
    expect(r).toMatchObject({ met: false, misses: 4 })
    expect(r.text).toMatch(/^No two bars shared a rhythm\. Pick one rhythm/)
  })
})

describe('target the 3rd', () => {
  // Dm7's 3rd is F, G7's is B
  const third = (b: number) => (b % 4 < 2 ? F4 : 71)

  it('meets when 3 of the 4 changes land on the 3rd', () => {
    const r = check(
      'third',
      bars((b) => [b % 2 === 0 && b !== 6 ? third(b) : D4, A4]),
    )
    expect(r).toMatchObject({ met: true, misses: 1 })
    expect(r.text).toBe('3 of 4 changes landed on the 3rd.')
  })

  it('names a missed chord and its 3rd', () => {
    const r = check(
      'third',
      bars((b) => [b === 0 ? F4 : D4, A4]),
    )
    expect(r).toMatchObject({ met: false, misses: 3 })
    expect(r.text).toBe(
      '1 of 4 changes landed on the 3rd. On G7 the 3rd is B: aim for it right as the chord comes in.',
    )
  })
})

describe('slide into it', () => {
  /** A phrase at `bar`: D4 held under a press of `to`, then a rest of a bar. */
  const slide = (bar: number, to: number) => [
    ...press(D4, bar * BAR, 400),
    ...press(to, bar * BAR + 300, 200),
    ...press(C5, bar * BAR + 750, 100),
    ...press(G4, bar * BAR + 1000, 100),
  ]

  it('meets when every phrase slides into a chord tone', () => {
    const r = check('slide', [...slide(0, F4), ...slide(2, 71), ...slide(4, A4), ...slide(6, 71)])
    expect(r).toMatchObject({ met: true, misses: 0 })
  })

  it('counts a slide only into a tone of the chord under it', () => {
    // E isn't in Dm7: a glide, but not into a target
    const r = check('slide', [...slide(0, 64), ...slide(2, 71), ...slide(4, A4), ...slide(6, 71)])
    expect(r).toMatchObject({ met: false, misses: 1 })
    expect(r.text).toMatch(/^3 of 4 phrases/)
  })

  it('needs two phrases', () => {
    const r = check(
      'slide',
      bars(() => [D4, F4, A4, C5]),
    )
    expect(r.met).toBe(false)
    expect(r.text).toMatch(/rest/)
  })
})

describe('bend into it (P14-T4)', () => {
  const bend = (semitones: number, at: number): TakeEvent => ({ kind: 'bend', semitones, at })
  /** A phrase at `bar`: D4, then F4 held a beat, bent `to` from `from` ms after it starts for `held`. */
  const phrase = (bar: number, { to = 1, from = 100, held = 400 } = {}) => [
    ...press(D4, bar * BAR, 200),
    ...press(F4, bar * BAR + 250, BEAT),
    bend(to, bar * BAR + 250 + from),
    bend(0, bar * BAR + 250 + from + held),
    ...press(D4, bar * BAR + 850, 100),
  ]
  const plain = (bar: number) => phrase(bar, { to: 0 })

  it('meets when a note is bent up in two phrases or more', () => {
    const r = check('bend', [...phrase(0), ...plain(2), ...phrase(4)])
    expect(r).toMatchObject({ met: true, misses: 0 })
    expect(r.text).toMatch(/^2 phrases/)
  })

  it('takes the foot and the key going down together, whichever is first', () => {
    const r = check('bend', [...phrase(0, { from: -30 }), ...plain(2), ...phrase(4, { from: 0 })])
    expect(r.met).toBe(true)
  })

  it('asks for a second phrase after one, and for a first with none', () => {
    const one = check('bend', [...phrase(0), ...plain(2), ...plain(4)])
    expect(one).toMatchObject({ met: false, misses: 1 })
    expect(one.text).toMatch(/^One phrase had a bend/)
    const none = check('bend', [...plain(0), ...plain(2), ...plain(4)])
    expect(none).toMatchObject({ met: false, misses: 2 })
    expect(none.text).toMatch(/hold a note, press the pedal/)
  })

  it.each([
    ['too short to arrive', { held: 60 }],
    ['too late in the note', { from: 450 }],
    ['only part of the way', { to: 0.5 }],
    ['down', { to: -1 }],
    ['already up as the note starts', { from: -100, held: 500 }],
  ])('leaves out a bend %s', (_, how) => {
    const r = check('bend', [...phrase(0, how), ...phrase(2, how), ...phrase(4, how)])
    expect(r).toMatchObject({ met: false, misses: 2 })
  })

  it('counts the right hand’s with the split on', () => {
    const left = bars(() => [40, 45])
    const played = rightHand(take([...left, ...phrase(0), ...phrase(2), ...phrase(4)]), 55)
    const r = checkExercise('bend', analyzeSolo(played, VAMP), {
      groove: VAMP,
      scale: 'minor blues',
    })
    expect(r.met).toBe(true)
  })
})

describe('space', () => {
  it('meets with at most 4 notes a bar in 4 bars or more', () => {
    expect(
      check(
        'space',
        bars(() => [D4, F4, A4, C5]),
      ),
    ).toMatchObject({ met: true })
  })

  it('names the busiest bar', () => {
    const busy = [0, 1, 2, 3, 4, 5].flatMap((i) => press(D4 + i, 2 * BAR + i * 250, 100))
    const r = check('space', [...bars(() => [D4, F4], [0, 1, 3, 4]), ...busy])
    expect(r).toMatchObject({ met: false, misses: 2 })
    expect(r.text).toMatch(/^Bar 3 had 6 notes/)
  })

  it('asks for notes spread over 4 bars', () => {
    const r = check(
      'space',
      bars(() => [D4, F4, A4, C5], [0, 1]),
    )
    expect(r.met).toBe(false)
    expect(r.text).toMatch(/4 of the 8 bars/)
  })
})

describe('blue note', () => {
  it('meets when the ♭5 passes between notes and never lands', () => {
    // G A♭ A on beats 2, 2-and, 3-and: A♭ off the strong beats, short, mid-phrase
    const pass = (b: number) => [
      ...press(G4, b * BAR + 500, 100),
      ...press(AB4, b * BAR + 750, 100),
      ...press(A4, b * BAR + 1250, 100),
    ]
    const r = check('blue', [0, 2, 4, 6].flatMap(pass))
    expect(r).toMatchObject({ met: true, misses: 0 })
  })

  it('names a landing on it', () => {
    const r = check('blue', [...bars(() => [D4, F4], [0, 1, 2, 3]), ...press(AB4, 4 * BAR, 600)])
    expect(r).toMatchObject({ met: false, misses: 1 })
    expect(r.text).toMatch(/^You landed on A♭ once/)
  })

  it('suggests where to use it when it never comes', () => {
    const r = check(
      'blue',
      bars(() => [D4, F4]),
    )
    expect(r.met).toBe(false)
    expect(r.text).toMatch(/A♭, on the way from G to A/)
  })
})

describe('the rating', () => {
  it('is Good when met and Again when not, the misses as its wrong notes', () => {
    expect(exerciseResult({ met: true, misses: 0, text: 'Met.' }, 0)).toEqual({
      rating: 3,
      attempt: { ms: null, hintLevel: 0, wrongNotes: 0 },
      text: 'Met.',
    })
    expect(exerciseResult({ met: false, misses: 2, text: '' }, 0).rating).toBe(1)
    expect(exerciseResult({ met: false, misses: 2, text: '' }, 0).attempt.wrongNotes).toBe(2)
  })

  // P12-T1: the keys' help level during the run is its hint level, as Comp's
  it('caps a run met with help on the keys at Hard, and says so; not yet stays Again', () => {
    expect(exerciseResult({ met: true, misses: 0, text: 'Met.' }, 2)).toEqual({
      rating: 2,
      attempt: { ms: null, hintLevel: 2, wrongNotes: 0 },
      text: 'Met. Help on the keys was on, so it comes back sooner.',
    })
    const notYet = exerciseResult({ met: false, misses: 1, text: 'Not yet.' }, 3)
    expect(notYet.rating).toBe(1)
    expect(notYet.attempt.hintLevel).toBe(3)
    expect(notYet.text).toBe('Not yet.') // Again anyway: help changed nothing about when it's back
  })
})

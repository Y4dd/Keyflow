import { describe, expect, it } from 'vitest'
import {
  COMPING,
  rightHand,
  type ChordSpan,
  scoreBass,
  scoreComping,
  spansOf,
} from '../analysis/comping.ts'
import { TAKE_FORMAT, type Take, type TakeEvent } from '../analysis/take.ts'
import { BEATS_PER_BAR, harmonyAt, PPQ, stepTick, type Groove } from '../grooves/groove.ts'
import { laneOnsets } from '../grooves/lane.ts'
import { countName, RHYTHMS, rhythmOf, rhythmPattern } from '../grooves/rhythms.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import { VOICING } from '../music/voicing.ts'
import { ELECTRO_FUNK_VAMP, GROOVES, SOUL_GROOVE } from '../grooves/library.ts'
import { PROGRESSIONS, progItem, progItemsOf } from '../music/progressions.ts'
import { chordSymbol, noteNames } from '../music/spelling.ts'
import {
  COMP_STEPS,
  firstStep,
  ghostChord,
  ghostLow,
  hearEvents,
  holdTick,
  ladderResult,
  markOf,
  nextStep,
  shellOf,
  stepPlayed,
  stepShape,
  stepsFor,
  type CompStep,
  rampStart,
  rampStep,
  RUN,
  runGroove,
  runResult,
  runSpans,
  runVoicings,
} from './comprun.ts'
import { RATING } from './grading.ts'

describe('runGroove', () => {
  it('plays every progression item over a groove, a bar a chord, to at least RUN.minBars', () => {
    for (const p of PROGRESSIONS)
      for (const item of progItemsOf(p)) {
        const g = runGroove(SOUL_GROOVE, item)
        const beats = g.progression.reduce((sum, s) => sum + s.beats, 0)
        // the player ends a pass on `bars`, so they must agree
        expect(g.bars * BEATS_PER_BAR).toBe(beats)
        expect(g.bars).toBeGreaterThanOrEqual(RUN.minBars)
        expect(g.bars).toBeLessThan(RUN.minBars + p.numerals.length)
        expect(g.progression.map((s) => s.rn).slice(0, p.numerals.length)).toEqual(p.numerals)
        expect(g.key.mode).toBe(p.mode)
        expect(g.id).not.toBe(SOUL_GROOVE.id) // the keyboard's voicing cache keys on it
        expect(g.drums).toBe(SOUL_GROOVE.drums)
        expect(runSpans(g)).toHaveLength(g.progression.length)
      }
  })

  it.each([
    ['prog:ii-V-I:Bb', 'Cm7 F7 B♭maj7'],
    ['prog:dorian-vamp:Eb', 'E♭m7 A♭7'],
    ['prog:turnaround:F#', 'F♯maj7 D♯m7 G♯m7 C♯7'],
    // a minor key is spelled by its signature: D♭ minor reads C♯ minor
    ['prog:minor-iv:Db', 'C♯m7 F♯m7'],
  ])('spells %s by its key', (item, symbols) => {
    const g = runGroove(ELECTRO_FUNK_VAMP, item)
    const names = noteNames(g.key, ELECTRO_FUNK_VAMP.soloScale)
    const n = symbols.split(' ').length
    expect(
      runSpans(g)
        .slice(0, n)
        .map((s) => chordSymbol(harmonyAt(g, s.start), names))
        .join(' '),
    ).toBe(symbols)
  })

  it('names the item for a key by the curriculum’s spelling', () => {
    expect(progItem('ii-V-I', 10)).toBe('prog:ii-V-I:Bb')
    expect(progItem('dorian-vamp', 6)).toBe('prog:dorian-vamp:F#')
  })
})

// The ii–V–I in C at 120 BPM with a count-in: a beat is 500 ms, a bar 2000, the first chord at
// 2000 ms (after the count-in bar). Three passes, nine bars.
const BAR = 2000
const GROOVE = runGroove(SOUL_GROOVE, 'prog:ii-V-I:C')
const SPANS = runSpans(GROOVE)
const SYMBOLS = SPANS.map((s) =>
  chordSymbol(harmonyAt(GROOVE, s.start), noteNames(GROOVE.key, 'major')),
)
const NAMES = noteNames(GROOVE.key, 'major')
// Close voicings that move by a step or less: D F A C → D F G B → C E G B.
const VOICINGS = [
  [62, 65, 69, 72],
  [62, 65, 67, 71],
  [60, 64, 67, 71],
]

function take(events: TakeEvent[]): Take {
  return {
    format: TAKE_FORMAT,
    createdAt: 1,
    grooveId: GROOVE.id,
    tonic: 0,
    bpm: 120,
    scale: 'major',
    countIn: true,
    lengthMs: BAR * (SPANS.length + 1),
    events: events.sort((a, b) => a.at - b.at),
    offsetMs: null,
    offsetLeadMs: null,
    leadMs: null,
  }
}

/** Each span's voicing pressed at its start plus `shift` ms (per span), held to just before the next. */
function run(shift: (i: number) => number | null, voicing = (i: number) => VOICINGS[i % 3]!) {
  const events: TakeEvent[] = []
  SPANS.forEach((_, i) => {
    const at = shift(i)
    if (at === null) return
    for (const note of voicing(i))
      events.push(
        { kind: 'noteOn', note, velocity: 0.6, at: BAR * (i + 1) + at },
        { kind: 'noteOff', note, at: BAR * (i + 2) - 60 },
      )
  })
  return scoreComping(take(events), SPANS)
}

const resultOf = (scores: ReturnType<typeof run>, hintLevel = 0) =>
  runResult(scores, SYMBOLS, NAMES, hintLevel)

describe('runResult', () => {
  it('names a missed hit by the groove’s swing: a swung 8th’s "and" (P10-T4)', () => {
    // the "and" of 2 on swung 8ths at 0.8 sits nearer the 16th after it than the straight "and"
    const tick = stepTick(6, 0.8, 8)
    const scores = run(() => 0).map((s, i) => ({
      ...s,
      rhythm: {
        expected: 2,
        matched: 1,
        extra: 0,
        missed: [{ tick: tick + i * BAR_TICKS, offsetMs: null }],
      },
    }))
    const text = (grid?: { swing: number; swingUnit?: 8 | 16 }) =>
      runResult(scores, SYMBOLS, NAMES, 0, false, undefined, grid).text
    expect(text({ swing: 0.8, swingUnit: 8 })).toBe(
      'Catch the hit on the “and” of 2: it went by 9 times.',
    )
    expect(text()).not.toContain('“and” of 2')
  })

  it('rates a clean, smooth run Easy, and asks for less help when help was on', () => {
    const r = resultOf(run(() => 0))
    expect(r.rating).toBe(RATING.easy)
    expect(r.text).toBe('Try it a few BPM faster.')
    expect(r.attempt).toEqual({ ms: 0, hintLevel: 0, wrongNotes: 0 })
    expect(r.count).toBe('All 9 changes clean.')
    expect(r.misses).toEqual([])
    const helped = resultOf(
      run(() => 0),
      2,
    )
    expect(helped.rating).toBe(RATING.hard)
    expect(helped.text).toBe('Help on the keys was on: try it with less help.')
    expect(helped.attempt.hintLevel).toBe(2)
  })

  it('suggests landing on the change when every chord is late, and rates it Hard', () => {
    const r = resultOf(run(() => 120))
    expect(r.rating).toBe(RATING.hard)
    expect(r.text).toBe(
      'You came in late on every change, about 120 ms: with no Rhythm chosen, only beat 1 is timed, so land there.',
    )
    expect(r.attempt.ms).toBe(120)
    expect(resultOf(run(() => -90)).text).toBe(
      'You came in early on every change, about 90 ms: with no Rhythm chosen, only beat 1 is timed, so wait for it.',
    )
  })

  // P3-T12, from the user's P3-T11 check: "Hard. You came in late, about 40 ms" read as every
  // chord late, when one was just past the tolerance and help held the run at Hard.
  it('says how many changes were off, and that help held the run at Hard', () => {
    const scores = run((i) => (i === 4 ? 42 : 0))
    expect(scores.map((s) => markOf(s))[4]).toBe('late')
    const r = resultOf(scores, 3)
    expect(r.rating).toBe(RATING.hard)
    expect(r.text).toBe(
      'You came in late in bar 5, about 40 ms: with no Rhythm chosen, only beat 1 is timed, so land there. Help on the keys was on, so it comes back sooner.',
    )
    // without help the same run is Good, and the line doesn't mention help
    expect(resultOf(scores).rating).toBe(RATING.good)
    expect(resultOf(scores).text).not.toMatch(/Help/)
  })

  it('names the commoner side, by its own mean, when chords are both early and late', () => {
    const offsets = [-90, 90, -90, 0, 0, 0, -90, 90, 0]
    expect(resultOf(run((i) => offsets[i]!)).text).toBe(
      'You came in early in bars 1, 3 and 7, about 90 ms: with no Rhythm chosen, only beat 1 is timed, so wait for it.',
    )
  })

  // P3-T16: the result leads with the lane's marks counted, and lists each miss for a screen reader
  it('counts the marks, and lists each span not clean by its bar', () => {
    const scores = run(
      (i) => (i === 4 ? 80 : i === 6 ? null : 0),
      (i) => (i === 1 ? [62, 65, 67, 69] : VOICINGS[i % 3]!),
    )
    const r = resultOf(scores)
    expect(r.count).toBe('6 of 9 changes clean.')
    expect(r.misses).toEqual([
      'Bar 2, G7: not the chord.',
      'Bar 5, G7: late.',
      'Bar 7, Dm7: not played.',
    ])
  })

  it('keeps Good for a run with one chord a little late', () => {
    expect(resultOf(run((i) => (i === 4 ? 80 : 0))).rating).toBe(RATING.good)
  })

  it('names the chord most often wrong and the tones it lacked', () => {
    // G7 played as D F G A (no B) every time
    const scores = run(
      () => 0,
      (i) => (i % 3 === 1 ? [62, 65, 67, 69] : VOICINGS[i % 3]!),
    )
    const r = resultOf(scores)
    expect(r.text).toBe('Check G7 in bars 2, 5 and 8: it needs B.')
    expect(r.rating).toBe(RATING.hard)
    expect(r.attempt.wrongNotes).toBe(3)
    expect(markOf(scores[1]!)).toBe('wrong')
    expect(markOf(scores[0]!)).toBe('good')
  })

  it('says to play every change when chords went by, and rates a mostly empty run Again', () => {
    const r = resultOf(run((i) => (i < 3 ? 0 : null)))
    expect(r.rating).toBe(RATING.again)
    expect(r.text).toBe('Play Dm7 in bars 4 and 7 too: it went by with no chord.')
    const none = resultOf(run(() => null))
    expect(none.rating).toBe(RATING.again)
    expect(none.text).toBe('Play a chord on every change: the lane shows when the next one comes.')
    expect(none.attempt).toEqual({ ms: null, hintLevel: 0, wrongNotes: SPANS.length })
  })

  it('points at the biggest leap when the voicings jump', () => {
    // Cmaj7 an octave up each time: every move into it and out of it is a big leap
    const r = resultOf(
      run(
        () => 0,
        (i) => (i % 3 === 2 ? VOICINGS[2]!.map((n) => n + 12) : VOICINGS[i % 3]!),
      ),
    )
    expect(r.text).toBe(
      'Move less from G7 to Cmaj7 in bar 3: keep the shared notes and step the rest.',
    )
    expect(r.rating).toBe(RATING.good)
  })

  // P13-T10, from critique round 2: G7 as B D F G after Dm7 leaps every time, and three late changes
  // are what kept the run from Good, but the line was about the leap
  it('names what made a run miss, not a leap', () => {
    const vamp = runGroove(ELECTRO_FUNK_VAMP, 'prog:dorian-vamp:D')
    const spans = runSpans(vamp)
    const names = noteNames(vamp.key, ELECTRO_FUNK_VAMP.soloScale)
    const symbols = spans.map((s) => chordSymbol(harmonyAt(vamp, s.start), names))
    const of = (late: number[]) => {
      const events = spans.flatMap((_, i) =>
        (i % 2 ? [59, 62, 65, 67] : [62, 65, 69, 72]).flatMap((note): TakeEvent[] => [
          { kind: 'noteOn', note, velocity: 0.6, at: BAR * (i + 1) + (late.includes(i) ? 80 : 0) },
          { kind: 'noteOff', note, at: BAR * (i + 2) - 60 },
        ]),
      )
      return runResult(scoreComping(take(events), spans), symbols, names, 0)
    }
    const missed = of([1, 3, 6])
    expect(missed.pass).toBe(false)
    expect(missed.text).toBe(
      'You came in late in bars 2, 4 and 7, about 80 ms: with no Rhythm chosen, only beat 1 is timed, so land there.',
    )
    // on time, the same leaps are what's left to work on
    expect(of([]).pass).toBe(true)
    expect(of([]).text).toMatch(/^Move less from /)
  })

  it('names the chords when they are what failed, though the timing’s share is lower', () => {
    // twelve bars: two chords wrong is under the 7 in 8 Good asks, three late is not under 3 in 4
    const twelve = [...run(() => 0), ...run(() => 0).slice(0, 3)]
    const scores = run(
      (i) => (i > 5 ? 80 : 0),
      (i) => (i === 1 || i === 4 ? [62, 65, 67, 69] : VOICINGS[i % 3]!),
    )
    const of = [...scores, ...twelve.slice(9)]
    const r = runResult(of, [...SYMBOLS, ...SYMBOLS.slice(0, 3)], NAMES, 0)
    expect(r.pass).toBe(false)
    expect(r.text).toBe('Check G7 in bars 2 and 5: it needs B.')
  })

  it('points at a big leap, not a smooth move that totals more', () => {
    // Dm7 → G7 with the top voice up 5 (big, 7 in all); G7 → Cmaj7 with no voice past 4 (9 in all)
    const smooth = [
      [62, 65, 69, 72],
      [62, 65, 71, 77],
      [64, 69, 71, 74],
    ]

    const r = resultOf(
      run(
        () => 0,
        (i) => (i < 3 ? smooth[i]! : VOICINGS[i % 3]!),
      ),
    )
    expect(r.text).toBe(
      'Move less from Dm7 to G7 in bar 2: keep the shared notes and step the rest.',
    )
  })

  it('marks a right chord off the beat apart from a right one on it', () => {
    const scores = run((i) => (i === 0 ? 100 : 0))
    expect(markOf(scores[0]!)).toBe('late')
    expect(markOf(scores[1]!)).toBe('good')
  })

  it('reads the spans spansOf gives for the run', () => {
    const length = GROOVE.progression.reduce((sum, s) => sum + s.beats, 0) * PPQ
    expect(SPANS).toEqual(spansOf(GROOVE.progression, GROOVE.key.tonic, length))
  })

  it('passes Good or better before help’s cap, for the tempo ramp', () => {
    expect(resultOf(run(() => 0)).pass).toBe(true)
    expect(resultOf(run((i) => (i === 4 ? 80 : 0))).pass).toBe(true) // Good
    expect(resultOf(run(() => 120)).pass).toBe(false) // Hard
    expect(resultOf(run((i) => (i < 3 ? 0 : null))).pass).toBe(false) // Again
    // help caps the rating at Hard, but the run was clean: the ramp still moves on
    const helped = resultOf(
      run(() => 0),
      3,
    )
    expect(helped.rating).toBe(RATING.hard)
    expect(helped.pass).toBe(true)
  })

  it('leaves "a few BPM faster" to the ramp when one is on', () => {
    expect(
      runResult(
        run(() => 0),
        SYMBOLS,
        NAMES,
        0,
        true,
      ).text,
    ).toBe('')
    expect(
      runResult(
        run(() => 0),
        SYMBOLS,
        NAMES,
        2,
        true,
      ).text,
    ).toBe('Help on the keys was on: try it with less help.')
  })
})

describe('runResult with two hands (P3-T7)', () => {
  const SPLIT = 55
  const ROOTS = [38, 43, 48] // D2, G2, C3 under Dm7, G7, Cmaj7
  // the voicings over a left hand pressing `root(i)` at each span's start plus `shift(i)` ms
  function both(shift: (i: number) => number | null, root = (i: number) => ROOTS[i % 3]!) {
    const events: TakeEvent[] = []
    SPANS.forEach((_, i) => {
      const at = shift(i)
      for (const note of VOICINGS[i % 3]!)
        events.push(
          { kind: 'noteOn', note, velocity: 0.6, at: BAR * (i + 1) },
          { kind: 'noteOff', note, at: BAR * (i + 2) - 60 },
        )
      if (at !== null)
        events.push(
          { kind: 'noteOn', note: root(i), velocity: 0.6, at: BAR * (i + 1) + at },
          { kind: 'noteOff', note: root(i), at: BAR * (i + 1) + at + 400 },
        )
    })
    const t = take(events)
    const scores = scoreComping(rightHand(t, SPLIT), SPANS)
    const bass = scoreBass(t, SPANS, SPLIT)
    return { scores, bass, result: runResult(scores, SYMBOLS, NAMES, 0, false, bass) }
  }

  it('rates both hands clean Easy', () => {
    const { result, scores, bass } = both(() => 0)
    expect(result.rating).toBe(RATING.easy)
    expect(result.text).toBe('Try it a few BPM faster.')
    expect(scores.map((s, i) => markOf(s, bass[i]))).toEqual(SPANS.map(() => 'good'))
  })

  it('counts a span without its root as not right, and names the root', () => {
    const none = both(() => null).result
    expect(none.rating).toBe(RATING.again)
    expect(none.pass).toBe(false)
    expect(none.text).toBe('Put D under Dm7 in bars 1, 4 and 7 with your left hand, on the change.')
    expect(none.attempt.wrongNotes).toBe(SPANS.length)
    // a 6/9 chord's slash is no bass (P10-T1)
    const { scores: s0, bass: b0 } = both(() => null)
    const six = runResult(
      s0,
      SYMBOLS.map((s) => (s === 'Dm7' ? 'D6/9' : s)),
      NAMES,
      0,
      false,
      b0,
    )
    expect(six.text).toBe('Put D under D6/9 in bars 1, 4 and 7 with your left hand, on the change.')
    // G7 over A: a third of the spans wrong
    const { result, scores, bass } = both(
      () => 0,
      (i) => (i % 3 === 1 ? 45 : ROOTS[i % 3]!),
    )
    expect(result.rating).toBe(RATING.hard)
    expect(result.text).toBe(
      'Put G under G7 in bars 2, 5 and 8 with your left hand, on the change.',
    )
    expect(result.misses[0]).toBe('Bar 2, G7: no root under it.')
    expect(markOf(scores[1]!, bass[1])).toBe('wrong')
    expect(markOf(scores[1]!)).toBe('good')
  })

  it('names the roots when they are what failed, though more basses were late (P13-T10)', () => {
    // twelve bars: two roots missing is under the 7 in 8 Good asks, three late is not under 3 in 4
    const a = both(
      (i) => (i > 5 ? 120 : 0),
      (i) => (i === 1 || i === 4 ? 45 : ROOTS[i % 3]!),
    )
    const b = both(() => 0)
    const twelve = <T>(x: T[], y: T[]) => [...x, ...y.slice(0, 3)]
    const symbols = twelve(SYMBOLS, SYMBOLS)
    const bass = twelve(a.bass, b.bass)
    const r = runResult(twelve(a.scores, b.scores), symbols, NAMES, 0, false, bass)
    expect(r.pass).toBe(false)
    expect(r.text).toBe('Put G under G7 in bars 2 and 5 with your left hand, on the change.')
  })

  it('counts a span with either hand wrong once, so hands failing apart rate as low', () => {
    // G7's voicing wrong in the first pass, the bass under Cmaj7 wrong in the second: two of
    // nine spans, Hard like one hand's two wrong chords, not Good
    const scores = scoreComping(
      rightHand(
        take(
          SPANS.flatMap((_, i) =>
            (i === 1 ? [62, 65, 67, 69] : VOICINGS[i % 3]!).flatMap((note): TakeEvent[] => [
              { kind: 'noteOn', note, velocity: 0.6, at: BAR * (i + 1) },
              { kind: 'noteOff', note, at: BAR * (i + 2) - 60 },
            ]),
          ),
        ),
        SPLIT,
      ),
      SPANS,
    )
    const bass = both(
      () => 0,
      (i) => (i === 5 ? 50 : ROOTS[i % 3]!),
    ).bass
    const r = runResult(scores, SYMBOLS, NAMES, 0, false, bass)
    expect(r.rating).toBe(RATING.hard)
    expect(r.pass).toBe(false)
    expect(r.attempt.wrongNotes).toBe(2)
  })

  it('times the bass with the chords', () => {
    const { result, scores, bass } = both(() => 120)
    expect(result.rating).toBe(RATING.hard)
    expect(result.text).toBe(
      'Your bass came in late on every change, about 120 ms: land each bass note right on the change.',
    )
    expect(markOf(scores[0]!, bass[0])).toBe('late')
    expect(both(() => -90).result.text).toBe(
      'Your bass came in early on every change, about 90 ms: wait for the change.',
    )
  })
})

describe('rampStep', () => {
  it('starts at 70% and climbs 5% of the groove’s tempo a pass, landing on it', () => {
    expect(rampStart(108)).toBe(76)
    const climb = [rampStart(108)]
    while (climb.at(-1)! < 108) climb.push(rampStep(108, climb.at(-1)!, true).bpm)
    expect(climb).toEqual([76, 81, 86, 92, 97, 103, 108])
    expect(rampStep(108, 103, true).text).toBe('Full tempo next: 108 BPM.')
    expect(rampStep(108, 76, true).text).toBe('Next run 81 BPM.')
    for (const tempo of [70, 80, 84, 108]) {
      let bpm = rampStart(tempo)
      for (let i = 0; i < 6; i++) bpm = rampStep(tempo, bpm, true).bpm
      expect(bpm).toBe(tempo) // seven runs from the start to the groove's tempo
    }
  })

  it('holds without a pass, and never lowers a tempo at or past the groove’s', () => {
    expect(rampStep(108, 86, false)).toEqual({
      bpm: 86,
      text: 'Stays at 86 BPM until a cleaner run.',
    })
    expect(rampStep(108, 108, true)).toEqual({ bpm: 108, text: '' })
    expect(rampStep(108, 130, true)).toEqual({ bpm: 130, text: '' })
  })

  it('rejoins its grid from a tempo moved by hand', () => {
    expect(rampStep(108, 78, true).bpm).toBe(81)
    expect(rampStep(108, 80, true).bpm).toBe(86)
    expect(rampStep(108, 107, true).bpm).toBe(108)
  })
})

// P3-T5: runs comped to a rhythm pattern, at 120 BPM after a count-in bar. Each onset the lane
// draws is struck with its chord's voicing (the push with the next chord's), accents loud.
describe('runResult with a rhythm pattern', () => {
  const BEAT = 500
  const msOf = (tick: number) => ((tick + BAR_TICKS) / PPQ) * BEAT

  function comp(
    base: Groove,
    item: string,
    rhythm: string,
    {
      skip = (_tick: number) => false,
      also = [] as number[],
      shift = (_tick: number) => 0,
      add = [] as TakeEvent[],
      hold = 100,
      hint = 0,
    }: {
      skip?: (tick: number) => boolean
      also?: number[]
      shift?: (tick: number) => number
      add?: TakeEvent[]
      hold?: number
      hint?: number
    } = {},
  ) {
    const g = runGroove(base, item)
    const spans = runSpans(g)
    const pattern = rhythmPattern(rhythmOf(rhythm)!, g.swing)
    const end = spans.at(-1)!.end
    // as the ghost shows it: a slash chord's bass just under the voicing (P8-T4)
    const voiced = runVoicings(g, VOICING.low).map((v, i) => {
      const b = spans[i]!.bass
      return b === undefined ? v : [VOICING.low - 1 - ((VOICING.low - 1 - b + 120) % 12), ...v]
    })
    // the span a tick's chord belongs to: the next one from a push ahead of its change
    const spanOf = (tick: number) => spans.findIndex((s) => tick + COMPING.pushTicks < s.end)
    const events: TakeEvent[] = []
    const strike = (tick: number, velocity: number) => {
      for (const note of voiced[spanOf(tick)]!)
        events.push(
          { kind: 'noteOn', note, velocity, at: msOf(tick) + shift(tick) },
          { kind: 'noteOff', note, at: msOf(tick) + shift(tick) + hold },
        )
    }
    for (const o of laneOnsets(pattern, -Infinity, Infinity, end, true))
      if (!skip(o.tick)) strike(o.tick, o.accent ? 0.9 : 0.5)
    for (const tick of also) strike(tick, 0.5)
    events.push(...add)
    const t: Take = {
      format: TAKE_FORMAT,
      createdAt: 1,
      grooveId: g.id,
      tonic: g.key.tonic,
      bpm: 120,
      scale: 'major',
      countIn: true,
      lengthMs: msOf(end),
      events: events.sort((a, b) => a.at - b.at),
      offsetMs: null,
      offsetLeadMs: null,
      leadMs: null,
    }
    const scores = scoreComping(t, spans, pattern)
    const names = noteNames(g.key, 'major')
    const symbols = spans.map((s) => chordSymbol(harmonyAt(g, s.start), names))
    return { scores, result: runResult(scores, symbols, names, hint), g, end, spans, voiced }
  }

  it('rates every pattern played as drawn Easy, over every groove and progression', () => {
    for (const base of GROOVES)
      for (const r of RHYTHMS)
        for (const p of PROGRESSIONS)
          for (const item of progItemsOf(p).slice(0, 2)) {
            const { scores, result } = comp(base, item, r.id)
            expect(
              scores.map((s) => markOf(s)).every((m) => m === 'good'),
              `${base.id} ${r.id} ${item}`,
            ).toBe(true)
            expect(
              scores.every((s) => s.rhythm!.missed.length === 0 && s.rhythm!.extra === 0),
            ).toBe(true)
            expect(result.text).toBe('Try it a few BPM faster.')
            expect(result.rating).toBe(RATING.easy)
          }
  })

  it('names the push when the pushes go by', () => {
    const { result } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'funk-push', {
      skip: (t) => countName(t) === 'the “and” of 4',
    })
    expect(result.text).toBe(
      'Catch the push on the “and” of 4: play the next chord there, ahead of the change.',
    )
    // a quarter of the hits missed is still Good (RUN.goodOnTime)
    expect(result.rating).toBe(RATING.good)
  })

  it('names the push, not the timing, when the chord comes on the change instead', () => {
    const { result } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'funk-push', {
      skip: (t) => countName(t) === 'the “and” of 4',
      also: runSpans(runGroove(SOUL_GROOVE, 'prog:ii-V-I:C')).map((s) => s.start),
    })
    expect(result.text).toBe(
      'Catch the push on the “and” of 4: play the next chord there, ahead of the change.',
    )
  })

  it('says how far off a hit struck just outside the tolerance was', () => {
    const late = (t: number) => (countName(t) === 'the “and” of 3' ? 60 : 0)
    const { result } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'soul-hold', { shift: late })
    expect(result.text).toBe('Catch the hit on the “and” of 3: you were about 60 ms late.')
  })

  it('names the hit missed most, with how often it went by', () => {
    // nine bars of the ii–V–I: the and of 3 goes by in each
    const { result } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'soul-hold', {
      skip: (t) => countName(t) === 'the “and” of 3',
    })
    expect(result.text).toBe('Catch the hit on the “and” of 3: it went by 9 times.')
    expect(result.rating).toBe(RATING.hard)
  })

  it('doesn’t count striking every 16th as the pattern', () => {
    const { g, end } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'soul-hold')
    const sixteenths = Array.from(
      { length: (end / PPQ) * 4 },
      (_, i) => stepTick(i % 16, g.swing) + Math.floor(i / 16) * BAR_TICKS,
    ).filter(
      (t) =>
        t % BAR_TICKS < BAR_TICKS - COMPING.pushTicks && // struck ahead of a change, they'd read as early
        countName(t) !== 'beat 1' &&
        countName(t) !== 'the “and” of 3',
    )
    const { result, scores } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'soul-hold', {
      also: sixteenths,
    })
    expect(scores.every((s) => s.rhythm!.missed.length === 0)).toBe(true)
    expect(result.text).toMatch(/^Leave the gaps: \d+ hits came between the rhythm’s\.$/)
    expect(result.rating).toBe(RATING.hard)
  })

  // P3-T12, from the user's P3-T5 check: every block a dot, yet "Hard. Leave the gaps: 1 hits…".
  it('marks a hit struck just outside the tolerance, and names it rather than the gaps', () => {
    const late = (t: number) => (countName(t) === 'the “and” of 3' && t < 4 * BAR_TICKS ? 50 : 0)
    const { result, scores } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'soul-hold', {
      shift: late,
      also: [PPQ], // and one stray hit, on beat 2 of the first bar
    })
    expect(scores.map((s) => markOf(s)).slice(0, 5)).toEqual([
      'rhythm',
      'rhythm',
      'rhythm',
      'rhythm',
      'good',
    ])
    expect(result.text).toBe('Catch the hit on the “and” of 3: you were about 50 ms late.')
    // one hit that is only between the rhythm's: singular
    const stray = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'soul-hold', { also: [PPQ] }).result
    expect(stray.text).toBe('Leave the gaps: 1 hit came between the rhythm’s.')
  })

  it('reads a note added to a chord still held as part of its hit, not an extra one', () => {
    // 80 ms after the first hit, past COMPING.chordWindowMs, while its keys are still down
    const add: TakeEvent[] = [
      { kind: 'noteOn', note: 86, velocity: 0.5, at: msOf(0) + 80 },
      { kind: 'noteOff', note: 86, at: msOf(0) + 400 },
    ]
    const { result, scores } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'soul-hold', { add, hold: 400 })
    expect(scores[0]!.rhythm!.extra).toBe(0)
    expect(scores[0]!.hits[0]!.voicing).toContain(86)
    expect(result.text).toBe('Try it a few BPM faster.')
  })

  it('says when Help on the keys held a clean run at Hard', () => {
    const { result } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', 'soul-hold', { hint: 3 })
    expect(result.rating).toBe(RATING.hard)
    expect(result.text).toBe('Help on the keys was on: try it with less help.')
  })

  it('can’t mark every block a dot and still name the timing, the rhythm or extra hits', () => {
    let seed = 7
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    let dots = 0
    let notDots = 0
    for (let trial = 0; trial < 200; trial++) {
      const r = RHYTHMS[trial % RHYTHMS.length]!
      const jitter = rand() * 70
      const offsets = new Map<number, number>()
      const shift = (t: number) => {
        if (!offsets.has(t)) offsets.set(t, (rand() * 2 - 1) * jitter)
        return offsets.get(t)!
      }
      const skip = () => rand() < 0.02
      const also = rand() < 0.2 ? [Math.floor(rand() * 8 * BAR_TICKS)] : []
      const { result, scores } = comp(SOUL_GROOVE, 'prog:ii-V-I:C', r.id, { shift, skip, also })
      // the count leads the result and agrees with the marks
      const clean = scores.filter((s) => markOf(s) === 'good').length
      const n = scores.length
      expect(result.count, `${trial} ${r.id}`).toBe(
        clean === n ? `All ${n} changes clean.` : `${clean} of ${n} changes clean.`,
      )
      expect(result.misses).toHaveLength(scores.length - clean)
      if (scores.every((s) => markOf(s) === 'good')) {
        dots++
        expect(result.rating, `${trial} ${r.id}`).toBeGreaterThanOrEqual(RATING.good)
        expect(result.text, `${trial} ${r.id}`).not.toMatch(/came in|Leave the gaps|Catch/)
      } else notDots++
    }
    expect(dots).toBeGreaterThan(10)
    expect(notDots).toBeGreaterThan(10)
  })
})

// P8-T4: the run's line names a slash chord's bass, with one hand and with two
describe('runResult over a slash chord', () => {
  const g = runGroove(SOUL_GROOVE, 'prog:slash-V:C')
  const spans = runSpans(g).slice(0, 3) // Dm7, F/G, Cmaj7
  const names = noteNames(g.key, 'major')
  const symbols = spans.map((s) => chordSymbol(harmonyAt(g, s.start), names))
  const events = (voicings: number[][]) =>
    voicings.flatMap((notes, i) =>
      notes.flatMap((note): TakeEvent[] => [
        { kind: 'noteOn', note, velocity: 0.6, at: BAR * (i + 1) },
        { kind: 'noteOff', note, at: BAR * (i + 2) - 60 },
      ]),
    )

  it('asks for the bass at the bottom when it isn’t the lowest note', () => {
    expect(symbols).toEqual(['Dm7', 'F/G', 'Cmaj7'])
    const scores = scoreComping(
      take(
        events([
          [65, 69, 72, 74],
          [65, 67, 69, 72],
          [64, 67, 71, 72],
        ]),
      ), // G above F
      spans,
    )
    expect(runResult(scores, symbols, names, 0).text).toBe(
      'Check F/G in bar 2: it needs G at the bottom.',
    )
  })

  it('with two hands, asks for the slash bass under it, not its root', () => {
    const SPLIT = 55
    const right = [
      [65, 72],
      [65, 69, 72],
      [64, 71],
    ]
    const t = take(
      events([
        [38, ...right[0]!],
        [41, ...right[1]!],
        [48, ...right[2]!],
      ]),
    )
    const bare = spans.map(({ start, end, tones }) => ({ start, end, tones }))
    const result = runResult(
      scoreComping(rightHand(t, SPLIT), bare),
      symbols,
      names,
      0,
      false,
      scoreBass(t, spans, SPLIT),
    )
    expect(result.text).toBe('Put G under F/G in bar 2 with your left hand, on the change.')
  })
})

// P10-T5: a run in a jazz shape scores each chord as that shape
describe('runs in shells and rootless', () => {
  const setup = (item: string) => {
    const g = runGroove(SOUL_GROOVE, item)
    const spans = runSpans(g).slice(0, 3)
    const names = noteNames(g.key, g.key.mode === 'major' ? 'major' : 'minor pentatonic')
    return { g, spans, names, symbols: spans.map((s) => chordSymbol(harmonyAt(g, s.start), names)) }
  }
  const events = (voicings: number[][]) =>
    voicings.flatMap((notes, i) =>
      notes.flatMap((note): TakeEvent[] => [
        { kind: 'noteOn', note, velocity: 0.6, at: BAR * (i + 1) },
        { kind: 'noteOff', note, at: BAR * (i + 2) - 60 },
      ]),
    )

  it('carries the shape from the progression to every span', () => {
    const { g, spans } = setup('prog:ii-V-I-shells:C')
    expect(g.shape).toBe('shell')
    expect(spans[0]!.shape).toEqual({
      kind: 'shell',
      root: 2,
      third: 5,
      fifth: 9,
      seventh: 0,
      ninth: 4,
    })
    expect(runSpans(runGroove(SOUL_GROOVE, 'prog:ii-V-I:C'))[0]!.shape).toBeUndefined()
  })

  it('passes shells in either order, and a close-position chord is the wrong shape with one line', () => {
    const { spans, names, symbols } = setup('prog:ii-V-I-shells:C')
    expect(symbols).toEqual(['Dm7', 'G7', 'Cmaj7'])
    // D F C, G F B (root-7th-3rd), C E B
    const shells = scoreComping(
      take(
        events([
          [50, 53, 60],
          [43, 53, 59],
          [48, 52, 59],
        ]),
      ),
      spans,
    )
    expect(shells.every((s) => s.chord?.ok)).toBe(true)
    // Dm7 played D F A C: every tone, not a shell
    const close = scoreComping(
      take(
        events([
          [50, 53, 57, 60],
          [43, 53, 59],
          [48, 52, 59],
        ]),
      ),
      spans,
    )
    expect(close[0]!.chord).toMatchObject({ ok: false, missing: [] })
    const result = runResult(close, symbols, names, 0)
    expect(result.text).toBe(
      'Play Dm7 in bar 1 as a shell: D at the bottom, then F and C, nothing else.',
    )
    expect(result.misses).toEqual(['Bar 1, Dm7: not a shell.'])
  })

  it('with two hands, a shell is the 3rd and 7th over the left hand’s root', () => {
    const { spans, names, symbols } = setup('prog:ii-V-I-shells:C')
    const SPLIT = 55
    const t = take(
      events([
        [38, 65, 72],
        [43, 65, 71],
        [36, 64, 71],
      ]),
    )
    expect(scoreComping(rightHand(t, SPLIT), spans, null, true).every((s) => s.chord?.ok)).toBe(
      true,
    )
    const close = take(
      events([
        [38, 65, 69, 72],
        [43, 65, 71],
        [36, 64, 71],
      ]),
    )
    const result = runResult(
      scoreComping(rightHand(close, SPLIT), spans, null, true),
      symbols,
      names,
      0,
      false,
      scoreBass(close, spans, SPLIT),
    )
    expect(result.text).toBe('Play Dm7 in bar 1 as a shell: F and C over D in your left hand.')
  })

  it('takes rootless A or B on any chord, and names both when neither was played', () => {
    const { spans, names, symbols } = setup('prog:ii-V-I-rootless:C')
    expect(symbols).toEqual(['Dm9', 'G9', 'Cmaj9'])
    // A, B, A: F A C E → F A B D → E G B D
    const ab = scoreComping(
      take(
        events([
          [53, 57, 60, 64],
          [53, 57, 59, 62],
          [52, 55, 59, 62],
        ]),
      ),
      spans,
    )
    expect(ab.every((s) => s.chord?.ok)).toBe(true)
    // B, A, B: C E F A → B D F A → B D E G
    const ba = scoreComping(
      take(
        events([
          [60, 64, 65, 69],
          [59, 62, 65, 69],
          [59, 62, 64, 67],
        ]),
      ),
      spans,
    )
    expect(ba.every((s) => s.chord?.ok)).toBe(true)
    // Dm9 with its root at the bottom
    const rooted = scoreComping(
      take(
        events([
          [50, 53, 57, 60, 64],
          [53, 57, 59, 62],
          [52, 55, 59, 62],
        ]),
      ),
      spans,
    )
    expect(runResult(rooted, symbols, names, 0).text).toBe(
      'Play Dm9 in bar 1 rootless: F A C E from the 3rd, or C E F A from the 7th.',
    )
  })

  it('scores the minor ii–V–i’s shapes: Dø7’s ♮9, G7♭9’s ♭9', () => {
    const { spans, symbols } = setup('prog:minor-ii-V-i-rootless:C')
    expect(symbols).toEqual(['Dm7♭5', 'G7♭9', 'Cm9'])
    // F A♭ C E, F A♭ B D (B shape of G7♭9: F A♭ B D), E♭ G B♭ D
    const s = scoreComping(
      take(
        events([
          [53, 56, 60, 64],
          [53, 56, 59, 62],
          [51, 55, 58, 62],
        ]),
      ),
      spans,
    )
    expect(s.map((x) => x.chord?.ok)).toEqual([true, true, true])
  })

  it('takes a dominant’s 13th in its 5th’s place, from the 3rd or the 7th', () => {
    const rootless = setup('prog:ii-V-I-rootless:C')
    expect(rootless.spans[1]!.shape?.thirteenth).toBe(4) // G9's E
    expect(rootless.spans[0]!.shape?.thirteenth).toBeUndefined() // Dm9 has none
    // F A C E, then G13 as B E F A and F A B E, then E G B D
    for (const g13 of [
      [59, 64, 65, 69],
      [53, 57, 59, 64],
    ])
      expect(
        scoreComping(take(events([[53, 57, 60, 64], g13, [52, 55, 59, 62]])), rootless.spans).map(
          (x) => x.chord?.ok,
        ),
      ).toEqual([true, true, true])
    // not on a minor chord: Dm9 with B (its 13th) for A is no shape
    expect(scoreComping(take(events([[53, 59, 60, 64]])), rootless.spans)[0]!.chord?.ok).toBe(false)
    // G7♭9 as B E F A♭
    const minor = setup('prog:minor-ii-V-i-rootless:C')
    expect(
      scoreComping(
        take(
          events([
            [53, 56, 60, 64],
            [59, 64, 65, 68],
          ]),
        ),
        minor.spans,
      )[1]!.chord?.ok,
    ).toBe(true)
  })
})

// P11-T3: Comp's ladder, the waiting steps between a drilled chord and the run in time.
describe('the comping ladder', () => {
  // ii–V–I in C: Dm7, G7, Cmaj7
  const [dm7, g7, cmaj7] = SPANS as [ChordSpan, ChordSpan, ChordSpan]

  it('steps from roots to in time, a shell-shaped progression without its shells step', () => {
    expect(firstStep(false)).toBe('roots')
    expect(firstStep(true)).toBe('time')
    expect(nextStep('roots', undefined)).toBe('shells')
    expect(nextStep('shells', undefined)).toBe('voicing')
    expect(nextStep('voicing', undefined)).toBe('time')
    expect(nextStep('time', undefined)).toBe(null)
    expect(stepsFor('shell')).toEqual(['roots', 'voicing', 'time'])
    expect(nextStep('roots', 'shell')).toBe('voicing')
    expect(stepsFor('rootless')).toEqual(COMP_STEPS)
  })

  it('takes a shell as the bass, 3rd and 7th, or the bass and triad with no 7th', () => {
    expect(shellOf(g7)).toEqual([7, 11, 5])
    expect(shellOf(cmaj7)).toEqual([0, 4, 11])
    const triads = runSpans(runGroove(SOUL_GROOVE, 'prog:slash-V:C'))
    // F/G: G under F A C
    expect(shellOf(triads[1]!)).toEqual([7, 5, 9, 0])
    const dim = runSpans(runGroove(SOUL_GROOVE, 'prog:passing-dim:C'))
    // C♯°7: its 7th is the ♭♭7, B♭
    expect(shellOf(dim[1]!)).toEqual([1, 4, 10])
  })

  it('has every item’s shells within its chord’s tones and bass', () => {
    for (const p of PROGRESSIONS)
      for (const item of progItemsOf(p))
        for (const s of runSpans(runGroove(SOUL_GROOVE, item)))
          for (const t of shellOf(s)) expect([...s.tones, s.bass]).toContain(t)
  })

  it('hears a root anywhere with one hand, and below the split with two', () => {
    expect(stepPlayed('roots', g7, [55], null)).toBe(true)
    expect(stepPlayed('roots', g7, [43, 62, 65], null)).toBe(true)
    expect(stepPlayed('roots', g7, [50], null)).toBe(false)
    expect(stepPlayed('roots', g7, [43], 54)).toBe(true)
    expect(stepPlayed('roots', g7, [67], 54)).toBe(false)
  })

  it('wants every tone of the shell, the root under the split with two hands', () => {
    expect(stepPlayed('shells', g7, [43, 53, 59], null)).toBe(true)
    expect(stepPlayed('shells', g7, [43, 59], null)).toBe(false)
    expect(stepPlayed('shells', g7, [43, 59, 65], 54)).toBe(true)
    expect(stepPlayed('shells', g7, [55, 59, 65], 54)).toBe(false)
  })

  it('wants the voicing a run scores: guide tones, a slash chord’s bass lowest, a shape', () => {
    expect(stepPlayed('voicing', dm7, [62, 65, 69, 72], null)).toBe(true)
    expect(stepPlayed('voicing', dm7, [65, 72], null)).toBe(true) // guide tones, as scored
    expect(stepPlayed('voicing', dm7, [62, 69], null)).toBe(false)
    expect(stepPlayed('voicing', dm7, [50, 65, 72], 54)).toBe(true)
    expect(stepPlayed('voicing', dm7, [65, 72], 54)).toBe(false) // two hands want the root
    const slash = runSpans(runGroove(SOUL_GROOVE, 'prog:slash-V:C'))[1]!
    expect(stepPlayed('voicing', slash, [55, 65, 69, 72], null)).toBe(true)
    expect(stepPlayed('voicing', slash, [65, 69, 72, 79], null)).toBe(false)
    const shell = runSpans(runGroove(SOUL_GROOVE, 'prog:ii-V-I-shells:C'))[1]!
    expect(stepPlayed('voicing', shell, [43, 53, 59], null)).toBe(true)
    expect(stepPlayed('voicing', shell, [43, 53, 59, 62], null)).toBe(false) // not the shape
  })

  it('shows shells on the keys at Shells, but a triad progression’s own voicing', () => {
    expect(stepShape(GROOVE, 'shells')).toBe('shell')
    expect(stepShape(GROOVE, 'voicing')).toBe(undefined)
    const rootless = runGroove(SOUL_GROOVE, 'prog:ii-V-I-rootless:C')
    expect(stepShape(rootless, 'shells')).toBe('shell')
    expect(stepShape(rootless, 'time')).toBe('rootless')
    expect(stepShape(runGroove(SOUL_GROOVE, 'prog:slash-V:C'), 'shells')).toBe(undefined)
  })

  it('waits on each chord’s last beat', () => {
    expect(SPANS.map(holdTick).slice(0, 2)).toEqual([3 * PPQ, 7 * PPQ])
  })

  it('offers the next step after a clean pass', () => {
    const r = ladderResult(
      'roots',
      SPANS.map(() => false),
      SPANS,
      SYMBOLS,
      NAMES,
      undefined,
    )
    expect(r).toEqual({
      count: 'All 9 chords, no waiting.',
      text: 'Next step: shells, the root with its 3rd and 7th.',
      next: 'shells',
    })
    expect(
      ladderResult(
        'voicing',
        SPANS.map(() => false),
        SPANS,
        SYMBOLS,
        NAMES,
        undefined,
      ).text,
    ).toBe('Next step: in time, on the tempo ramp.')
  })

  it('names the chord it waited on most, and what to play there', () => {
    const waits = SPANS.map((_, i) => i % 3 === 1 || i === 0)
    const at = (step: CompStep) => ladderResult(step, waits, SPANS, SYMBOLS, NAMES, undefined)
    expect(at('roots')).toEqual({
      count: '5 of 9 chords with no wait.',
      text: 'The backing waited most on G7: play its root, G, on the change.',
      next: null,
    })
    expect(at('shells').text).toBe(
      'The backing waited most on G7: play its shell, G, B and F, on the change.',
    )
    expect(at('voicing').text).toBe(
      'The backing waited most on G7: play it with B and F on the change.',
    )
  })
})

describe('Hear it (P12-T4)', () => {
  const BEAT = 500
  const SPLIT = 55
  /** Hear it's events as a take: what a learner playing them exactly would have played. */
  function heard(g: Groove, events: ReturnType<typeof hearEvents>): Take {
    const msOf = (tick: number) => ((tick + BAR_TICKS) / PPQ) * BEAT
    return {
      format: TAKE_FORMAT,
      createdAt: 1,
      grooveId: g.id,
      tonic: g.key.tonic,
      bpm: 120,
      scale: 'major',
      countIn: true,
      lengthMs: msOf(runSpans(g).at(-1)!.end),
      events: events.map((e): TakeEvent =>
        e.kind === 'on'
          ? { kind: 'noteOn', note: e.note, velocity: e.velocity, at: msOf(e.tick) }
          : { kind: 'noteOff', note: e.note, at: msOf(e.tick) },
      ),
      offsetMs: null,
      offsetLeadMs: null,
      leadMs: null,
    }
  }
  const bases = [SOUL_GROOVE, ELECTRO_FUNK_VAMP, GROOVES.find((g) => g.swingUnit === 8)!]

  it('plays a run that scores right on every change: every rhythm, progression and hand', () => {
    for (const base of bases)
      for (const r of [null, ...RHYTHMS])
        for (const p of PROGRESSIONS)
          for (const split of [null, SPLIT]) {
            const g = runGroove(base, progItemsOf(p)[0]!)
            const spans = runSpans(g)
            const low = ghostLow(split, 96)
            const events = hearEvents(g, 'time', r, split, low, 36)
            const take = heard(g, events)
            const pattern = r && rhythmPattern(r, g.swing, g.swingUnit)
            const voicing = split === null ? take : rightHand(take, split)
            const scores = scoreComping(voicing, spans, pattern, split !== null)
            const bass = split === null ? undefined : scoreBass(take, spans, split)
            const marks = scores.map((s, i) => markOf(s, bass?.[i]))
            expect(
              marks.every((m) => m === 'good'),
              `${base.id} ${r?.id} ${p.id} ${split}`,
            ).toBe(true)
            expect(events.every((e) => e.id.startsWith('hear:') && e.part === 'chords')).toBe(true)
            // every note it starts it ends, by the run's end
            const ons = events.filter((e) => e.kind === 'on').map((e) => e.id)
            const offs = events.filter((e) => e.kind === 'off')
            expect(offs.map((e) => e.id).sort()).toEqual(ons.sort())
            expect(Math.max(...offs.map((e) => e.tick))).toBeLessThanOrEqual(spans.at(-1)!.end)
          }
  })

  it('plays what each waiting step asks for, the keys’ chord at that step', () => {
    for (const p of PROGRESSIONS)
      for (const step of stepsFor(p.voicing).filter((s) => s !== 'time'))
        for (const split of [null, SPLIT]) {
          const g = runGroove(SOUL_GROOVE, progItemsOf(p)[0]!)
          const events = hearEvents(g, step, rhythmOf('funk-push'), split, ghostLow(split, 96), 36)
          runSpans(g).forEach((s, i) => {
            // some strike from half a beat before the change sounds the chord, as stepPlayed reads keys
            const ticks = events
              .filter((e) => e.kind === 'on' && e.tick >= s.start - PPQ / 2 && e.tick < s.end)
              .map((e) => e.tick)
            const sounding = (t: number) =>
              events
                .filter(
                  (e) =>
                    e.kind === 'on' &&
                    e.tick <= t &&
                    events.some((o) => o.kind === 'off' && o.id === e.id && o.tick > t),
                )
                .map((e) => e.note)
            expect(
              ticks.some((t) => stepPlayed(step, s, sounding(t), split)),
              `${p.id} ${step} ${split} span ${i}`,
            ).toBe(true)
          })
          // Roots with one hand plays the root alone
          if (step === 'roots' && split === null)
            expect(
              events.every(
                (e) =>
                  e.kind !== 'on' ||
                  events.filter((o) => o.kind === 'on' && o.tick === e.tick).length === 1,
              ),
            ).toBe(true)
        }
  })

  it('shows the ghost’s bass with two hands, a slash chord or Roots, and gives a shell’s root to the left hand', () => {
    const v = [48, 52, 59] // C E B
    expect(ghostChord(v, 0, undefined, 'time', undefined, null, 53, 36)).toEqual({
      hand: v,
      bass: null,
    })
    expect(ghostChord(v, 0, undefined, 'time', 'shell', 55, 55, 36)).toEqual({
      hand: [52, 59],
      bass: 48,
    })
    expect(ghostChord(v, 0, 7, 'time', undefined, null, 53, 36)).toEqual({ hand: v, bass: 43 })
    expect(ghostChord(v, 0, undefined, 'roots', undefined, null, 53, 36)).toEqual({
      hand: [],
      bass: 48,
    })
    // none under the lowest key
    expect(ghostChord(v, 0, undefined, 'time', undefined, 36, 53, 36)).toEqual({
      hand: v,
      bass: null,
    })
    expect(ghostLow(null, 96)).toBe(VOICING.low)
    expect(ghostLow(84, 96)).toBe(96 - VOICING.span)
  })
})

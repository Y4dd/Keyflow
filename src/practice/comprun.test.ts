import { describe, expect, it } from 'vitest'
import { scoreComping, spansOf } from '../analysis/comping.ts'
import { TAKE_FORMAT, type Take, type TakeEvent } from '../analysis/take.ts'
import { BEATS_PER_BAR, harmonyAt, PPQ } from '../grooves/groove.ts'
import { ELECTRO_FUNK_VAMP, SOUL_GROOVE } from '../grooves/library.ts'
import { PROGRESSIONS, progItem, progItemsOf } from '../music/progressions.ts'
import { chordSymbol, noteNames } from '../music/spelling.ts'
import { markOf, RUN, runGroove, runResult, runSpans } from './comprun.ts'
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
  it('rates a clean, smooth run Easy, and asks for less help when help was on', () => {
    const r = resultOf(run(() => 0))
    expect(r.rating).toBe(RATING.easy)
    expect(r.text).toBe('Clean run. Try it a few BPM faster.')
    expect(r.attempt).toEqual({ ms: 0, hintLevel: 0, wrongNotes: 0 })
    const helped = resultOf(
      run(() => 0),
      2,
    )
    expect(helped.rating).toBe(RATING.hard)
    expect(helped.text).toBe('Clean run. Try it with less help on the keys.')
    expect(helped.attempt.hintLevel).toBe(2)
  })

  it('suggests landing on the change when every chord is late, and rates it Hard', () => {
    const r = resultOf(run(() => 120))
    expect(r.rating).toBe(RATING.hard)
    expect(r.text).toBe('You came in late, about 120 ms: land each chord right on the change.')
    expect(r.attempt.ms).toBe(120)
    expect(resultOf(run(() => -90)).text).toBe(
      'You came in early, about 90 ms: wait for the change.',
    )
  })

  it('names the commoner side, by its own mean, when chords are both early and late', () => {
    const offsets = [-90, 90, -90, 0, 0, 0, -90, 90, 0]
    expect(resultOf(run((i) => offsets[i]!)).text).toBe(
      'You came in early, about 90 ms: wait for the change.',
    )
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
    expect(r.text).toBe('Check G7: it needs B.')
    expect(r.rating).toBe(RATING.hard)
    expect(r.attempt.wrongNotes).toBe(3)
    expect(markOf(scores[1]!)).toBe('wrong')
    expect(markOf(scores[0]!)).toBe('good')
  })

  it('says to play every change when chords went by, and rates a mostly empty run Again', () => {
    const r = resultOf(run((i) => (i < 3 ? 0 : null)))
    expect(r.rating).toBe(RATING.again)
    expect(r.text).toBe('Play Dm7 too: it went by with no chord.')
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
    expect(r.text).toBe('Move less from G7 to Cmaj7: keep the shared notes and step the rest.')
    expect(r.rating).toBe(RATING.good)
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
    expect(r.text).toBe('Move less from Dm7 to G7: keep the shared notes and step the rest.')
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
})

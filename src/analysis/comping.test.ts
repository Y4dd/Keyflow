import { describe, expect, it } from 'vitest'
import { PPQ } from '../grooves/groove.ts'
import {
  COMPING,
  checkVoicing,
  compHits,
  requiredTones,
  scoreComping,
  spansOf,
  type RhythmPattern,
} from './comping.ts'
import { TAKE_FORMAT, type Take, type TakeEvent } from './take.ts'

// A ii–V–I in C, a bar each; at 120 BPM a beat is 500 ms and a bar 2000 ms.
const BAR = 2000
const SPANS = spansOf(
  [
    { rn: 'ii7', beats: 4 },
    { rn: 'V7', beats: 4 },
    { rn: 'Imaj7', beats: 4 },
  ],
  0,
  12 * PPQ,
)
// Close voicings that move by a step or less: D F A C → D F G B → C E G B.
const DM7 = [62, 65, 69, 72]
const G7 = [62, 65, 67, 71]
const CMAJ7 = [60, 64, 67, 71]

function take(events: TakeEvent[], extra: Partial<Take> = {}): Take {
  return {
    format: TAKE_FORMAT,
    createdAt: 1,
    grooveId: 'test',
    tonic: 0,
    bpm: 120,
    scale: 'major',
    countIn: false,
    lengthMs: 3 * BAR,
    events: events.sort((a, b) => a.at - b.at),
    offsetMs: null,
    offsetLeadMs: null,
    leadMs: null,
    ...extra,
  }
}

/** Presses `notes` together at `start` ms for `length` ms. */
const hit = (notes: number[], start: number, length = BAR - 100, velocity = 0.6): TakeEvent[] =>
  notes.flatMap((note): TakeEvent[] => [
    { kind: 'noteOn', note, velocity, at: start },
    { kind: 'noteOff', note, at: start + length },
  ])

const good = (shift = 0) => [
  ...hit(DM7, 0 + shift),
  ...hit(G7, BAR + shift),
  ...hit(CMAJ7, 2 * BAR + shift),
]

describe('spansOf', () => {
  it('loops the progression to the end, a span per step', () => {
    const spans = spansOf(
      [
        { rn: 'i7', beats: 8 },
        { rn: 'IV7', beats: 8 },
      ],
      2,
      32 * PPQ,
    )
    expect(spans.map((s) => [s.start / PPQ, s.end / PPQ])).toEqual([
      [0, 8],
      [8, 16],
      [16, 24],
      [24, 32],
    ])
    expect(spans[1]!.tones).toEqual([7, 11, 2, 5]) // G7 in D minor
  })
})

describe('checkVoicing', () => {
  it('requires a 7th chord’s 3rd and 7th, not its root or perfect 5th', () => {
    expect(requiredTones([2, 5, 9, 0])).toEqual([5, 0]) // Dm7: F and C
    expect(requiredTones([11, 2, 5, 9])).toEqual([2, 5, 9]) // Bm7♭5 keeps its ♭5
    expect(requiredTones([0, 4, 7])).toEqual([0, 4, 7]) // a triad needs all three
    expect(requiredTones([2, 5, 9, 0, 4])).toEqual([5, 0]) // Dm9: the 9th is optional
    expect(requiredTones([7, 0, 2, 5])).toEqual([0, 5]) // G7sus4: the 4th stands in for the 3rd
  })

  it('passes an m7 voicing over an m9 chord', () => {
    expect(checkVoicing(DM7, [2, 5, 9, 0, 4]).ok).toBe(true)
  })

  it('passes guide tones and a rootless voicing with a 9th, and lists the extra', () => {
    expect(checkVoicing([65, 72], [2, 5, 9, 0])).toEqual({ ok: true, missing: [], extra: [] })
    expect(checkVoicing([65, 69, 72, 76], [2, 5, 9, 0])).toEqual({
      ok: true,
      missing: [],
      extra: [4],
    })
  })

  it('fails a voicing missing a required tone, and nothing played', () => {
    expect(checkVoicing(DM7, [7, 11, 2, 5])).toEqual({ ok: false, missing: [11], extra: [0, 9] })
    expect(checkVoicing([], [0, 4, 7]).ok).toBe(false)
  })
})

describe('scoreComping', () => {
  it('scores a good run: right chords, on time, smooth', () => {
    const s = scoreComping(take(good()), SPANS)
    expect(s.map((x) => x.chord?.ok)).toEqual([true, true, true])
    expect(s.map((x) => x.timing?.verdict)).toEqual(['onTime', 'onTime', 'onTime'])
    expect(s.map((x) => x.leap)).toEqual([
      null,
      { semitones: 3, big: false },
      { semitones: 3, big: false },
    ])
    expect(s.every((x) => x.rhythm === null && x.dynamics.wrongAccents === null)).toBe(true)
  })

  it('says late, with the offset, past the tolerance', () => {
    const s = scoreComping(take(good(80)), SPANS)
    expect(s.map((x) => x.timing?.verdict)).toEqual(['late', 'late', 'late'])
    expect(s[1]!.timing!.offsetMs).toBeCloseTo(80)
    // within the tolerance is on time
    expect(scoreComping(take(good(30)), SPANS)[1]!.timing!.verdict).toBe('onTime')
  })

  it('takes the calibration offset off before judging', () => {
    const s = scoreComping(take(good(80), { offsetMs: 80 }), SPANS)
    expect(s.map((x) => x.timing?.verdict)).toEqual(['onTime', 'onTime', 'onTime'])
  })

  it('gives a slightly early hit on a change to the new chord, as early', () => {
    const s = scoreComping(
      take([...hit(DM7, 0), ...hit(G7, BAR - 80), ...hit(CMAJ7, 2 * BAR)]),
      SPANS,
    )
    expect(s[1]!.hits).toHaveLength(1)
    expect(s[1]!.chord!.ok).toBe(true)
    expect(s[1]!.timing!.verdict).toBe('early')
    expect(s[1]!.timing!.offsetMs).toBeCloseTo(-80)
  })

  it('marks a wrong chord with what is missing', () => {
    // Dm7 held over the G7 bar: no B.
    const s = scoreComping(take([...hit(DM7, 0), ...hit(DM7, BAR), ...hit(CMAJ7, 2 * BAR)]), SPANS)
    expect(s[1]!.chord).toEqual({ ok: false, missing: [11], extra: [0, 9] })
    expect(s[0]!.chord!.ok).toBe(true)
  })

  it('marks the old chord a hair early on the change as the wrong chord, not as nothing', () => {
    const s = scoreComping(take([...hit(DM7, 0, 1500), ...hit(DM7, BAR - 20)]), SPANS)
    expect(s[1]!.chord).toEqual({ ok: false, missing: [11], extra: [0, 9] })
    expect(s[0]!.hits).toHaveLength(1)
  })

  it('drops a push into the run’s end (the loop’s next chord)', () => {
    const s = scoreComping(
      take([
        ...hit(DM7, 0),
        ...hit(G7, BAR),
        ...hit(CMAJ7, 2 * BAR, 1500),
        ...hit(DM7, 3 * BAR - 250, 200),
      ]),
      SPANS,
    )
    expect(s[2]!.hits).toHaveLength(1)
    expect(s[2]!.chord!.ok).toBe(true)
  })

  it('passes a rootless voicing', () => {
    // F A C E over Dm7, F A B E over G7 (the 13th extra), E G B D over Cmaj7 (the 9th extra).
    const s = scoreComping(
      take([
        ...hit([65, 69, 72, 76], 0),
        ...hit([65, 69, 71, 76], BAR),
        ...hit([64, 67, 71, 74], 2 * BAR),
      ]),
      SPANS,
    )
    expect(s.map((x) => x.chord?.ok)).toEqual([true, true, true])
    expect(s[1]!.chord!.extra).toEqual([4, 9]) // E, and A (the 9th)
  })

  it('flags big leaps from the largest single voice', () => {
    // Root position each time: D F A C → G B D F → C E G B.
    const s = scoreComping(
      take([
        ...hit([62, 65, 69, 72], 0),
        ...hit([67, 71, 74, 77], BAR),
        ...hit([60, 64, 67, 71], 2 * BAR),
      ]),
      SPANS,
    )
    expect(s[1]!.leap).toEqual({ semitones: 21, big: true })
    expect(s[2]!.leap!.big).toBe(true)
  })

  it('counts four voices each stepping by two as smooth', () => {
    const s = scoreComping(
      take([...hit([62, 65, 69, 72], 0), ...hit([60, 63, 67, 70], BAR)]),
      SPANS,
    )
    expect(s[1]!.leap).toEqual({ semitones: 8, big: false })
  })

  it('takes common tones held across the change as part of the voicing', () => {
    // D and F held from the Dm7 through the G7 bar; A C released and G B struck at the change.
    const s = scoreComping(
      take([...hit([62, 65], 0, 2 * BAR - 100), ...hit([69, 72], 0, BAR), ...hit([67, 71], BAR)]),
      SPANS,
    )
    expect(s[1]!.hits[0]!.voicing).toEqual(G7)
    expect(s[1]!.chord!.ok).toBe(true)
    expect(s[1]!.leap).toEqual({ semitones: 3, big: false })
  })

  it('ignores legato overlap from the old chord, but not a key held on', () => {
    const overlap = take([
      ...hit(DM7, 0, BAR + 40),
      ...hit(
        G7.map((n) => n + 12),
        BAR,
      ),
    ])
    expect(scoreComping(overlap, SPANS)[1]!.chord!.extra).toEqual([])
    const heldOn = take([
      ...hit(DM7, 0, BAR + 400),
      ...hit(
        G7.map((n) => n + 12),
        BAR,
      ),
    ])
    expect(scoreComping(heldOn, SPANS)[1]!.chord!.extra).toEqual([0, 9])
  })

  it('keeps a restrike of the old chord on the and of 4 in the old span, a push in the new', () => {
    const restrike = take([...hit(DM7, 0, 1000), ...hit(DM7, BAR - 250, 200), ...hit(G7, BAR)])
    const r = scoreComping(restrike, SPANS)
    expect(r[0]!.hits).toHaveLength(2)
    expect(r[0]!.chord!.ok).toBe(true)
    expect(r[1]!.timing!.verdict).toBe('onTime')

    const push = take([...hit(DM7, 0, 1600), ...hit(G7, BAR - 250, BAR)])
    const p = scoreComping(push, SPANS)
    expect(p[0]!.hits).toHaveLength(1)
    expect(p[1]!.chord!.ok).toBe(true)
    expect(p[1]!.timing!.verdict).toBe('early') // no pattern: the change was the expected hit
  })

  it('groups a rolled chord into one hit, timed from its first press', () => {
    const rolled = DM7.flatMap((n, i) => hit([n], i * 15))
    const hits = compHits(take(rolled))
    expect(hits).toHaveLength(1)
    expect(hits[0]!.voicing).toEqual(DM7)
    expect(hits[0]!.tick).toBe(0)
  })

  it('ignores hits in the count-in and after the run', () => {
    // the count-in is the take's first bar
    const s = scoreComping(
      take([...hit(DM7, 0, 500), ...hit(DM7, 1000, 500)], { countIn: true }),
      SPANS,
    )
    expect(s.map((x) => x.hits.length)).toEqual([0, 0, 0])
    expect(scoreComping(take(hit(CMAJ7, 3 * BAR + 100)), SPANS).every((x) => !x.hits.length)).toBe(
      true,
    )
  })

  it('counts keys with no release yet as down in a run scored mid-way', () => {
    // D and F held across the change, cut just after the G7 hit.
    const full = take([
      ...hit([62, 65], 0, 2 * BAR - 100),
      ...hit([69, 72], 0, BAR),
      ...hit([67, 71], BAR),
    ])
    const prefix = take(
      full.events.filter((e) => e.at <= BAR + 40),
      { lengthMs: BAR + 40 },
    )
    expect(scoreComping(prefix, SPANS)[1]!.hits[0]!.voicing).toEqual(G7)
  })

  it('gives a span its final score once the take is past its end by the settle time', () => {
    // A push 60 ms early with the Dm7 released legato just after the change: until that release,
    // the Dm7 still sounds down and the push reads as part of the old chord.
    const full = take([...hit(DM7, 0, BAR + 10), ...hit(G7, BAR - 60)])
    const at = (cut: number) =>
      scoreComping(
        take(
          full.events.filter((e) => e.at <= cut),
          { lengthMs: cut },
        ),
        SPANS,
      )[0]
    const whole = scoreComping(full, SPANS)[0]
    expect(whole!.hits).toHaveLength(1)
    expect(at(BAR)).not.toEqual(whole)
    expect(at(BAR + COMPING.chordWindowMs + COMPING.legatoMs)).toEqual(whole)
  })

  describe('with a rhythm pattern', () => {
    // A bar: an accent on 1, a ghost on the and of 2, and an accented push on the and of 4.
    const PATTERN: RhythmPattern = {
      length: 4 * PPQ,
      onsets: [
        { tick: 0, accent: true },
        { tick: 1.5 * PPQ, accent: false },
        { tick: 3.5 * PPQ, accent: true },
      ],
    }
    // Each bar's push is the next chord, an eighth early, then restruck on 1.
    const run = (ghost = 0.3) =>
      take([
        ...hit(DM7, 0, 200, 0.9),
        ...hit(DM7, 750, 200, ghost),
        ...hit(G7, BAR - 250, 200, 0.9),
        ...hit(G7, BAR, 200, 0.9),
        ...hit(G7, BAR + 750, 200, ghost),
        ...hit(CMAJ7, 2 * BAR - 250, 200, 0.9),
        ...hit(CMAJ7, 2 * BAR, 200, 0.9),
        ...hit(CMAJ7, 2 * BAR + 750, 200, ghost),
      ])

    it('matches hits to onsets, the push to the next chord', () => {
      const s = scoreComping(run(), SPANS, PATTERN)
      // ii's own push belongs to V, so ii has 2 onsets and V 3; the last push, into the run's
      // end, is dropped, so I has 3 too. With no count-in there is no pickup before ii.
      expect(s.map((x) => x.rhythm)).toEqual([
        { expected: 2, matched: 2, extra: 0, missed: [] },
        { expected: 3, matched: 3, extra: 0, missed: [] },
        { expected: 3, matched: 3, extra: 0, missed: [] },
      ])
      expect(s.map((x) => x.chord?.ok)).toEqual([true, true, true])
      expect(s[1]!.timing).toEqual({ offsetMs: 0, verdict: 'onTime' }) // the push, on its onset
      expect(s.map((x) => x.dynamics)).toEqual([
        { accents: 1, ghosts: 1, wrongAccents: 0 },
        { accents: 2, ghosts: 1, wrongAccents: 0 },
        { accents: 2, ghosts: 1, wrongAccents: 0 },
      ])
    })

    it('counts a hit off the pattern as extra, and accents played flat', () => {
      const s = scoreComping(
        take([...hit(DM7, 0, 300, 0.5), ...hit(DM7, 500, 200), ...hit(DM7, 750, 200, 0.3)]),
        SPANS,
        PATTERN,
      )
      expect(s[0]!.rhythm).toEqual({ expected: 2, matched: 2, extra: 1, missed: [] })
      expect(s[0]!.dynamics.wrongAccents).toBe(1)
    })

    it('expects the pickup push into the first bar after a count-in', () => {
      // The count-in is the take's first bar, so the groove starts at 2000 ms.
      const s = scoreComping(
        take(
          [
            ...hit(DM7, BAR - 250, 200, 0.9),
            ...hit(DM7, BAR, 200, 0.9),
            ...hit(DM7, BAR + 750, 200, 0.3),
          ],
          { countIn: true },
        ),
        SPANS,
        PATTERN,
      )
      expect(s[0]!.rhythm).toEqual({ expected: 3, matched: 3, extra: 0, missed: [] })
      expect(s[0]!.timing!.verdict).toBe('onTime')
    })

    it('counts a ghost played as an accent as a wrong accent', () => {
      expect(scoreComping(run(COMPING.accentFrom), SPANS, PATTERN)[0]!.dynamics).toEqual({
        accents: 2,
        ghosts: 0,
        wrongAccents: 1,
      })
    })
  })
})

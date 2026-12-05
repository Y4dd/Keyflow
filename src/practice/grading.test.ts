import { describe, expect, it } from 'vitest'
import { drillOf } from './drills.ts'
import { GRADING, hintDelays, hintsFor, rate, RATING, targetOf, type Graded } from './grading.ts'

const target = { ms: 3000, easyMs: 1500 }
const right = (ms: number, more: Partial<Graded> = {}): Graded => ({
  done: true,
  ms,
  hintLevel: 0,
  wrongNotes: 0,
  ...more,
})

describe('rate', () => {
  it.each([
    ['gave up', { done: false, ms: null, hintLevel: 0, wrongNotes: 0 }, RATING.again],
    [
      'gave up after the ladder',
      { done: false, ms: null, hintLevel: 3, wrongNotes: 4 },
      RATING.again,
    ],
    ['needed the answer (step 3)', right(1000, { hintLevel: 3 }), RATING.again],
    ['needed the anchor', right(1000, { hintLevel: 1 }), RATING.hard],
    ['needed the method', right(1000, { hintLevel: 2 }), RATING.hard],
    ['slower than the target', right(3001), RATING.hard],
    ['at the target', right(3000), RATING.good],
    ['quick, with a wrong note', right(1000, { wrongNotes: 1 }), RATING.good],
    ['at half the target', right(1500), RATING.good],
    ['under half the target, clean', right(1499), RATING.easy],
  ] as const)('%s', (_, attempt, rating) => {
    expect(rate(attempt, target)).toBe(rating)
  })
})

describe('targetOf', () => {
  it('times notes, triads and 7th chords from config', () => {
    expect(targetOf(drillOf('geo:F#')).ms).toBe(GRADING.targetMs.note)
    expect(targetOf(drillOf('chord:E:min:root')).ms).toBe(GRADING.targetMs.triad)
    expect(targetOf(drillOf('chord:E:min:any', { build: true })).ms).toBe(GRADING.targetMs.triad)
    expect(targetOf(drillOf('rn:G:major:V7')).ms).toBe(GRADING.targetMs.seventh)
    // P4-T17: two triads, the major then the minor
    expect(targetOf(drillOf('chord:D:min:contrast')).ms).toBe(2 * GRADING.targetMs.triad)
    expect(targetOf(drillOf('chord:F:m7:inv3'))).toEqual({
      ms: GRADING.targetMs.seventh,
      easyMs: GRADING.targetMs.seventh / 2,
    })
  })

  it('times a scale as the run at its tempo plus the time to start, and Easy is reachable', () => {
    // 6 notes at 120 BPM: 5 gaps of 500 ms
    const t = targetOf(drillOf('scale:A:minPent:asc1', { bpm: 120 }))
    expect(t).toEqual({ ms: GRADING.scaleReactMs + 2500, easyMs: GRADING.scaleReactMs / 2 + 2500 })
    // started half a second after the prompt, played exactly in time
    expect(rate(right(500 + 2500), t)).toBe(RATING.easy)
  })
})

describe('hintDelays', () => {
  const pacing = GRADING.pacing.steady

  it('waits longer for the first hint as stability grows, up to the cap', () => {
    const firsts = [0, 1, 3, 7, 30, 365, 10000].map((s) => hintDelays(s, pacing, 3)[0]!)
    expect(firsts[0]).toBe(pacing.firstMs)
    for (let i = 1; i < firsts.length; i++) expect(firsts[i]).toBeGreaterThanOrEqual(firsts[i - 1]!)
    expect(firsts[3]).toBeGreaterThan(firsts[1]!)
    expect(firsts.at(-1)).toBe(pacing.maxFirstMs)
  })

  it('spaces the later steps evenly', () => {
    expect(hintDelays(0, pacing, 3).slice(1)).toEqual([pacing.stepMs, pacing.stepMs])
    expect(hintDelays(0, pacing, 2)).toHaveLength(2)
  })

  it('is slower in each profile than the one before', () => {
    const { quick, steady, patient } = GRADING.pacing
    for (const s of [0, 7])
      expect(hintDelays(s, quick, 1)[0]).toBeLessThan(hintDelays(s, steady, 1)[0]!)
    expect(hintDelays(0, steady, 1)[0]).toBeLessThan(hintDelays(0, patient, 1)[0]!)
  })
})

describe('hintsFor', () => {
  it('a contrast drill’s answer says how the major becomes it (P4-T17)', () => {
    const ladder = hintsFor(drillOf('chord:D:min:contrast'))
    expect(ladder[1]!.say).toBe(
      'From D: +4, +3 half-steps is D major. Then the middle note (the 3rd) one key down.',
    )
    const answer = ladder.at(-1)!
    expect(answer.say).toBe(
      'This is D minor: D major with the middle note (the 3rd) one key down. Play D major, then this, then once more on your own.',
    )
    expect(answer.keys.map((k) => k.label)).toEqual(['D', 'F', 'A'])
  })

  const keys = (item: string, level: number, opts = {}) =>
    hintsFor(drillOf(item, opts)).find((h) => h.level === level)?.keys

  it('climbs anchor, method, answer', () => {
    const ladder = hintsFor(drillOf('chord:D:min:root'))
    expect(ladder.map((h) => h.level)).toEqual([1, 2, 3])
    expect(ladder[0]!.say).toBe('Start from D.')
    expect(ladder[1]!.say).toBe('From D: root, +3 half-steps, +4 half-steps. On the ruler: 3, 7.')
    // step 2 lights only the anchor; the ruler counts the keys above it (review D7)
    expect(ladder[1]!.keys).toEqual([{ note: 62, label: 'D', degree: 'R' }])
    expect(ladder[1]!.ruler).toEqual({ from: 62, n: 12 })
    expect(ladder[2]!.keys.map((k) => k.label)).toEqual(['D', 'F', 'A'])
  })

  it('anchors a voicing without its root on the root below it (P3-T3)', () => {
    const ladder = hintsFor(drillOf('chord:D:m7:guide'))
    expect(ladder[0]!.keys).toEqual([{ note: 50, label: 'D', degree: 'R' }]) // under F3 C4
    expect(ladder[1]!.say).toBe('From D: root, +3 half-steps, +7 half-steps. On the ruler: 3, 10.')
    expect(ladder[1]!.ruler).toEqual({ from: 50, n: 12 })
    expect(ladder[2]!.keys.map((k) => k.label)).toEqual(['F', 'C'])
    expect(ladder[2]!.say).toBe('This is Dm7 guide tones. Play it, then once more on your own.')
    // a rootless 9th reaches past the octave, so the ruler runs one key past it
    expect(hintsFor(drillOf('chord:D:m9:rootless'))[1]!.ruler).toEqual({ from: 50, n: 15 })
  })

  it('starts Build it at the method', () => {
    expect(hintsFor(drillOf('chord:D:min:any', { build: true })).map((h) => h.level)).toEqual([
      2, 3,
    ])
  })

  it('shows an inversion’s shape at step 3, bass first', () => {
    expect(keys('chord:F:m7:inv1', 3)).toEqual([
      { note: 56, label: 'A♭', degree: '3' },
      { note: 60, label: 'C', degree: '5' },
      { note: 63, label: 'E♭', degree: '7' },
      { note: 65, label: 'F', degree: 'R' },
    ])
  })

  it.each([
    ['chord:C:maj:inv1', 52, 'E', 'From the bass, E: +3, +5 half-steps. On the ruler: 3, 8.'],
    ['chord:C:maj:inv2', 55, 'G', 'From the bass, G: +5, +4 half-steps. On the ruler: 5, 9.'],
    [
      'chord:F:m7:inv3',
      63,
      'E♭',
      'From the bass, E♭: +2, +3, +4 half-steps. On the ruler: 2, 5, 9.',
    ],
  ])('anchors an inversion’s ruler on its bass: %s', (item, bass, label, say) => {
    const h = hintsFor(drillOf(item))
    expect(h[0]!.keys).toEqual([expect.objectContaining({ note: bass, label })])
    expect(h[1]!.keys).toEqual([expect.objectContaining({ note: bass, label })])
    expect(h[1]!.ruler).toEqual({ from: bass, n: 12 })
    expect(h[1]!.say).toBe(say)
  })

  it('keeps root position’s ruler on the root', () => {
    expect(hintsFor(drillOf('chord:C:maj:root'))[1]!.ruler).toEqual({ from: 60, n: 12 })
  })

  it('never lights the answer before step 3 in Find the note', () => {
    for (const n of ['C', 'F#', 'Bb', 'E']) {
      const d = drillOf(`geo:${n}`)
      const early = hintsFor(d).filter((h) => h.level < 3)
      expect(early.flatMap((h) => h.keys.map((k) => k.note % 12))).not.toContain(
        d.kind === 'note' ? d.pc : -1,
      )
    }
    expect(hintsFor(drillOf('geo:F#'))[1]!.say).toBe('F♯ is 6 half-steps above C.')
    expect(hintsFor(drillOf('geo:C'))[1]!.say).toBe('C is 7 half-steps above F.')
  })

  it('gives the same step 2 ruler whatever the answer on one anchor', () => {
    const step2 = (item: string) => hintsFor(drillOf(item)).find((h) => h.level === 2)!
    for (const [a, b] of [
      ['geo:D', 'geo:B'],
      ['chord:D:min:root', 'chord:D:maj:root'],
      ['chord:D:m7:root', 'chord:D:maj7:root'],
    ] as const) {
      expect(step2(a).keys).toEqual(step2(b).keys)
      expect(step2(a).ruler).toEqual(step2(b).ruler)
    }
    expect(step2('geo:F#').ruler).toEqual({ from: 60, n: 12 })
    expect(step2('geo:C').ruler).toEqual({ from: 65, n: 12 })
  })

  it('runs the ruler past a 9th, never ending on its top tone', () => {
    const d = drillOf('chord:C:maj9:root')
    const h = hintsFor(d).find((x) => x.level === 2)!
    const top = d.kind === 'chord' ? Math.max(...d.answer) - h.ruler!.from : 0
    expect(top).toBeGreaterThan(12)
    expect(h.ruler!.n).toBeGreaterThan(top)
  })

  it('anchors chord in key on the tonic, not the chord’s root', () => {
    const ladder = hintsFor(drillOf('rn:G:major:vi'))
    expect(ladder[0]).toEqual({
      level: 1,
      say: 'Count up the G major scale from G.',
      keys: [{ note: 43, label: 'G' }],
    })
    expect(ladder[1]!.say).toBe(
      'It’s built on E: root, +3 half-steps, +4 half-steps. On the ruler: 3, 7.',
    )
    expect(hintsFor(drillOf('rn:A:minor:bVII'))[0]!.say).toBe('Count up the A minor scale from A.')
    // the tonic is Em's 3rd, and colouring it so would answer the riddle (P4-T7)
    expect(ladder[0]!.keys[0]!).not.toHaveProperty('degree')
  })

  it('steps a scale up from its root', () => {
    const ladder = hintsFor(drillOf('scale:A:minPent:desc1'))
    expect(ladder[0]!.say).toBe('Start on A.')
    expect(ladder[1]!.say).toBe(
      'Up from A: +3, +2, +2, +3, +2 half-steps. On the ruler: 3, 5, 7, 10, 12.',
    )
    expect(ladder[1]!.keys).toEqual([{ note: 57, label: 'A', degree: 'R' }])
    expect(ladder[1]!.ruler).toEqual({ from: 57, n: 12 })
    expect(ladder[2]!.keys.map((k) => k.note)).toEqual([57, 60, 62, 64, 67, 69])
    // each scale tone its degree's colour, the 4th an extension (P4-T7)
    expect(ladder[2]!.keys.map((k) => k.degree)).toEqual(['R', '3', 'ext', '5', '7', 'R'])
    // Find the note's anchors and step 3 have no degree to colour
    expect(hintsFor(drillOf('geo:E')).flatMap((h) => h.keys.map((k) => k.degree))).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })
})

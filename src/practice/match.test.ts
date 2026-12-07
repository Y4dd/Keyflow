import { describe, expect, it } from 'vitest'
import { knobToPosition } from '../audio/curves.ts'
import { LAB_SYNTH } from '../audio/presets/index.ts'
import type { LabKnob } from '../audio/presets/types.ts'
import { newItem, review, type Item } from './items.ts'
import { RATING } from './grading.ts'
import {
  check,
  CONTEXTS,
  isChoice,
  KNOBS,
  makeRound,
  MATCH,
  matchItem,
  matchRating,
  missLines,
  nextRound,
  startValue,
  towardWords,
} from './match.ts'
import { planSession } from './session.ts'

const NOW = new Date('2026-12-05T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000)
/** A seeded stand-in for Math.random. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}
const pos = (knob: LabKnob, v: number) => {
  const s = LAB_SYNTH.knobs[knob]
  return knobToPosition(v, s.min, s.max, s.curve)
}
/** An item rated Good `times` times, a day apart, the last `ago` days back. */
function rated(knob: LabKnob, times: number, ago = 0): Item {
  let item = newItem(matchItem(knob), daysAgo(ago + times), daysAgo(ago + times))
  for (let i = times - 1; i >= 0; i--)
    item = review(
      item,
      RATING.good,
      { ms: 5000, hintLevel: 0, wrongNotes: 0 },
      daysAgo(ago + i),
    ).item
  return item
}

describe('match this sound (P6-T7)', () => {
  it('asks every knob the lab teaches, alone and in a pair from one step', () => {
    const steps = [
      ['wave'],
      ['cutoff', 'resonance'],
      ['attack', 'decay', 'sustain', 'release'],
      ['glide'],
      ['wobble', 'wobbleRate'],
      ['drive', 'sub', 'subPath'],
      ['voices', 'detune'],
    ]
    expect(KNOBS.map((k) => k.knob)).toEqual(steps.flat())
    for (const { knob } of KNOBS)
      expect(CONTEXTS.filter((c) => c.asks.length === 1 && c.asks[0] === knob)).toHaveLength(1)
    for (const c of CONTEXTS.filter((c) => c.asks.length === 2))
      expect(
        steps.some((s) => c.asks.every((k) => s.includes(k))),
        c.id,
      ).toBe(true)
  })

  it('has several targets for each knob, inside its range, and a context never sets an asked knob', () => {
    for (const k of KNOBS) {
      const s = LAB_SYNTH.knobs[k.knob]
      expect(k.targets.length, k.knob).toBeGreaterThanOrEqual(2)
      for (const t of k.targets) expect(t >= s.min && t <= s.max, `${k.knob} ${t}`).toBe(true)
    }
    for (const c of CONTEXTS) for (const k of c.asks) expect(c.base[k], c.id).toBeUndefined()
  })

  it('starts each asked knob off the target, by a set distance, and leaves the rest on it', () => {
    for (let seed = 1; seed < 200; seed++) {
      const rand = seeded(seed)
      for (const c of CONTEXTS) {
        const r = makeRound(c, rand)
        for (const [knob, value] of Object.entries(r.target))
          if (!c.asks.includes(knob as LabKnob)) expect(r.start[knob], knob).toBe(value)
        for (const knob of c.asks) {
          const [t, s] = [r.target[knob]!, r.start[knob]!]
          if (isChoice(knob)) expect(s).not.toBe(t)
          else {
            const away = Math.abs(pos(knob, s) - pos(knob, t))
            expect(away).toBeGreaterThanOrEqual(MATCH.startFrom[0] - 1e-9)
            expect(away).toBeLessThanOrEqual(MATCH.startFrom[1] + 1e-9)
          }
          expect(check(r, r.start).find((x) => x.knob === knob)!.close).toBe(false)
        }
      }
    }
  })

  it('starts from the side with room near an end', () => {
    for (let seed = 1; seed < 50; seed++) {
      expect(pos('cutoff', startValue('cutoff', 8000, seeded(seed)))).toBeLessThan(0.71)
      expect(startValue('glide', 0, seeded(seed))).toBeGreaterThan(0)
    }
  })

  it('judges by slider travel, and a miss says which way, never the value', () => {
    const r = makeRound(
      CONTEXTS.find((c) => c.id === 'cutoff')!,
      seeded(3),
    )
    const t = r.target.cutoff!
    expect(check(r, r.target)[0]).toMatchObject({ off: 0, close: true, toward: null })
    const darker = { ...r.target, cutoff: Math.min(8000, t * 4) }
    expect(check(r, darker)[0]).toMatchObject({ close: false, toward: 'down' })
    const line = missLines(r, darker)
    expect(line.act).toBe('Darker: turn Cutoff down.')
    expect(line.also).toBeNull()
    expect(line.act).not.toMatch(/\d/)
    // every knob's words carry no number either way
    for (const k of KNOBS.filter((k) => k.up)) {
      expect(k.up + k.down, k.knob).not.toMatch(/\d/)
      expect(k.up, k.knob).not.toBe(k.down)
    }
  })

  it('names the furthest knob in a pair, and says when the other is right', () => {
    const r = makeRound(
      CONTEXTS.find((c) => c.id === 'filter')!,
      seeded(5),
    )
    const yours = { ...r.target, resonance: r.target.resonance! > 0.5 ? 0 : 1 }
    expect(missLines(r, yours)).toEqual({
      act: towardWords('resonance', yours.resonance, r.target.resonance!),
      also: 'Cutoff is right.',
    })
  })

  it('never names the answer for a choice of two or three: only that this one isn’t it', () => {
    for (const y of [0, 1, 2])
      for (const t of [0, 1, 2]) if (y !== t) expect(towardWords('wave', y, t)).toMatch(/^Not this/)
    expect(towardWords('wave', 0, 1)).toBe('Not this Waveform: try another.')
    expect(towardWords('subPath', 0, 1)).toBe('Not this Sub path: try the other.') // one action (rule 2)
  })

  it('rates a knob by its first check, a direction capping it at Hard', () => {
    expect(matchRating(0.03, 0, false, false)).toBe(RATING.easy)
    expect(matchRating(0.1, 0, false, false)).toBe(RATING.good)
    expect(matchRating(0, 0, false, true)).toBe(RATING.good) // a choice: no Easy for a lucky pick
    expect(matchRating(0.4, 1, false, false)).toBe(RATING.hard)
    expect(matchRating(0.4, 2, true, false)).toBe(RATING.again)
  })

  it('asks new knobs in the lab’s order, then the due ones first, and pairs only settled knobs', () => {
    const rand = seeded(1)
    expect(nextRound([], NOW, rand).context.id).toBe('wave')
    const waved = [rated('wave', 1)]
    expect(nextRound(waved, NOW, rand).context.id).toBe('cutoff')
    // overdue beats new
    const overdue = rated('resonance', 1, 30)
    expect(nextRound([...waved, overdue], NOW, rand).context.id).toBe('resonance')
    // one hinted match each is not settled: still one knob at a time
    const hard = (knob: LabKnob) =>
      review(
        newItem(matchItem(knob), daysAgo(60), daysAgo(60)),
        RATING.hard,
        { ms: 5000, hintLevel: 1, wrongNotes: 0 },
        daysAgo(60),
      ).item
    expect(nextRound([hard('cutoff'), hard('resonance')], NOW, rand).context.asks).toHaveLength(1)
    // settled cutoff and resonance, both due: the pair
    const settled = [rated('cutoff', 4, 60), rated('resonance', 4, 60)]
    expect(settled.every((i) => i.card.stability >= MATCH.pairDays)).toBe(true)
    expect(nextRound(settled, NOW, rand).context.asks).toEqual(['cutoff', 'resonance'])
    // all asked and none due: the soonest, early
    const all = KNOBS.map((k) => rated(k.knob, 1))
    expect(all.some((i) => i.card.dueAt <= NOW)).toBe(false)
    expect(nextRound(all, NOW, rand).context.asks).toHaveLength(1)
  })

  it('stays out of sessions: a due sound item is never drilled or counted', () => {
    const items = [rated('cutoff', 1, 30), rated('wave', 1, 30)]
    const plan = planSession(items, [], NOW)
    expect(plan.drills.filter((d) => d.item.startsWith('sound:'))).toEqual([])
    expect(plan.due).toBe(0)
    expect(plan.nextDue).toBeNull()
  })
})

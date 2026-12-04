import { describe, expect, it } from 'vitest'
import { COMPING } from '../analysis/comping.ts'
import { PPQ, stepTick } from './groove.ts'
import { countName, RHYTHMS, rhythmOf, rhythmPattern } from './rhythms.ts'

describe('RHYTHMS', () => {
  it.each(RHYTHMS)('$id is one bar of hits in order, none overlapping the next', (r) => {
    expect(new Set(RHYTHMS.map((x) => x.id)).size).toBe(RHYTHMS.length)
    for (const [i, h] of r.hits.entries()) {
      expect(h.step).toBeGreaterThanOrEqual(0)
      expect(h.step).toBeLessThan(16)
      expect(h.length).toBeGreaterThan(0)
      const next = r.hits[i + 1]?.step ?? r.hits[0]!.step + 16
      expect(h.step + h.length).toBeLessThanOrEqual(next)
    }
    // a pattern that pushes into the next chord doesn't strike it again on the one (P3-T2's
    // push rule would give that hit to the same chord twice)
    if (r.hits.some((h) => stepTick(h.step, 0) >= 4 * PPQ - COMPING.pushTicks))
      expect(r.hits.some((h) => h.step === 0)).toBe(false)
  })

  it.each(RHYTHMS)('$id says where it strikes: every off-beat hit by its count', (r) => {
    for (const h of r.hits) {
      const name = countName(stepTick(h.step, 0))
      if (!name.startsWith('beat')) expect(r.about).toContain(name)
    }
  })

  it('swings a pattern like the groove: the off 16ths move, the 8ths stay', () => {
    const r = rhythmOf('funk-stabs')!
    expect(rhythmPattern(r, 0).onsets.map((o) => o.tick)).toEqual([0, 144, 288, 480, 576])
    expect(rhythmPattern(r, 1).onsets.map((o) => o.tick)).toEqual([0, 160, 288, 480, 576])
    expect(rhythmPattern(r, 0).length).toBe(4 * PPQ)
    expect(rhythmOf(null)).toBeNull()
  })
})

describe('countName', () => {
  it('names a tick in the bar as it is counted, swung or not', () => {
    expect(countName(0)).toBe('beat 1')
    expect(countName(stepTick(6, 0))).toBe('the “and” of 2')
    expect(countName(stepTick(3, 1))).toBe('the “a” of 1')
    expect(countName(stepTick(13, 0.5))).toBe('the “e” of 4')
    expect(countName(-PPQ / 2)).toBe('the “and” of 4') // a pickup in the count-in
  })
})

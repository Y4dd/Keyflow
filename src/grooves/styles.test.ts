import { describe, expect, it } from 'vitest'
import { CHORD_STYLES, jazzHits, LOW_ROOT, styleHits, type ChordStyleId } from './styles.ts'

const brief = (
  style: Exclude<ChordStyleId, 'stabs' | 'jazz'>,
  start: number,
  length: number,
  size: number,
) =>
  styleHits(style, start, length, size).map((h) => `${h.step}+${h.length} ${h.notes} ${h.velocity}`)

describe('styleHits', () => {
  it('pad: the whole voicing held for the span', () => {
    expect(brief('pad', 0, 16, 3)).toEqual(['0+16 0,1,2 0.55'])
  })

  it('arpeggio up in 8ths: each note in turn, beats accented', () => {
    expect(brief('arp-up-8', 0, 16, 3)).toEqual([
      '0+2 0 0.7',
      '2+2 1 0.55',
      '4+2 2 0.7',
      '6+2 0 0.55',
      '8+2 1 0.7',
      '10+2 2 0.55',
      '12+2 0 0.7',
      '14+2 1 0.55',
    ])
  })

  it('arpeggio up in 16ths: sixteen notes a bar, a step each', () => {
    const hits = styleHits('arp-up-16', 0, 16, 3)
    expect(hits.map((h) => h.step)).toEqual([...Array(16).keys()])
    expect(hits.every((h) => h.length === 1)).toBe(true)
    expect(hits.map((h) => h.notes[0])).toEqual([0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0])
  })

  it('arpeggio up and down: no repeat at the top or bottom, for any voicing size', () => {
    const notes = (size: number, style: 'arp-updown-8' | 'arp-updown-16' = 'arp-updown-8') =>
      styleHits(style, 0, 16, size).map((h) => h.notes[0])
    expect(notes(3)).toEqual([0, 1, 2, 1, 0, 1, 2, 1])
    expect(notes(4)).toEqual([0, 1, 2, 3, 2, 1, 0, 1]) // a six-note cycle, cut by the bar
    expect(notes(2)).toEqual([0, 1, 0, 1, 0, 1, 0, 1])
    expect(notes(1)).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
    expect(notes(3, 'arp-updown-16')).toHaveLength(16)
  })

  it('broken: the low root on 1 and 3, the rest of the chord on the "and" of each', () => {
    expect(brief('broken', 0, 16, 3)).toEqual([
      `0+8 ${LOW_ROOT} 0.75`,
      '2+6 0,1,2 0.6',
      `8+8 ${LOW_ROOT} 0.75`,
      '10+6 0,1,2 0.6',
    ])
  })

  it('cuts a span short at a chord change, and accents by where the span starts in the bar', () => {
    expect(brief('pad', 4, 6, 3)).toEqual(['0+6 0,1,2 0.55'])
    expect(brief('broken', 4, 6, 3)).toEqual([`0+6 ${LOW_ROOT} 0.75`, '2+4 0,1,2 0.6'])
    // a span from step 2: its own steps 2 and 6 are beats 2 and 3
    expect(brief('arp-up-16', 2, 5, 3)).toEqual([
      '0+1 0 0.55',
      '1+1 1 0.55',
      '2+1 2 0.7',
      '3+1 0 0.55',
      '4+1 1 0.55',
    ])
    expect(brief('arp-up-8', 0, 3, 3)).toEqual(['0+2 0 0.7', '2+1 1 0.55'])
  })

  it('ends every hit by its span, with notes the voicing has, in every style', () => {
    for (const { id } of CHORD_STYLES) {
      if (id === 'stabs' || id === 'jazz') continue
      for (let size = 1; size <= 5; size++)
        for (let length = 1; length <= 16; length++)
          for (const h of styleHits(id, 0, length, size)) {
            expect(h.step + h.length).toBeLessThanOrEqual(length)
            expect(h.length).toBeGreaterThan(0)
            for (const n of h.notes) expect(n === LOW_ROOT || (n >= 0 && n < size)).toBe(true)
          }
    }
  })
})

describe('jazzHits (P10-T4)', () => {
  const said = (start: number, length: number, opens: boolean, anticipates: boolean) =>
    jazzHits(start, length, 4, opens, anticipates).map(
      (h) => `${start + h.step}+${h.length}${h.next ? ' next' : ''}`,
    )

  it('opens a bar on 1 and the "and" of 2, a dotted quarter then an 8th', () => {
    expect(said(0, 16, true, false)).toEqual(['0+3', '6+2'])
  })
  it('strikes the next bar’s chord on the "and" of 4 when it changes there', () => {
    expect(said(0, 16, true, true)).toEqual(['0+3', '6+2', '14+2 next'])
    expect(said(0, 16, false, true)).toEqual(['6+2', '14+2 next']) // its chord came early
  })
  it('goes on with a held chord on the "and" of 2 and beat 4', () => {
    expect(said(0, 16, false, false)).toEqual(['6+2', '12+2'])
  })
  it('strikes a mid-bar change once, and anticipates only from half a bar', () => {
    expect(said(8, 8, true, true)).toEqual(['8+2', '14+2 next'])
    expect(said(12, 4, true, true)).toEqual(['12+2'])
    expect(said(0, 4, true, false)).toEqual(['0+3'])
  })
  it('keeps every hit on an 8th and inside its span, with the whole voicing', () => {
    for (let start = 0; start < 16; start++)
      for (let length = 1; start + length <= 16; length++)
        for (const opens of [true, false])
          for (const ant of [true, false])
            for (const h of jazzHits(start, length, 4, opens, ant)) {
              expect((start + h.step) % 2).toBe(0)
              expect(h.step + h.length).toBeLessThanOrEqual(length)
              expect(h.length).toBeGreaterThan(0)
              expect(h.notes).toEqual([0, 1, 2, 3])
            }
  })
})

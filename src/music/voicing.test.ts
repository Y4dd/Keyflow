import { describe, expect, it } from 'vitest'
import { checkVoicing, COMPING, moves, requiredTones } from '../analysis/comping.ts'
import { GROOVES } from '../grooves/library.ts'
import { chordOf } from './harmony.ts'
import { PROGRESSIONS } from './progressions.ts'
import { ghostNotes, voiceLead, VOICING } from './voicing.ts'

const loops = [
  ...GROOVES.map((g) => ({ name: g.id, numerals: g.progression.map((s) => s.rn) })),
  ...PROGRESSIONS.map((p) => ({ name: p.id, numerals: p.numerals })),
]

describe('voiceLead', () => {
  it('voices every groove and progression, in every key, so comping scoring passes it smoothly', () => {
    for (const { name, numerals } of loops)
      for (let tonic = 0; tonic < 12; tonic++) {
        const chords = numerals.map((rn) => chordOf(rn, tonic).tones)
        const voicings = voiceLead(chords)
        voicings.forEach((v, i) => {
          const at = `${name} in ${tonic}, chord ${i}`
          expect(checkVoicing(v, chords[i]!).ok, at).toBe(true)
          expect(Math.min(...v), at).toBeGreaterThanOrEqual(VOICING.low)
          expect(Math.max(...v), at).toBeLessThanOrEqual(VOICING.low + VOICING.span)
          // the loop wraps: the last voicing leads back to the first
          const next = voicings[(i + 1) % voicings.length]!
          expect(Math.max(...moves(v, next)), at).toBeLessThanOrEqual(COMPING.bigLeap)
        })
      }
  })

  it('leaves the root out of a 9th chord, keeping four voices', () => {
    const [v] = voiceLead([chordOf('i9', 5).tones]) // Fm9: F A♭ C E♭ G
    expect(v).toHaveLength(4)
    expect(v!.map((n) => n % 12).sort((a, b) => a - b)).toEqual([0, 3, 7, 8])
  })

  it('moves up with the split', () => {
    const [v] = voiceLead([chordOf('i7', 2).tones], 60)
    expect(Math.min(...v!)).toBeGreaterThanOrEqual(60)
  })
})

describe('ghostNotes', () => {
  const dm7 = chordOf('i7', 2).tones
  const v = [57, 60, 62, 65] // A C D F
  it('fades from the whole voicing to its guide tones to nothing', () => {
    expect(ghostNotes(v, dm7, 3)).toEqual(v)
    expect(ghostNotes(v, dm7, 2)).toEqual(v)
    expect(ghostNotes(v, dm7, 1)).toEqual([60, 65]) // C and F, the 7th and 3rd
    expect(ghostNotes(v, dm7, 1).every((n) => requiredTones(dm7).includes(n % 12))).toBe(true)
    expect(ghostNotes(v, dm7, 0)).toEqual([])
  })
})

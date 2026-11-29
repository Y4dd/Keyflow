import { describe, expect, it } from 'vitest'
import { PPQ } from '../../grooves/groove.ts'
import { GROOVES } from '../../grooves/library.ts'
import { scalePcs } from '../../music/harmony.ts'
import { chordSpans, noteLabel, pitchRange, rollRows } from './roll.ts'

describe('pitchRange', () => {
  it('pads the notes played by a row each side and shows an octave at least', () => {
    expect(pitchRange([])).toEqual([60, 72])
    expect(pitchRange([60, 62])).toEqual([55, 67])
    expect(pitchRange([40, 90])).toEqual([39, 91])
  })

  it('stays inside MIDI 0–127', () => {
    expect(pitchRange([126])).toEqual([115, 127])
    expect(pitchRange([1])).toEqual([0, 12])
  })
})

describe('rollRows (P2-T25)', () => {
  const dMinorPent = scalePcs('minor pentatonic', 2) // D F G A C

  it('shows the scale’s rows across the notes played, a scale row each side, an octave at least', () => {
    // D4, F4 and A4: C4 below and C5 above, the octave window's scale notes between.
    expect(rollRows([62, 65, 69], dMinorPent)).toEqual([60, 62, 65, 67, 69, 72])
    expect(rollRows([], dMinorPent)).toEqual([60, 62, 65, 67, 69, 72])
  })

  it('adds a row for each outside note played, and for any pitch asked for (the blue note’s ghost)', () => {
    expect(rollRows([62, 63, 65, 69], dMinorPent)).toEqual([60, 62, 63, 65, 67, 69, 72])
    expect(rollRows([62, 65, 69], dMinorPent, [68])).toEqual([60, 62, 65, 67, 68, 69, 72])
  })

  it('reaches past the padding to the next scale note when the row beside isn’t in the scale', () => {
    // D3 to D6: the semitone padding (C♯3, D♯6) isn't in the scale, so C3 and F6 bound it.
    const rows = rollRows([50, 86], dMinorPent)
    expect(rows[0]).toBe(48)
    expect(rows.at(-1)).toBe(89)
  })

  it('fits the whole keyboard in about half the chromatic rows', () => {
    expect(rollRows([36, 96], dMinorPent).length).toBeLessThan(30)
  })

  it('stays inside MIDI 0–127', () => {
    const rows = rollRows([127, 1], dMinorPent)
    expect(rows[0]).toBeGreaterThanOrEqual(0)
    expect(rows.at(-1)).toBeLessThanOrEqual(127)
    expect(rows).toContain(127)
  })
})

describe('noteLabel', () => {
  const sharps = ['C', 'C♯', 'D', 'D♯', 'E', 'E♯', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
  it('spells by the key, keeping B♯ and C♭ in their own octave', () => {
    expect(noteLabel(62, sharps)).toBe('D4')
    expect(noteLabel(60, ['B♯', ...sharps.slice(1)])).toBe('B♯3')
    expect(noteLabel(71, [...sharps.slice(0, 11), 'C♭'])).toBe('C♭5')
  })
})

describe('chordSpans', () => {
  const groove = GROOVES[0]! // the vamp: i7 then IV7, two bars each
  const chord = 8 * PPQ

  it('splits the ticks at each chord change, looping the progression, from tick 0', () => {
    expect(groove.progression.map((s) => s.beats)).toEqual([8, 8])
    expect(chordSpans(groove, -chord, 2.5 * chord)).toEqual([
      { start: 0, end: chord, step: 0 },
      { start: chord, end: 2 * chord, step: 1 },
      { start: 2 * chord, end: 2.5 * chord, step: 0 },
    ])
  })

  it('starts mid-chord where asked', () => {
    expect(chordSpans(groove, 1.5 * chord, 2 * chord)).toEqual([
      { start: 1.5 * chord, end: 2 * chord, step: 1 },
    ])
  })
})

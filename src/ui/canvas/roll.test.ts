import { describe, expect, it } from 'vitest'
import { PPQ } from '../../grooves/groove.ts'
import { GROOVES } from '../../grooves/library.ts'
import { chordSpans, noteLabel, pitchRange, ROLL_MAX_BODY, ROLL_STRIP, rollHeight } from './roll.ts'

const note = (n: number) => ({ note: n, velocity: 1, start: 0, end: 1 })

describe('pitchRange', () => {
  it('pads the notes played by a row each side and shows an octave at least', () => {
    expect(pitchRange([])).toEqual([60, 72])
    expect(pitchRange([note(60), note(62)])).toEqual([55, 67])
    expect(pitchRange([note(40), note(90)])).toEqual([39, 91])
  })

  it('stays inside MIDI 0–127', () => {
    expect(pitchRange([note(126)])).toEqual([115, 127])
    expect(pitchRange([note(1)])).toEqual([0, 12])
  })
})

describe('rollHeight', () => {
  const rowPx = (notes: ReturnType<typeof note>[]) => {
    const [lo, hi] = pitchRange(notes)
    return (rollHeight(notes) - ROLL_STRIP) / (hi - lo + 1)
  }

  it('gives a one-octave take rows of 12px at least (audit C)', () => {
    expect(rowPx([note(62), note(74)])).toBeGreaterThanOrEqual(12)
    expect(rowPx([note(62)])).toBeGreaterThanOrEqual(12)
  })

  it('fits a one-octave take in the rows’ room, and keeps 12px rows past it (the roll scrolls)', () => {
    expect(rollHeight([note(62), note(74)]) - ROLL_STRIP).toBeLessThanOrEqual(ROLL_MAX_BODY)
    expect(rowPx([note(62), note(76)])).toBeGreaterThanOrEqual(12)
    expect(rowPx([note(36), note(96)])).toBe(12)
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

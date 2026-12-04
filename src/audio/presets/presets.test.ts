import { describe, expect, it } from 'vitest'
import script from '../../../scripts/encode-piano.sh?raw'
import { defaultKnobs, getPreset, GRAND_PIANO, PRESETS } from './index.ts'

describe('presets', () => {
  it('are the Phase 0 presets, Round Bass and Warm Tines (P1-T3b), with unique ids', () => {
    expect(PRESETS.map((p) => p.id)).toEqual([
      'funk-lead',
      'wobble-bass',
      'ep-keys',
      'round-bass',
      'warm-tines',
    ])
    expect(getPreset('ep-keys').name).toBe('EP Keys')
    expect(() => getPreset('nope' as 'ep-keys')).toThrow(/Unknown preset/)
  })

  it('are plain JSON data', () => {
    for (const p of PRESETS) expect(JSON.parse(JSON.stringify(p))).toEqual(p)
  })

  it('use the voice type the spec gives: poly for keys, mono for lead and bass', () => {
    expect(getPreset('ep-keys').voice).toBe('poly')
    expect(getPreset('funk-lead').voice).toBe('mono')
    expect(getPreset('wobble-bass').voice).toBe('mono')
    expect(getPreset('round-bass').voice).toBe('mono')
    expect(getPreset('warm-tines').voice).toBe('poly')
  })

  it('have knob defaults inside their ranges, with sane envelopes', () => {
    for (const p of PRESETS) {
      for (const [id, k] of Object.entries(p.knobs)) {
        expect(k.min, `${p.id}.${id}`).toBeLessThan(k.max)
        expect(k.default, `${p.id}.${id}`).toBeGreaterThanOrEqual(k.min)
        expect(k.default, `${p.id}.${id}`).toBeLessThanOrEqual(k.max)
        if (k.curve === 'log') expect(k.min).toBeGreaterThan(0)
      }
      // Attacks and releases of a few ms or more, so notes start and stop without clicks.
      expect(p.amp.attack).toBeGreaterThanOrEqual(0.002)
      expect(p.amp.release).toBeGreaterThanOrEqual(0.05)
      expect(p.levelDb).toBeLessThan(0)
    }
  })

  it('defaultKnobs lists every knob', () => {
    expect(defaultKnobs(getPreset('wobble-bass'))).toEqual({
      cutoff: 900,
      lfoSync: 1,
      lfoRate: 2,
      drive: 0.15, // lowered in P1-T3b: the user found 0.4 harsh
    })
  })
})

describe('Grand Piano (P4-T10)', () => {
  const notes = [...GRAND_PIANO.notes]

  it('has a file for every sampled note, and the encode script makes the same set', () => {
    const files = Object.keys(import.meta.glob('../../../public/samples/piano/*'))
    const named = files.map((f) => Number(/\/(\d+)\.mp3$/.exec(f)?.[1]))
    expect(named.sort((a, b) => a - b)).toEqual(notes)
    expect([...script.matchAll(/\b(\d+):[A-G]#?\d/g)].map((m) => Number(m[1]))).toEqual(notes)
  })

  it('repitches no note on the keyboard (36-96) more than 2 semitones', () => {
    expect(notes).toEqual([...notes].sort((a, b) => a - b))
    for (let note = 36; note <= 96; note++)
      expect(Math.min(...notes.map((n) => Math.abs(n - note))), `${note}`).toBeLessThanOrEqual(2)
  })

  it('is plain data, kept out of the sound picker', () => {
    expect(JSON.parse(JSON.stringify(GRAND_PIANO))).toEqual(GRAND_PIANO)
    expect(PRESETS.map((p) => p.id)).not.toContain('grand-piano')
    expect(getPreset('grand-piano')).toBe(GRAND_PIANO)
  })
})

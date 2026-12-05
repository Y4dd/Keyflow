import { describe, expect, it } from 'vitest'
import script from '../../../scripts/encode-piano.sh?raw'
import { defaultKnobs, getPreset, layerAt, PIANOS, PRESETS } from './index.ts'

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

describe('Grand Piano (P4-T10, P4-T15)', () => {
  const files = Object.keys(import.meta.glob('../../../public/samples/piano/**/*.mp3'))
  const noteList = (name: string) =>
    new RegExp(`^${name}="([\\d ]+)"`, 'm').exec(script)?.[1]?.split(' ').map(Number)
  const [splendid, salamander] = [PIANOS[0]!, PIANOS.at(-1)!]

  it('has a file per note in every layer folder, and the encode script makes the same sets', () => {
    const folders = new Map(PIANOS.flatMap((p) => p.layers.map((l) => [l.folder, p.notes])))
    expect([...folders.keys()]).toEqual([
      'samples/piano/mp/',
      'samples/piano/mf/',
      'samples/piano/salamander/v10/',
      'samples/piano/salamander/v13/',
    ])
    for (const [folder, notes] of folders) {
      const named = files.filter((f) => f.includes(`/${folder}`))
      const midi = named.map((f) => Number(/(\d+)\.mp3$/.exec(f)?.[1]))
      expect(
        midi.sort((a, b) => a - b),
        folder,
      ).toEqual(notes)
    }
    expect(files).toHaveLength([...folders.values()].reduce((n, notes) => n + notes.length, 0))
    expect(splendid.id).toBe('piano-mp-room')
    expect(noteList('NOTES')).toEqual(splendid.notes)
    expect(salamander.id).toBe('piano-salamander-room')
    expect(noteList('SAL_NOTES')).toEqual(salamander.notes)
  })

  it('repitches no key on the keyboard (36-96) more than a semitone', () => {
    for (const { id, notes } of PIANOS) {
      expect(notes, id).toEqual([...notes].sort((a, b) => a - b))
      for (let note = 36; note <= 96; note++)
        expect(
          Math.min(...notes.map((n) => Math.abs(n - note))),
          `${id} ${note}`,
        ).toBeLessThanOrEqual(1)
    }
  })

  it('plays the soft layer for the context (0.55-0.6) and the loud one for the question (0.8)', () => {
    const split = getPreset('piano-layers-room')
    if (split.kind !== 'sampled') throw new Error('not sampled')
    expect([0, 0.55, 0.6, 0.69, 0.7, 0.8, 1].map((v) => layerAt(split.layers, v))).toEqual([
      0, 0, 0, 0, 1, 1, 1,
    ])
    expect(layerAt([{ folder: 'x/', from: 0 }], 0.8)).toBe(0)
  })

  it('has layers softest first, the first from velocity 0', () => {
    for (const p of PIANOS) {
      const from = p.layers.map((l) => l.from)
      expect(from[0], p.id).toBe(0)
      expect(from, p.id).toEqual([...from].sort((a, b) => a - b))
    }
  })

  it('is plain data with unique ids, kept out of the sound picker', () => {
    expect(new Set(PIANOS.map((p) => p.id)).size).toBe(PIANOS.length)
    for (const p of PIANOS) {
      expect(JSON.parse(JSON.stringify(p))).toEqual(p)
      expect(PRESETS.map((q) => q.id)).not.toContain(p.id)
      expect(getPreset(p.id)).toBe(p)
    }
  })
})

import { describe, expect, it } from 'vitest'
import script from '../../../scripts/encode-piano.sh?raw'
import {
  currentJazzSet,
  currentSoundSet,
  DEFAULT_JAZZ_SET,
  defaultKnobs,
  getPreset,
  GRAND_PIANO,
  layerAt,
  JAZZ_SETS,
  PRESETS,
  setJazzSet,
  setSoundSet,
  SOUND_SETS,
} from './index.ts'

describe('presets', () => {
  it('are the Phase 0 presets, Round Bass and Warm Tines (P1-T3b), Lab Synth (P6-T1) and P7-T6’s four, leads to keys', () => {
    expect(PRESETS.map((p) => p.id)).toEqual([
      'funk-lead',
      'velvet-lead',
      'wobble-bass',
      'round-bass',
      'rubber-bass',
      'ep-keys',
      'warm-tines',
      'funk-pluck',
      'drawbar-organ',
      'lab-synth',
    ])
    expect(new Set(PRESETS.map((p) => p.name)).size).toBe(PRESETS.length)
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
    expect(getPreset('lab-synth').voice).toBe('mono')
    expect(getPreset('velvet-lead').voice).toBe('mono')
    expect(getPreset('rubber-bass').voice).toBe('mono')
    expect(getPreset('funk-pluck').voice).toBe('poly')
    expect(getPreset('drawbar-organ').voice).toBe('poly')
  })

  it('have knob defaults inside their ranges, with sane envelopes', () => {
    for (const p of PRESETS) {
      for (const [id, k] of Object.entries(p.knobs)) {
        expect(k.min, `${p.id}.${id}`).toBeLessThan(k.max)
        expect(k.default, `${p.id}.${id}`).toBeGreaterThanOrEqual(k.min)
        expect(k.default, `${p.id}.${id}`).toBeLessThanOrEqual(k.max)
        if (k.curve === 'log') expect(k.min).toBeGreaterThan(0)
      }
      // Attacks and releases of a few ms or more, so notes start and stop without clicks (Lab
      // Synth's are knobs: their lowest).
      const amp =
        p.kind === 'lab' ? { attack: p.knobs.attack.min, release: p.knobs.release.min } : p.amp
      expect(amp.attack).toBeGreaterThanOrEqual(0.002)
      expect(amp.release).toBeGreaterThanOrEqual(p.kind === 'lab' ? 0.02 : 0.05)
      // the master's -9 dB leaves the headroom (P7-T6); the render audit holds every peak under 1
      expect(p.levelDb).toBeLessThanOrEqual(6)
    }
  })

  it('voice each sound set over the same names, knobs and fields, so a set changes only the sound (P7-T6)', () => {
    const was = currentSoundSet()
    try {
      const fields = (id: (typeof PRESETS)[number]['id']) => {
        const p = getPreset(id)
        return { name: p.name, kind: p.kind, knobs: p.knobs, keys: Object.keys(p).sort() }
      }
      setSoundSet('between')
      const between = PRESETS.map((p) => fields(p.id))
      const voiced = new Set<string>()
      for (const { id } of SOUND_SETS) {
        setSoundSet(id)
        expect(
          PRESETS.map((p) => fields(p.id)),
          id,
        ).toEqual(between)
        for (const p of PRESETS)
          if (JSON.stringify(getPreset(p.id)) !== JSON.stringify(p)) voiced.add(`${id} ${p.id}`)
      }
      // Between is the presets as written; Warm and Bite each re-voice every sound but the lab's and
      // Wobble Bass's
      expect([...voiced].filter((v) => v.startsWith('between'))).toEqual([])
      for (const set of ['warm', 'bite'])
        expect([...voiced].filter((v) => v.startsWith(set)).length, set).toBe(PRESETS.length - 2)
    } finally {
      setSoundSet(was)
    }
  })

  it('voice each jazz set over the backing sounds alone, names and knobs kept (P10-T3)', () => {
    const was = currentJazzSet()
    const backing = ['upright-bass', 'mellow-ep', 'comp-grand'] as const
    const others = [...PRESETS.map((p) => p.id), 'grand-piano'] as const
    const json = (ids: readonly Parameters<typeof getPreset>[0][]) =>
      ids.map((id) => JSON.stringify(getPreset(id)))
    try {
      setJazzSet(DEFAULT_JAZZ_SET)
      const rest = json(others)
      const own = json(backing)
      for (const { id } of JAZZ_SETS) {
        setJazzSet(id)
        expect(json(others), id).toEqual(rest) // the ear prompts' grand included
        for (const [i, b] of backing.entries()) {
          const p = getPreset(b)
          expect([p.name, p.knobs], `${id} ${b}`).toEqual([
            JSON.parse(own[i]!).name,
            JSON.parse(own[i]!).knobs,
          ])
          if (id !== DEFAULT_JAZZ_SET) expect(JSON.stringify(p), `${id} ${b}`).not.toBe(own[i])
        }
      }
    } finally {
      setJazzSet(was)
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
  const { notes, layers } = GRAND_PIANO

  it('has a file per note in every layer folder, and the encode script makes the same set', () => {
    expect(layers.map((l) => l.folder)).toEqual([
      'samples/piano/salamander/v10/',
      'samples/piano/salamander/v13/',
    ])
    for (const { folder } of layers) {
      const named = files.filter((f) => f.includes(`/${folder}`))
      const midi = named.map((f) => Number(/(\d+)\.mp3$/.exec(f)?.[1]))
      expect(
        midi.sort((a, b) => a - b),
        folder,
      ).toEqual(notes)
    }
    expect(files).toHaveLength(layers.length * notes.length)
    expect(/^NOTES="([\d ]+)"/m.exec(script)?.[1]?.split(' ').map(Number)).toEqual(notes)
  })

  it('repitches no key on the keyboard (36-96) more than a semitone', () => {
    expect(notes).toEqual([...notes].sort((a, b) => a - b))
    for (let note = 36; note <= 96; note++)
      expect(Math.min(...notes.map((n) => Math.abs(n - note))), `${note}`).toBeLessThanOrEqual(1)
  })

  it('plays the soft layer for the context (0.55-0.6) and the loud one for the question (0.8)', () => {
    expect([0, 0.55, 0.6, 0.69, 0.7, 0.8, 1].map((v) => layerAt(layers, v))).toEqual([
      0, 0, 0, 0, 1, 1, 1,
    ])
    expect(layerAt([{ folder: 'x/', from: 0 }], 0.8)).toBe(0)
  })

  it('has layers softest first, the first from velocity 0', () => {
    const from = layers.map((l) => l.from)
    expect(from[0]).toBe(0)
    expect(from).toEqual([...from].sort((a, b) => a - b))
  })

  it('is plain data, kept out of the sound picker', () => {
    expect(JSON.parse(JSON.stringify(GRAND_PIANO))).toEqual(GRAND_PIANO)
    expect(PRESETS.map((q) => q.id)).not.toContain(GRAND_PIANO.id)
    expect(getPreset(GRAND_PIANO.id)).toBe(GRAND_PIANO)
  })
})

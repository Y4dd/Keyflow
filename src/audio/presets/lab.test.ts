import { describe, expect, it } from 'vitest'
import { LAB_SYNTH } from './index.ts'
import { labAdvance, labStart, LAB_GROUPS, LAB_STEPS } from './lab.ts'
import type { KnobValues } from './types.ts'

// Each step's challenge played through: a patch to turn the knobs to, and whether the note is
// played legato. Every part asks for a change, so playing on before it never passes it.
const WALKS: Record<string, [KnobValues, boolean][]> = {
  wave: [
    [{}, false],
    [{ wave: 1 }, false],
    [{ wave: 2 }, false],
  ],
  filter: [
    [{ cutoff: 250 }, false],
    [{ cutoff: 4000 }, false],
    [{ cutoff: 1000, resonance: 0.7 }, false],
  ],
  envelope: [
    [{ attack: 0.003, decay: 0.2, sustain: 0 }, false],
    [{ attack: 0.8, sustain: 0.9, release: 1.5 }, false],
  ],
  glide: [
    [{ glide: 0.12 }, true],
    [{ glide: 0.3 }, true],
  ],
  wobble: [
    [{ wobble: 0.6, wobbleRate: 1 }, false],
    [{ wobbleRate: 2 }, false],
  ],
  drive: [
    [{ drive: 0.7 }, false],
    [{ sub: 0.6 }, false],
    [{ subPath: 1 }, false],
    [{ subPath: 0 }, false],
  ],
  unison: [
    [{ voices: 2, detune: 0.6 }, false],
    [{ detune: 0.05 }, false],
  ],
}

describe('the sound lab steps (P6-T1)', () => {
  it('are the seven the phase plans, each showing its own Lab Synth knobs in range', () => {
    expect(LAB_STEPS.map((s) => s.id)).toEqual(Object.keys(WALKS))
    for (const step of LAB_STEPS) {
      expect(step.knobs.length, step.id).toBeGreaterThan(0)
      for (const [id, v] of Object.entries(labStart(step))) {
        const spec = LAB_SYNTH.knobs[id as keyof typeof LAB_SYNTH.knobs]
        expect(v, `${step.id}.${id}`).toBeGreaterThanOrEqual(spec.min)
        expect(v, `${step.id}.${id}`).toBeLessThanOrEqual(spec.max)
      }
    }
  })

  it('starts each step from the defaults plus its own start, so one step never carries into the next', () => {
    const glide = LAB_STEPS.find((s) => s.id === 'glide')!
    expect(labStart(glide)).toMatchObject({ glide: 0, wobble: 0, drive: 0, sub: 0, cutoff: 3000 })
  })

  for (const step of LAB_STEPS) {
    it(`${step.id}: each part passes on a note once its knobs are set, not before`, () => {
      let knobs = labStart(step)
      let part = 0
      for (const [i, [patch, legato]] of WALKS[step.id]!.entries()) {
        if (i > 0) expect(labAdvance(step, part, { knobs, legato }), `part ${i} early`).toBe(part)
        knobs = { ...knobs, ...patch }
        expect(labAdvance(step, part, { knobs, legato }), `part ${i}`).toBe(part + 1)
        part++
      }
      expect(part).toBe(step.challenge.length)
      expect(labAdvance(step, part, { knobs, legato: true })).toBe(part) // done stays done
    })
  }

  it('glide passes only on a legato note, as its line says', () => {
    const glide = LAB_STEPS.find((s) => s.id === 'glide')!
    const knobs = { ...labStart(glide), glide: 0.3 }
    expect(labAdvance(glide, 0, { knobs, legato: false })).toBe(0)
    expect(labAdvance(glide, 0, { knobs, legato: true })).toBe(1)
  })

  it('the sub step’s weight part needs the clean path, so “round” is true when it passes', () => {
    const drive = LAB_STEPS.find((s) => s.id === 'drive')!
    const knobs = { ...labStart(drive), drive: 0.8, sub: 0.8, subPath: 1 }
    expect(labAdvance(drive, 1, { knobs, legato: false })).toBe(1)
  })
})

describe('the sound editor (P6-T2)', () => {
  it('shows every Lab Synth knob once', () => {
    const shown = LAB_GROUPS.flatMap((g) => g.knobs)
    expect([...shown].sort()).toEqual(Object.keys(LAB_SYNTH.knobs).sort())
  })

  it('names every column and knob before it’s used: in a step, or in its column’s note', () => {
    const taught = new Set(LAB_STEPS.flatMap((s) => s.knobs))
    const words = LAB_STEPS.map((s) => `${s.title} ${s.intro}`)
      .join(' ')
      .toLowerCase()
    for (const g of LAB_GROUPS) {
      expect(words, g.title).toContain(g.title.toLowerCase())
      for (const k of g.knobs.filter((k) => !taught.has(k)))
        expect(g.help?.text ?? '', k).toContain(LAB_SYNTH.knobs[k]!.label)
    }
  })
})

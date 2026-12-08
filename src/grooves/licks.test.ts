import { describe, expect, it } from 'vitest'
import { scaleStep } from '../music/bend.ts'
import { chordOf, pc, scalePcs } from '../music/harmony.ts'
import { isItemId } from '../practice/items.ts'
import { STEPS_PER_BEAT } from './groove.ts'
import { fitsAt, lickChordAt, lickPitches, type Lick } from './lick.ts'
import { LICKS } from './licks.ts'
import { ELECTRO_FUNK_VAMP, GROOVES, NEO_SOUL_DRIFT, SOUL_GROOVE } from './library.ts'

// The blue notes over each mode, in semitones above the tonic: ♭3, ♭5 and ♭7 over major, ♭5
// over minor (where ♭3 and ♭7 are already the key's).
const BLUE = { major: [3, 6, 10], minor: [6] }

const chordTones = (l: Lick, step: number) => chordOf(lickChordAt(l, step), 0).tones
const ends = (l: Lick) => l.notes.map((n) => n.step + n.length)

/** Some three-note cell (its intervals and its rhythm) comes back later in the lick. */
function hasMotif({ notes }: Lick): boolean {
  const cell = (i: number) =>
    [0, 1]
      .map((k) => [
        notes[i + k + 1]!.semis - notes[i + k]!.semis,
        notes[i + k + 1]!.step - notes[i + k]!.step,
      ])
      .join()
  for (let i = 0; i + 2 < notes.length; i++)
    for (let j = i + 3; j + 2 < notes.length; j++) if (cell(i) === cell(j)) return true
  return false
}

describe.each(LICKS.map((l) => [l.name, l] as const))('%s', (_, l) => {
  it('has an id an item can use', () => {
    expect(l.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    expect(isItemId(`lick:${l.id}:C`)).toBe(true)
  })

  it('is one line in time order, inside its chords, at most two bars', () => {
    const beats = l.over.reduce((sum, c) => sum + c.beats, 0)
    expect(beats).toBeLessThanOrEqual(8)
    l.notes.forEach((n, i) => {
      expect(n.step).toBeGreaterThanOrEqual(0)
      expect(n.length).toBeGreaterThanOrEqual(1)
      expect(n.step + n.length).toBeLessThanOrEqual(beats * STEPS_PER_BEAT)
      const next = l.notes[i + 1]
      if (next) expect(n.step + n.length).toBeLessThanOrEqual(next.step)
    })
  })

  it('plays each note from its scale, its chord, the blue notes or a key from the next note', () => {
    const scale = scalePcs(l.scale, 0)
    l.notes.forEach((n, i) => {
      const next = l.notes[i + 1]
      const ok =
        scale.includes(pc(n.semis)) ||
        chordTones(l, n.step).includes(pc(n.semis)) ||
        BLUE[l.mode].includes(pc(n.semis)) ||
        (next !== undefined && Math.abs(next.semis - n.semis) === 1)
      expect(ok, `${l.id} note ${i}`).toBe(true)
    })
  })

  it('slides only from a held different key, and bends one scale step', () => {
    const scale = scalePcs(l.scale, 0)
    l.notes.forEach((n, i) => {
      if (n.glide) {
        const prev = l.notes[i - 1]!
        expect(prev.step + prev.length).toBe(n.step)
        expect(prev.semis).not.toBe(n.semis)
      }
      if (n.bend !== undefined) expect(n.bend).toBe(scaleStep(n.semis, scale, 1))
    })
  })

  it('has every slide, motif and target tag it earns, and only true ones', () => {
    const last = l.notes[l.notes.length - 1]!
    const facts = {
      slide: l.notes.some((n) => n.glide),
      blue: l.notes.some((n) => BLUE[l.mode].includes(pc(n.semis))),
      motif: hasMotif(l),
      target: last.step % STEPS_PER_BEAT === 0 && chordTones(l, last.step).includes(pc(last.semis)),
    }
    // blue is curated: a chromatic step into the next note isn't a blue note
    for (const tag of l.tags) expect(facts[tag], tag).toBe(true)
    for (const tag of ['slide', 'motif', 'target'] as const)
      expect(l.tags.includes(tag), tag).toBe(facts[tag])
  })

  it('breathes and syncopates: a rest inside it and a note off the beat', () => {
    expect(l.notes.slice(1).some((n, i) => n.step > ends(l)[i]!)).toBe(true)
    expect(l.notes.some((n) => n.step % STEPS_PER_BEAT !== 0)).toBe(true)
  })

  it('lists exactly the grooves it fits', () => {
    expect(l.grooves.length).toBeGreaterThan(0)
    expect(l.grooves).toEqual(GROOVES.filter((g) => fitsAt(l, g).length > 0).map((g) => g.id))
  })

  it('stays on the keyboard in all 12 keys', () => {
    for (let k = 0; k < 12; k++)
      for (const p of lickPitches(l, k)) {
        expect(p).toBeGreaterThanOrEqual(48)
        expect(p).toBeLessThanOrEqual(96)
      }
  })
})

describe('the library', () => {
  it('has about 20 licks with unique ids and names', () => {
    expect(LICKS.length).toBeGreaterThanOrEqual(18)
    expect(new Set(LICKS.map((l) => l.id)).size).toBe(LICKS.length)
    expect(new Set(LICKS.map((l) => l.name)).size).toBe(LICKS.length)
  })

  it('covers every tag, both markings and every groove several times', () => {
    const count = (f: (l: Lick) => boolean) => LICKS.filter(f).length
    for (const tag of ['slide', 'blue', 'motif', 'target'] as const)
      expect(
        count((l) => l.tags.includes(tag)),
        tag,
      ).toBeGreaterThanOrEqual(3)
    expect(count((l) => l.notes.some((n) => n.glide))).toBeGreaterThanOrEqual(3)
    expect(count((l) => l.notes.some((n) => n.bend !== undefined))).toBeGreaterThanOrEqual(3)
    // the swing grooves (P10-T4) have none: licks are on the 16th grid's swing
    for (const g of GROOVES.filter((g) => (g.swingUnit ?? 16) === 16))
      expect(
        count((l) => l.grooves.includes(g.id)),
        g.id,
      ).toBeGreaterThanOrEqual(3)
  })
})

describe('fitsAt', () => {
  const lick = (id: string) => LICKS.find((l) => l.id === id)!

  it('finds the beats where the chords under the lick are its own', () => {
    expect(fitsAt(lick('step-into-the-four'), ELECTRO_FUNK_VAMP)).toEqual([4])
    expect(fitsAt(lick('two-five-walk'), SOUL_GROOVE)).toEqual([8])
    expect(fitsAt(lick('pocket-pickup'), NEO_SOUL_DRIFT)).toEqual([0])
    // any beat inside the vamp's two bars of i7 that keeps the bar-long lick on it
    expect(fitsAt(lick('pocket-pickup'), ELECTRO_FUNK_VAMP)).toEqual([0, 1, 2, 3, 4])
  })

  it('turns down a start where a note is held into the next chord', () => {
    const held: Lick = {
      ...lick('fourth-curl'),
      over: [{ rn: 'i7', beats: 4 }],
      notes: [{ step: 0, length: 16, semis: 0 }],
    }
    // the vamp's i7 is beats 0 to 7: a 4-beat note must start by beat 4
    expect(fitsAt(held, ELECTRO_FUNK_VAMP)).toEqual([0, 1, 2, 3, 4])
  })

  it('takes a richer chord with the same tones but not another quality, mode or scale', () => {
    expect(fitsAt(lick('pocket-pickup'), NEO_SOUL_DRIFT)).not.toEqual([]) // i7 over i9
    expect(fitsAt(lick('ninth-bloom'), ELECTRO_FUNK_VAMP)).toEqual([]) // i9 over i7
    expect(fitsAt(lick('four-chord-answer'), NEO_SOUL_DRIFT)).toEqual([]) // IV7 over iv9
    expect(fitsAt(lick('curl-into-the-third'), ELECTRO_FUNK_VAMP)).toEqual([]) // major over minor
    expect(fitsAt({ ...lick('pocket-pickup'), scale: 'major' }, ELECTRO_FUNK_VAMP)).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import { checkVoicing, COMPING, moves, requiredTones } from '../analysis/comping.ts'
import { GROOVES } from '../grooves/library.ts'
import { chordOf, pc, type Chord } from './harmony.ts'
import { PROGRESSIONS } from './progressions.ts'
import { ghostNotes, ROOTLESS, rootless, SHELL, shells, voiceLead, VOICING } from './voicing.ts'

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
  it('packs a chord tonal lists past its 7th in pitch order (P10-T4)', () => {
    const voiced = (...rns: string[]) => voiceLead(rns.map((rn) => chordOf(rn, 0).tones))
    expect(voiced('Imaj7#11')).toEqual([[59, 64, 66, 67]]) // B E F♯ G, the ♯11 inside
    expect(voiced('Iadd9')).toEqual([[62, 64, 67, 72]]) // D E G C
    expect(voiced('ii11')).toEqual([[60, 64, 65, 67, 69]]) // C E F G A
    expect(voiced('ii7', 'V13')[1]).toEqual([59, 62, 64, 65, 69]) // B D E F A
  })

  it('voices as it did before the jazz voicings (P10-T1), in every key and two registers', () => {
    // fixed loops, so a groove added later doesn't move the checksum
    const fixed = [
      ['ii7', 'V7', 'Imaj7'],
      ['i7', 'iv7', 'v7', 'i7'],
      ['i9', 'bVII7'],
      ['IVmaj7', 'iii7', 'vi7', 'ii7', 'V7', 'I'],
      ['iiø7', 'V7', 'i7', 'bVImaj7'],
      ['I', 'vi', 'IV', 'V'],
      ['I/3', 'IV/5', '#iv°7', 'V7/ii', 'ii7'],
      ['i', 'bVII', 'bVI', 'V7'],
    ]
    let h = 2166136261 // FNV-1a over the voicings' JSON
    for (const rns of fixed)
      for (let tonic = 0; tonic < 12; tonic++)
        for (const low of [53, 60])
          for (const ch of JSON.stringify(
            voiceLead(
              rns.map((rn) => chordOf(rn, tonic).tones),
              low,
            ),
          ))
            h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
    expect(h.toString(16)).toBe('97d64255')
  })
})

// ii–V–I loops for the jazz voicings: major, with jazz colours, and minor
const IIVI = [
  ['ii7', 'V7', 'Imaj7'],
  ['ii7', 'V7alt', 'I6/9'],
  ['ii11', 'V7b9', 'Imaj7'],
  ['iiø7', 'V7b9', 'i6'],
]
const total = (a: readonly number[], b: readonly number[]) => moves(a, b).reduce((s, m) => s + m, 0)
const inRegister = (v: readonly number[], r: { low: number; span: number }) =>
  Math.min(...v) >= r.low && Math.max(...v) <= r.low + r.span
/** Semitones above the root of a chord's 3rd and its 7th (its 6th in a 6 chord). */
const guide = (c: Chord) => {
  const up = c.tones.map((t) => pc(t - c.root))
  return [up.find((s) => s === 3 || s === 4)!, up.find((s) => s === 10 || s === 11) ?? 9]
}
/** Every stack of these pitch classes, each the next one up, from `first` in the register. */
function stacks(pcs: readonly number[], r: { low: number; span: number }): number[][] {
  const out: number[][] = []
  for (let base = r.low; base <= r.low + r.span; base++) {
    if (pc(base) !== pcs[0]) continue
    const v = [base]
    for (const x of pcs.slice(1)) v.push(v.at(-1)! + (pc(x - v.at(-1)!) || 12))
    if (inRegister(v, r)) out.push(v)
  }
  return out
}

describe('shells (P10-T1)', () => {
  it('voice a ii–V–I as root, 3rd and 7th in either order, low and moving least, in all 12 keys', () => {
    for (const rns of IIVI)
      for (let tonic = 0; tonic < 12; tonic++) {
        const chords = rns.map((rn) => chordOf(rn, tonic))
        const voiced = shells(chords)
        voiced.forEach((v, i) => {
          const at = `${rns.join(' ')} in ${tonic}, chord ${i}`
          const c = chords[i]!
          const [third, seventh] = guide(c).map((s) => pc(c.root + s))
          expect(v, at).toHaveLength(3)
          expect(pc(v[0]!), at).toBe(c.root)
          expect([third, seventh].sort(), at).toEqual([pc(v[1]!), pc(v[2]!)].sort())
          expect(inRegister(v, SHELL), at).toBe(true)
          if (i === 0) return
          // the fewest semitones from the last: no other shell of this chord moves less
          const all = [
            ...stacks([c.root, third!, seventh!], SHELL),
            ...stacks([c.root, seventh!, third!], SHELL),
          ]
          const least = Math.min(...all.map((s) => total(voiced[i - 1]!, s)))
          expect(total(voiced[i - 1]!, v), at).toBe(least)
        })
      }
  })
})

describe('rootless (P10-T1)', () => {
  it('voice a ii–V–I as A and B in turn, rootless and moving least, in all 12 keys', () => {
    for (const rns of IIVI)
      for (let tonic = 0; tonic < 12; tonic++) {
        const chords = rns.map((rn) => chordOf(rn, tonic))
        const voiced = rootless(chords)
        const forms = voiced.map((v, i) => {
          const c = chords[i]!
          const [third, seventh] = guide(c)
          return pc(v[0]! - c.root) === third ? 'A' : pc(v[0]! - c.root) === seventh ? 'B' : '?'
        })
        const at = `${rns.join(' ')} in ${tonic}: ${forms.join('')}`
        expect(['ABA', 'BAB'], at).toContain(forms.join(''))
        voiced.forEach((v, i) => {
          expect(v, at).toHaveLength(4)
          expect(v.map(pc), at).not.toContain(chords[i]!.root)
          expect(inRegister(v, ROOTLESS), at).toBe(true)
          expect(Math.max(...v) - Math.min(...v), at).toBeLessThan(12) // close, one hand
          if (i === 0) return
          const pcs = v.map(pc)
          const all = [
            stacks(pcs, ROOTLESS),
            stacks([...pcs.slice(2), ...pcs.slice(0, 2)], ROOTLESS),
          ]
          const least = Math.min(...all.flat().map((s) => total(voiced[i - 1]!, s)))
          expect(total(voiced[i - 1]!, v), at).toBe(least)
        })
      }
  })

  it('stacks 3-5-7-9 and 7-9-3-5, the 6th for a 7th in a 6 chord, the 9th from the scale', () => {
    const [a] = rootless([chordOf('Imaj7', 0)], 60, 76) // Cmaj7's A, nearest the middle: E G B D
    expect(a).toEqual([64, 67, 71, 74])
    const [six] = rootless([chordOf('I6/9', 0)]) // E G A D, or A D E G
    expect([...six!.map(pc)].sort((x, y) => x - y)).toEqual([2, 4, 7, 9])
    const [m6] = rootless([chordOf('i6', 0)]) // E♭ G A D: Dorian's 9th
    expect([...m6!.map(pc)].sort((x, y) => x - y)).toEqual([2, 3, 7, 9])
    // the chord's own 9th, altered or not, and a ♮9 where it has none (B D F A♭, B D♯ F A♯, F A♭ C E)
    const sorted = (rn: string) =>
      rootless([chordOf(rn, 0)])[0]!
        .map(pc)
        .sort((x, y) => x - y)
    expect(sorted('V7b9')).toEqual([2, 5, 8, 11])
    expect(sorted('V7alt')).toEqual([3, 5, 10, 11])
    expect(sorted('iiø7')).toEqual([0, 4, 5, 8])
    // every jazz quality voices both ways on every root, in register
    for (const rn of ['I6/9', 'ii6', 'IVmaj7#11', 'ii11', 'V7b9', 'V7alt'])
      for (let tonic = 0; tonic < 12; tonic++) {
        expect(inRegister(rootless([chordOf(rn, tonic)])[0]!, ROOTLESS), rn).toBe(true)
        expect(inRegister(shells([chordOf(rn, tonic)])[0]!, SHELL), rn).toBe(true)
      }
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

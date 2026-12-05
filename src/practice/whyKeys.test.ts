import { describe, expect, it } from 'vitest'
import { drillOf } from './drills.ts'
import { whyMarks } from './whyKeys.ts'

/** The why's marks for a drill, as "name:degree", the chord played then the one asked. */
const marks = (item: string, heard: number[], right: number[]) =>
  whyMarks(drillOf(item) as Parameters<typeof whyMarks>[0], heard, right).map((m) =>
    m.map((k) => `${k.label}:${k.degree}`).join(' '),
  )

describe('whyMarks (P4-T22)', () => {
  it('marks the chord played, then the one asked, the 3rd in both', () => {
    expect(marks('chord:D:maj:root', [62, 65, 69], [69, 62, 66])).toEqual([
      'D:R F:3 A:5',
      'D:R F♯:3 A:5',
    ])
  })

  it('reads the asked chord from the drill, whatever voicing was played', () => {
    // E♭ G B♭ C alone reads as E♭6; F♯ A C E as F♯m7♭5
    expect(marks('chord:C:m7:any', [63, 67, 70, 71], [63, 67, 70, 72])[1]).toBe('E♭:3 G:5 B♭:7 C:R')
    expect(marks('chord:D:9:rootless', [66, 69, 73, 76], [66, 69, 72, 76])).toEqual([
      'F♯:3 A:5 C♯:7 E:9',
      'F♯:3 A:5 C:7 E:9',
    ])
  })

  it('gives the moved note its own degree and the played chord’s spelling', () => {
    expect(marks('chord:C:maj7:any', [60, 64, 67, 70], [60, 64, 67, 71])[0]).toBe(
      'C:R E:3 G:5 B♭:7',
    )
    expect(marks('chord:D:sus2:root', [62, 67, 69], [62, 64, 69])[0]).toBe('D:R G:ext A:5')
    expect(marks('chord:D:sus4:root', [62, 64, 69], [62, 67, 69])[0]).toBe('D:R E:9 A:5')
    expect(marks('chord:D:min:root', [62, 65, 68], [62, 65, 69])[0]).toBe('D:R F:3 A♭:5')
  })

  it('never spells with a double accidental', () => {
    // E♭ G♭ A reads as E♭dim (B♭♭), F♯ A♯ D as F♯aug (C♯♯)
    expect(marks('chord:Eb:min:root', [63, 66, 69], [63, 66, 70])[0]).toBe('E♭:R G♭:3 A:5')
    expect(marks('chord:F#:maj:root', [66, 70, 74], [66, 70, 73])[0]).toBe('F♯:R A♯:3 D:5')
  })
})

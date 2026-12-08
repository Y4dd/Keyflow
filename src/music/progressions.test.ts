import { describe, expect, it } from 'vitest'
import { isItemId } from '../practice/items.ts'
import { nextProgKey, PROG_KEYS, PROGRESSIONS, progItemsOf, progOf } from './progressions.ts'

describe('progressions', () => {
  it('has the six starting progressions, P8-T3’s four soul ones and P8-T4’s two slash ones, P10-T5’s four jazz-shape ones, each with a valid item ID in every key', () => {
    expect(PROGRESSIONS.map((p) => p.numerals.join(' '))).toEqual([
      'i7 IV7',
      'ii7 V7 Imaj7',
      'Imaj7 vi7 ii7 V7',
      'IVmaj7 iii7 ii7 Imaj7',
      'i7 iv7',
      'Imaj7 IVmaj7',
      'Imaj7 VI7 ii7 V7',
      'Imaj7 #i°7 ii7 V7',
      'iii7 VI7 ii7 V7',
      'Imaj7 I7 IVmaj7 #iv°7',
      'ii7 IV/5 Imaj7',
      'Imaj7 bVII/1',
      'ii7 V7 Imaj7',
      'iiø7 V7b9 i7',
      'ii9 V9 Imaj9',
      'iiø7 V7b9 i9',
    ])
    expect(PROGRESSIONS.slice(-4).map((p) => p.voicing)).toEqual([
      'shell',
      'shell',
      'rootless',
      'rootless',
    ])
    for (const p of PROGRESSIONS) for (const id of progItemsOf(p)) expect(isItemId(id)).toBe(true)
    expect(new Set(PROG_KEYS).size).toBe(12)
  })

  it('opens the grooves’ keys first', () => {
    expect(PROG_KEYS.slice(0, 4)).toEqual(['D', 'Eb', 'Db', 'F'])
  })

  it.each([
    // root, quality of each chord
    [
      'prog:dorian-vamp:D',
      [
        [2, 'm7'],
        [7, '7'],
      ],
    ],
    [
      'prog:ii-V-I:Bb',
      [
        [0, 'm7'],
        [5, '7'],
        [10, 'maj7'],
      ],
    ],
    [
      'prog:turnaround:C',
      [
        [0, 'maj7'],
        [9, 'm7'],
        [2, 'm7'],
        [7, '7'],
      ],
    ],
    [
      'prog:neo-descent:Eb',
      [
        [8, 'maj7'],
        [7, 'm7'],
        [5, 'm7'],
        [3, 'maj7'],
      ],
    ],
    [
      'prog:minor-iv:F#',
      [
        [6, 'm7'],
        [11, 'm7'],
      ],
    ],
    [
      'prog:maj-IV:Db',
      [
        [1, 'maj7'],
        [6, 'maj7'],
      ],
    ],
    [
      'prog:soul-VI7:C', // A7, the V7 of Dm7
      [
        [0, 'maj7'],
        [9, '7'],
        [2, 'm7'],
        [7, '7'],
      ],
    ],
    [
      'prog:passing-dim:Eb', // E°7 passing up from E♭ to Fm7
      [
        [3, 'maj7'],
        [4, 'dim7'],
        [5, 'm7'],
        [10, '7'],
      ],
    ],
    [
      'prog:soul-chain:F', // Am7 D7 Gm7 C7
      [
        [9, 'm7'],
        [2, '7'],
        [7, 'm7'],
        [0, '7'],
      ],
    ],
    [
      'prog:rising-dim:G', // Gmaj7 G7 Cmaj7, then C♯°7 rising toward G
      [
        [7, 'maj7'],
        [7, '7'],
        [0, 'maj7'],
        [1, 'dim7'],
      ],
    ],
  ])('%s transposes the numerals', (item, expected) => {
    const { chords } = progOf(item)
    expect(chords.map((c) => [c.root, c.quality])).toEqual(expected)
  })

  it('reports the key and its chord tones', () => {
    const { key, tonic, chords } = progOf('prog:ii-V-I:C')
    expect([key, tonic]).toEqual(['C', 0])
    expect(chords[1]!.tones).toEqual([7, 11, 2, 5]) // G7: G B D F
  })

  it.each([
    'prog:ii-V-I',
    'prog:ii-V-I:H',
    'prog:ii-V-I:Gb',
    'prog:nope:C',
    'chord:ii-V-I:C',
    'prog:ii-V-I:C:x',
  ])('rejects %s', (item) => expect(() => progOf(item)).toThrow())
})

describe('nextProgKey', () => {
  it('walks every key once in the curriculum order, coming round from B♭ to D', () => {
    const walk = [2]
    for (let i = 0; i < 12; i++) walk.push(nextProgKey(walk.at(-1)!))
    expect(walk).toEqual([2, 3, 1, 5, 0, 7, 9, 4, 11, 6, 8, 10, 2])
    expect(nextProgKey(-10)).toBe(3) // D, as any pitch class names it
  })
})

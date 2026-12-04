import { describe, expect, it } from 'vitest'
import { spansOf } from '../analysis/comping.ts'
import { PPQ } from './groove.ts'
import { laneAt, laneBlocks } from './lane.ts'

// One loop of the vamp (i7 for 8 beats, IV7 for 8) and of a four-chord soul loop, in C.
const vamp = spansOf(
  [
    { rn: 'i7', beats: 8 },
    { rn: 'IV7', beats: 8 },
  ],
  0,
  16 * PPQ,
)
const soul = spansOf(
  ['Imaj7', 'vi7', 'ii7', 'V7'].map((rn) => ({ rn, beats: 4 })),
  0,
  16 * PPQ,
)

describe('laneAt', () => {
  it('names the chord, the next and the whole beats left before the change', () => {
    expect(laneAt(soul, 0, true)).toEqual({ now: 0, next: 1, beats: 4 })
    expect(laneAt(soul, PPQ / 2, true)).toEqual({ now: 0, next: 1, beats: 4 })
    expect(laneAt(soul, 3 * PPQ, true)).toEqual({ now: 0, next: 1, beats: 1 })
    expect(laneAt(soul, 4 * PPQ, true)).toEqual({ now: 1, next: 2, beats: 4 })
    expect(laneAt(vamp, PPQ, true)).toEqual({ now: 0, next: 1, beats: 7 })
  })

  it('wraps to the first chord when it loops, and has no next on the last loop', () => {
    expect(laneAt(soul, 13 * PPQ, true)).toEqual({ now: 3, next: 0, beats: 3 })
    expect(laneAt(soul, 13 * PPQ, false)).toEqual({ now: 3, next: null, beats: 3 })
    expect(laneAt(soul, 17 * PPQ, true)).toEqual({ now: 0, next: 1, beats: 3 })
    expect(laneAt(soul, 17 * PPQ, false)).toEqual({ now: null, next: null, beats: 0 })
  })

  it('counts the count-in down to the first chord', () => {
    expect(laneAt(vamp, -4 * PPQ, true)).toEqual({ now: null, next: 0, beats: 4 })
    expect(laneAt(vamp, -1, true)).toEqual({ now: null, next: 0, beats: 1 })
  })
})

describe('laneBlocks', () => {
  it('lists the chords in a window, looping, none before tick 0', () => {
    expect(laneBlocks(vamp, -2 * PPQ, 20 * PPQ, true)).toEqual([
      { index: 0, start: 0, end: 8 * PPQ },
      { index: 1, start: 8 * PPQ, end: 16 * PPQ },
      { index: 0, start: 16 * PPQ, end: 24 * PPQ },
    ])
    expect(laneBlocks(soul, 15 * PPQ, 17 * PPQ, false)).toEqual([
      { index: 3, start: 12 * PPQ, end: 16 * PPQ },
    ])
  })
})

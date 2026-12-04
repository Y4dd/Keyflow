import { describe, expect, it } from 'vitest'
import { LOOP_MIN, loopBack, loopFrom, setEdge, snap } from './loop.ts'

describe('loopFrom', () => {
  it('orders a drag either way and keeps it inside the song', () => {
    expect(loopFrom(8, 3, 10)).toEqual({ start: 3, end: 8 })
    expect(loopFrom(-1, 12, 10)).toEqual({ start: 0, end: 10 })
  })

  it('is null for a loop too short to play', () => {
    expect(loopFrom(3, 3 + LOOP_MIN / 2, 10)).toBeNull()
  })
})

describe('setEdge', () => {
  it('sets one end at the playhead, keeping the other or using the song’s end', () => {
    expect(setEdge(null, 'start', 4, 10)).toEqual({ start: 4, end: 10 })
    expect(setEdge(null, 'end', 6, 10)).toEqual({ start: 0, end: 6 })
    expect(setEdge({ start: 2, end: 8 }, 'start', 5, 10)).toEqual({ start: 5, end: 8 })
    expect(setEdge({ start: 2, end: 8 }, 'end', 5, 10)).toEqual({ start: 2, end: 5 })
  })

  it('drops the other end when the new one passes it', () => {
    expect(setEdge({ start: 2, end: 5 }, 'start', 7, 10)).toEqual({ start: 7, end: 10 })
    expect(setEdge({ start: 6, end: 8 }, 'end', 4, 10)).toEqual({ start: 0, end: 4 })
  })
})

describe('snap', () => {
  it('moves to the nearest grid time within reach, else stays', () => {
    expect(snap(2.1, [0, 2, 4], 0.2)).toBe(2)
    expect(snap(3, [0, 2, 4], 0.2)).toBe(3)
    expect(snap(3.9, [0, 2, 4], 0.2)).toBe(4)
    expect(snap(3, [], 1)).toBe(3)
  })
})

describe('loopBack', () => {
  it('goes back to the start once the playhead reaches the end', () => {
    const loop = { start: 2, end: 5 }
    expect(loopBack(4.9, loop)).toBeNull()
    expect(loopBack(5, loop)).toBe(2)
    expect(loopBack(7, loop)).toBe(2) // a seek past the loop comes back into it
    expect(loopBack(1, loop)).toBeNull() // a seek before it plays on into it
    expect(loopBack(5, null)).toBeNull()
  })
})

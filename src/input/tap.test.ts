import { describe, expect, test } from 'vitest'
import { createHeldNotes } from '../analysis/recognize.ts'
import { createPedalTap, TAP_MS } from './tap.ts'
import type { InputEvent } from './types.ts'

const pedal = (down: boolean, time: number): InputEvent => ({
  kind: 'pedal',
  down,
  time,
  source: 'midi',
})
const on = (time: number): InputEvent => ({
  kind: 'noteOn',
  note: 60,
  velocity: 0.8,
  time,
  source: 'midi',
})
const off = (time: number): InputEvent => ({ kind: 'noteOff', note: 60, time, source: 'midi' })

/** Whether the last event ends a tap, in each pedal mode. */
function ends(...events: InputEvent[]) {
  const all = (['sustain', 'bend', 'glideHold'] as const).map((mode) => {
    const held = createHeldNotes(() => mode)
    const tap = createPedalTap(held)
    return events.map((e) => (held.apply(e), tap.ends(e))).at(-1)!
  })
  expect(new Set(all).size, 'the same in every pedal mode').toBe(1)
  return all[0]
}

describe('a pedal tap', () => {
  test('is down and up within the time, with no key down at the lift', () => {
    expect(ends(pedal(true, 0), pedal(false, TAP_MS))).toBe(true)
    expect(ends(pedal(true, 0), pedal(false, TAP_MS + 1))).toBe(false)
    // the foot may land before the last finger lifts
    expect(ends(on(0), pedal(true, 100), off(150), pedal(false, 300))).toBe(true)
    expect(ends(on(0), pedal(true, 100), pedal(false, 300))).toBe(false)
  })

  test('is not one with a note played under it', () => {
    expect(ends(pedal(true, 0), on(50), off(100), pedal(false, 200))).toBe(false)
  })

  test('needs its press seen: a lift alone, or after a reset, is nothing', () => {
    expect(ends(pedal(false, 0))).toBe(false)
    const tap = createPedalTap(createHeldNotes(() => 'sustain'))
    tap.ends(pedal(true, 0))
    tap.reset()
    expect(tap.ends(pedal(false, 100))).toBe(false)
    tap.ends(pedal(true, 200))
    expect(tap.ends(pedal(false, 300))).toBe(true)
  })
})

// A pedal tap: the foot's Enter, for a drill's Next (P2-T19, src/state/drills.ts) and for Start,
// Again and Next in Jam and Comp (P14-T1, src/state/step.ts).

import type { HeldNotes } from '../analysis/recognize.ts'
import type { InputEvent } from './types.ts'

/**
 * A pedal pressed and lifted within this long, with every key up by the lift, is a tap. Judged at
 * the lift, since a foot often lands before the last finger lifts (P2-T33).
 * shortcut: 600 ms is a guess (no real taps recorded); tune it from a dev-inspector fixture.
 */
export const TAP_MS = 600

/** Watches for taps over `held`, which takes each event first. */
export function createPedalTap(held: HeldNotes) {
  let downAt: number | null = null
  return {
    /** Takes each event while a tap would count; true when it's the lift that ends one. */
    ends(e: InputEvent): boolean {
      if (e.kind === 'noteOn') downAt = null // a note played under the pedal isn't a tap
      if (e.kind !== 'pedal') return false
      const from = downAt
      downAt = e.down ? e.time : null
      // after the lift, held notes are only keys down: the pedal no longer sustains any
      return !e.down && from !== null && e.time - from <= TAP_MS && !held.notes().length
    },
    /** A foot already down no longer counts. */
    reset() {
      downAt = null
    },
  }
}

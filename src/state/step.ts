// The one next step in Jam and Comp while nothing plays, decided here for both ways to take it with
// your hands on the keys, so they can't disagree: Enter (src/ui/GroovePanel.tsx) and a pedal tap
// (P14-T1). Enter falls back to Play and also stops what plays; the pedal does neither, since a
// pedal is for playing: it presses Start, Hear one, Again and Next, and only where one of them shows.

import { create } from 'zustand'
import { createHeldNotes } from '../analysis/recognize.ts'
import { createPedalTap } from '../input/tap.ts'
import type { InputEvent } from '../input/types.ts'
import { chartBlocker, groove, useGrooveStore } from './groove.ts'
import { licks, lickStep } from './licks.ts'
import { useShellStore } from './route.ts'
import { takes, useTakesStore } from './takes.ts'
import { idle, today } from './today.ts'

/**
 * Whether a pedal has been pressed, so the step's button names it.
 * shortcut: for this visit only, so a reload forgets it until the next press; save it if that's missed.
 */
export const usePedalStore = create<{ seen: boolean }>(() => ({ seen: false }))

/** The day's step (P7-T12, P13-T6), else the lick's, else the exercise's; null: Enter is Play's. */
export const nextStep = (route: string): (() => void) | null =>
  today.enter(route) ?? (lickStep() ? licks.play : takes.step())

/** Play is a Start, so the pedal's too: Comp's run, or a Today practice block with nothing to check. */
export function playIsStart(route: string): boolean {
  if (route === 'comp' && useGrooveStore.getState().prog !== null) return true
  const o = today.blockIn(route)?.opens
  return o?.route === 'jam' ? !o.exercise && !o.lick : o?.route === 'comp' && !o.prog
}

/** What a pedal tap does now, or null while the pedal is only a pedal. */
function pedalStep(): (() => void) | null {
  const route = location.hash.slice(2)
  if (route !== 'jam' && route !== 'comp') return null // a drill has its own tap (drills.ts)
  // a run's verdict is still to come, or the pedal's own drawer is open to try it in
  if (!idle() || useTakesStore.getState().checking || useShellStore.getState().drawer) return null
  // an unscored block has counted: you're playing freely there, and its Next is Enter's alone
  if (today.offer(route)) return null
  return nextStep(route) ?? (playIsStart(route) && !chartBlocker() ? groove.play : null)
}

// Tracked from load, so a key already down counts; keys only, whatever the pedal does.
const held = createHeldNotes(() => 'bend')
const tap = createPedalTap(held)

/**
 * The input-bus listener, subscribed in main.tsx. A foot down before the step showed is no tap, nor
 * one down on a held key: that's a note pedalled or bent, which can end key first. A drill's Next
 * allows that one, as its answer has just been played.
 */
export function handlePedal(e: InputEvent) {
  held.apply(e)
  if (e.kind !== 'pedal') return void tap.ends(e)
  if (e.down) usePedalStore.setState({ seen: true })
  const step = pedalStep()
  if (!step || (e.down && held.notes().length)) tap.reset()
  else if (tap.ends(e)) step()
}

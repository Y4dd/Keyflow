// The sound lab's state (P6-T1): the step open, the next challenge part, and the keys' sound while
// the lab shows. Loaded with the lab's panel, which calls enter() and leave() as it mounts and
// unmounts. Changes on a step or a passed part, never per note.

import { create } from 'zustand'
import { labAdvance, labStart, LAB_STEPS } from '../audio/presets/lab.ts'
import type { PresetId } from '../audio/presets/types.ts'
import type { KeyboardLayout } from '../audio/zones.ts'
import { inputBus } from '../input/bus.ts'
import type { InputEvent } from '../input/types.ts'
import { audio, useAudioStore } from './audio.ts'
import { startSettings } from './settings.ts'

export const LAB: PresetId = 'lab-synth'
/** The step after the seven (P6-T2): every knob, and your saved sounds. */
export const EDITOR = LAB_STEPS.length
/** Then Match this sound (P6-T7): a target plays, you turn the knobs to it. */
export const MATCH_STEP = EDITOR + 1

export const useLabStore = create<{ step: number; part: number; done: readonly number[] }>(() => ({
  step: 0,
  part: 0,
  /** Steps whose challenge was played through this visit. */
  done: [],
}))

// shortcut: which steps were played through lasts the visit; store it if the lab grows a
// progress view.
/** The layout before the lab took the keys, put back as it closes. */
let before: KeyboardLayout | null = null
let entry = 0
// shortcut: the first lab visit per page load opens its step, resetting Lab Synth to that step's
// start, unless it came in on the editor (the drawer's "Shape it" link); a sound worth keeping is
// saved under Your sound. Keep unsaved knobs too if losing them surprises anyone.
let opened = false
let keep = false
const held = new Set<number>()
let unsubscribe: (() => void) | null = null

/** Input bus listener: a note heard while a part's test holds passes it. */
function handle(e: InputEvent) {
  if (e.kind === 'noteOff') held.delete(e.note)
  if (e.kind !== 'noteOn') return
  const legato = held.size > 0
  held.add(e.note)
  const audioState = useAudioStore.getState()
  // Unheard, or heard on another sound (the drawer can pick one in the lab): it passes nothing.
  const { status, layout } = audioState
  if (status !== 'running' || layout.main.presetId !== LAB || layout.split) return
  const { step, part, done } = useLabStore.getState()
  const s = LAB_STEPS[step]
  if (!s) return // the editor has no challenge
  const next = labAdvance(s, part, { knobs: audioState.knobs[LAB], legato })
  if (next === part) return
  const finished = next === s.challenge.length && !done.includes(step)
  useLabStore.setState({ part: next, done: finished ? [...done, step] : done })
}

export const lab = {
  /**
   * The keys play Lab Synth over the whole keyboard (the split off), once saved settings are in,
   * so what's put back is the saved layout. The first visit opens the step.
   * shortcut: a tab closed or reloaded in the lab keeps Lab Synth and the split off in saved
   * settings, and the next visit to the lab then takes that as the layout to put back; save the
   * layout from before the lab (or restore it on pagehide) if that surprises anyone.
   */
  enter() {
    const mine = ++entry
    unsubscribe ??= inputBus.subscribe(handle)
    void startSettings().then(() => {
      if (mine !== entry) return
      before = useAudioStore.getState().layout
      audio.setSplit(false)
      audio.setZonePreset('main', LAB)
      if (!opened) lab.open(useLabStore.getState().step)
    })
  },

  /** Puts the keys back; after keepSound(), Lab Synth stays the main sound. */
  leave() {
    entry++
    unsubscribe?.()
    unsubscribe = null
    held.clear()
    if (before) {
      audio.setSplit(before.split)
      audio.setZonePreset('main', keep ? LAB : before.main.presetId)
    }
    before = null
    keep = false
  },

  /** The lab's last step: the next leave keeps the sound you built on the keys. */
  keepSound() {
    keep = true
  },

  /** Opens a step from its start patch, its challenge from the top; the editor and the game keep the knobs. */
  open(step: number) {
    const s = LAB_STEPS[step]
    if (!s && step !== EDITOR && step !== MATCH_STEP) return
    opened = true
    useLabStore.setState({ step, part: 0 })
    if (s) for (const [id, value] of Object.entries(labStart(s))) audio.setKnob(LAB, id, value)
  },
}

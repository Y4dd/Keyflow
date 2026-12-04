// Ear prompts (P4-T4): plays an ear drill's cue through the engine's own EP keys, never the
// input bus, so the prompt can't answer itself, light the keys or land in a take. The drill
// store calls it as an ear drill starts, resumes, replays or ends.

import type { CueNote } from '../practice/ear/shell.ts'
import { audio, useAudioStore } from './audio.ts'
import { groove, useGrooveStore } from './groove.ts'

let stopCue: (() => void) | null = null
let run = 0

export const ear = {
  /**
   * Plays a prompt from the top, stopping the one before and a groove (its key would clash).
   * Resolves with how many ms after the call it started (the engine loading, the context
   * resuming); never resolves if it was stopped first or sound can't start.
   */
  play(cue: readonly CueNote[]): Promise<number> {
    ear.stop()
    if (useGrooveStore.getState().playing) groove.stop()
    const r = run
    const asked = performance.now()
    void audio.start() // not awaited: it may never settle without a gesture
    // once the context runs: the engine's own state is set before the store hears of it
    return new Promise((resolve) => {
      const go = () => {
        const engine = audio.engine()
        if (r !== run || useAudioStore.getState().status !== 'running' || !engine) return false
        stopCue = engine.playCue(cue)
        resolve(performance.now() - asked)
        return true
      }
      if (go()) return
      const off = useAudioStore.subscribe(() => (go() || r !== run) && off())
    })
  },
  /** Stops the prompt and releases its notes. */
  stop() {
    run++
    stopCue?.()
    stopCue = null
  },
}

// Ear prompts (P4-T4): plays an ear drill's cue through the engine's own prompt sound, never the
// input bus, so the prompt can't answer itself, light the keys or land in a take. The drill
// store calls it as an ear drill starts, resumes, replays or ends.

import { create } from 'zustand'
import type { Engine } from '../audio/tone/engine.ts'
import type { Drill } from '../practice/drills.ts'
import { audio, useAudioStore } from './audio.ts'
import { groove, grooveOf, useGrooveStore } from './groove.ts'

/** How long a prompt waits for the piano to load before it plays on EP Keys instead. */
export const PIANO_WAIT_MS = 3000

export interface EarState {
  /** The Grand Piano's files (P4-T15's pick): coming in, in, or one failed (EP Keys plays); absent until first asked for. */
  piano?: 'loading' | 'ready' | 'failed'
}

export const useEarStore = create<EarState>(() => ({}))

/** Starts loading the piano and settles once it can play, failed, or the wait is over. */
function load(engine: Engine): Promise<unknown> {
  const loaded = engine.loadCue('grand-piano') // the same promise every call: built once
  if (!useEarStore.getState().piano) {
    useEarStore.setState({ piano: 'loading' })
    void loaded.then((ok) => useEarStore.setState({ piano: ok ? 'ready' : 'failed' }))
  }
  return Promise.race([loaded, new Promise((r) => setTimeout(r, PIANO_WAIT_MS))])
}

type Prompt = Pick<Drill & { kind: 'ear' }, 'cue' | 'loop'>

/**
 * A find-the-key groove (P4-T5), straight on the engine's player, not through the groove store:
 * Jam's and Comp's choices (a progression, two hands) stay out of it, and nothing shows it playing.
 * shortcut: it plays through the groove mix, so a part muted there is muted here too.
 */
function playLoop(engine: Engine, loop: NonNullable<Prompt['loop']>): () => void {
  const g = grooveOf(loop.groove)
  const player = engine.groove()
  player.play({ groove: g, tonic: loop.tonic, bpm: g.tempo, loop: true, countIn: false }, () => {})
  return () => {
    player.stop()
    engine.setTempo(useGrooveStore.getState().bpm) // a synced wobble follows Jam's tempo again
  }
}

let stopCue: (() => void) | null = null
let run = 0

export const ear = {
  /**
   * Plays a prompt from the top, stopping the one before and a groove (its key would clash).
   * Resolves with how many ms after the call it started (the engine loading, the context
   * resuming, the piano loading); never resolves if it was stopped first or sound can't start.
   */
  play({ cue, loop }: Prompt): Promise<number> {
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
        void (loop ? Promise.resolve() : load(engine)).then(() => {
          if (r !== run) return
          stopCue = loop ? playLoop(engine, loop) : engine.playCue(cue, 'grand-piano')
          resolve(performance.now() - asked)
        })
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

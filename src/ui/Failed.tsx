// What shows where a screen failed (App.tsx, main.tsx): a view whose file didn't load, or a screen
// that threw as it drew. A throw also stops what was sounding, so nothing drones behind the line.
// shortcut: React catches only drawing and effect errors, so a throw in a canvas frame, a click
// or a promise stops no sound (nor blanks the page); catch those if one is ever seen to drone.

import { Component, type ReactNode } from 'react'
import { audio } from '../state/audio.ts'
import { calibration } from '../state/calibration.ts'
import { drills } from '../state/drills.ts'
import { groove, useGrooveStore } from '../state/groove.ts'
import { library } from '../state/library.ts'
import { song } from '../state/song.ts'

export function Failed({ line, box = 'card load-failed' }: { line: string; box?: string }) {
  return (
    <div className={box} role="alert" data-testid="load-failed">
      <p>{line}</p>
      <button type="button" onClick={() => location.reload()}>
        Reload
      </button>
    </div>
  )
}

/**
 * Stops what can outlive the screen that failed (a view's own players stop as it unmounts). The
 * engine's notes go last, once nothing is left to play more.
 */
function silence() {
  const stops = [
    () => drills.pause(), // its prompt and timers; unlike stop, it rates nothing
    () => calibration.cancel(), // its clicks don't go through the instruments
    () => library.stop(),
    () => song.pause(),
    () => audio.drop(), // a press that waits for sound
    () => useGrooveStore.getState().playing && groove.stop(),
    () => audio.engine()?.releaseAll(),
  ]
  // each on its own: the state that broke the screen may break one of these too
  for (const stop of stops) {
    try {
      stop()
    } catch (err) {
      console.error('Keyflow: could not stop a sound', err)
    }
  }
}

/** Its children, or the line once one of them throws as it draws. React logs the error itself. */
export class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    silence()
    // A groove a run's end had already set off (Hear it) starts after the call above, so stop once
    // more. shortcut: one later than this would play on.
    setTimeout(silence, 500)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <Failed line="Something went wrong on this screen. Reload the page." />
  }
}

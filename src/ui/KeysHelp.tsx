import { Fragment, useState, useSyncExternalStore } from 'react'
import { Note } from 'tonal'
import { computerKeyboard } from '../state/input.ts'
import { useMidiStore } from '../state/midi.ts'
import { useViewStore, view } from '../state/view.ts'
import { useSettled } from '../state/setup.ts'
import { Fold } from './SetupSteps.tsx'

const keys = (letters: string) =>
  letters.split(' ').map((k, i) => (
    <Fragment key={k}>
      {i > 0 && ' '}
      <kbd>{k}</kbd>
    </Fragment>
  ))

const HEIGHTS = [200, 220, 240]

// shortcut: the keyboard-height taste round (P2-T24), not saved; the pick becomes --keys-height
// in index.css and these chips go.
function KeysHeight() {
  const root = document.documentElement.style
  const [height, setHeight] = useState(
    () => parseInt(root.getPropertyValue('--keys-height')) || 220,
  )
  return (
    <div className="chips keys-height" role="radiogroup" aria-labelledby="keys-height">
      <span id="keys-height">Keyboard height</span>
      {HEIGHTS.map((h) => (
        <label key={h} className="chip">
          <input
            type="radio"
            name="keys-height"
            checked={height === h}
            onChange={() => {
              root.setProperty('--keys-height', `${h}px`)
              setHeight(h)
            }}
          />
          {h}px
        </label>
      ))}
    </div>
  )
}

/** Setup's computer-key help, shown open only while no MIDI keyboard is connected. */
export function KeysHelp() {
  // Changes only on Z/X, never per note.
  const base = useSyncExternalStore(computerKeyboard.subscribe, computerKeyboard.getBaseNote)
  const letters = useViewStore((s) => s.keyLetters)
  const chordName = useViewStore((s) => s.chordName)
  const connected = useMidiStore((s) => s.status === 'granted' && s.inputs.length > 0)
  const folded = useSettled()
  return (
    <section className="card" aria-labelledby="keys-tab" data-folded={folded || undefined}>
      <h2 className="tab" id="keys-tab">
        Computer keys
      </h2>
      <Fold
        folded={folded}
        name="computer keys"
        state={
          letters === chordName
            ? `Letters and chord names ${letters ? 'on' : 'off'}`
            : `Letters ${letters ? 'on' : 'off'}, chord names ${chordName ? 'on' : 'off'}`
        }
      >
        <details className="keys-help" open={!connected}>
          <summary>No keyboard at hand?</summary>
          <p>
            Click or touch the keys at the bottom, or use your computer keys: the home row (
            {keys("A S D F G H J K L ; '")}) plays the white keys and the row above (
            {keys('W E T Y U O P')}) the black keys. {keys('Z')} and {keys('X')} shift the octave;
            they now play{' '}
            <span data-testid="computer-range">
              {Note.fromMidiSharps(base)} to {Note.fromMidiSharps(base + 17)}
            </span>
            .
          </p>
        </details>
        <label className="check keys-letters">
          <input
            type="checkbox"
            checked={letters}
            onChange={(e) => view.setKeyLetters(e.target.checked)}
          />
          Show the computer-key letters on the keys
        </label>
        <label className="check keys-letters">
          <input
            type="checkbox"
            checked={chordName}
            onChange={(e) => view.setChordName(e.target.checked)}
          />
          Name the chord or interval you play, above the keys
        </label>
        <KeysHeight />
      </Fold>
    </section>
  )
}

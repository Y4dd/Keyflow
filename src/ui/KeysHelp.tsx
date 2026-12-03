import { Fragment, useSyncExternalStore } from 'react'
import { Note } from 'tonal'
import { computerKeyboard } from '../state/input.ts'
import { keyboardConnected, useMidiStore } from '../state/midi.ts'
import { useViewStore, view } from '../state/view.ts'

const keys = (letters: string) =>
  letters.split(' ').map((k, i) => (
    <Fragment key={k}>
      {i > 0 && ' '}
      <kbd>{k}</kbd>
    </Fragment>
  ))

/**
 * Setup's Keyboard card's own settings (P2-T38, review D2): the computer-key help while no MIDI
 * keyboard is connected, then the two checkboxes for what the keys and the readout show.
 */
export function KeysHelp() {
  // Changes only on Z/X, never per note.
  const base = useSyncExternalStore(computerKeyboard.subscribe, computerKeyboard.getBaseNote)
  const letters = useViewStore((s) => s.keyLetters)
  const chordName = useViewStore((s) => s.chordName)
  const connected = useMidiStore(keyboardConnected)
  return (
    <div className="keys-help">
      {!connected && (
        <p className="muted">
          No keyboard at hand? Click the keys at the bottom, or use your computer keys: the home row
          ({keys("A S D F G H J K L ; '")}) plays the white keys and the row above (
          {keys('W E T Y U O P')}) the black keys. {keys('Z')} and {keys('X')} shift the octave;
          they now play{' '}
          <span data-testid="computer-range">
            {Note.fromMidiSharps(base)} to {Note.fromMidiSharps(base + 17)}
          </span>
          .
        </p>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={letters}
          onChange={(e) => view.setKeyLetters(e.target.checked)}
        />
        Computer-key letters without a keyboard
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={chordName}
          onChange={(e) => view.setChordName(e.target.checked)}
        />
        Name the chord or interval you play
      </label>
    </div>
  )
}

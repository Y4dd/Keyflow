import { useRef, useState } from 'react'
import { BPM_RANGE, songTempo, useSongTempoStore } from '../state/songTempo.ts'

// The Song view's tempo line (P5-T4): the tempo heard in the song, offered as a guess to check
// (P14-T9), which the user can type or tap, and the grid lined up with the music: moved 10 ms at a time, and beat 1 moved a beat at a time.
// The waveform draws the grid and the loop snaps to it. The grid comes back with the same file
// (songMemory.ts).

/** One press of Earlier or Later, s: a hop of the estimate's envelope is 5 ms, a nudge two. */
const NUDGE = 0.01
const bpmText = (bpm: number) => bpm.toFixed(1)

export function SongTempo() {
  const { grid, guess, taps } = useSongTempoStore()
  // once typed in, the field shows what's typed until it loses focus, so a half-typed tempo isn't overwritten
  const [typed, setTyped] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  // the grid's fine corrections, which most songs never need once the tempo is right, stay folded
  const [aligning, setAligning] = useState(false)
  if (!grid || !guess) return null
  const changed = grid.bpm !== guess.bpm || grid.offset !== guess.offset

  return (
    <div className="song-tempo" data-testid="song-tempo">
      <label className="field">
        Tempo
        <input
          ref={field}
          type="number"
          inputMode="decimal"
          min={BPM_RANGE[0]}
          max={BPM_RANGE[1]}
          step={0.1}
          value={typed ?? bpmText(grid.bpm)}
          onChange={(e) => {
            setTyped(e.target.value)
            const bpm = e.target.valueAsNumber
            if (bpm >= BPM_RANGE[0] && bpm <= BPM_RANGE[1]) songTempo.setBpm(bpm)
          }}
          onBlur={() => setTyped(null)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <span className="muted">BPM</span>
      </label>
      {/* at the row's end (CSS order), so it holds still as the row swaps its buttons; first in the
          DOM, so Tab reaches what it reveals next */}
      <button
        type="button"
        className="song-align"
        aria-expanded={aligning}
        onClick={() => {
          useSongTempoStore.setState({ taps: [] }) // Tap goes, and its "Keep tapping" with it
          setAligning(!aligning)
        }}
      >
        Line up the grid
      </button>
      {/* the row holds the tempo's fixes or, asked for, the grid's: both at once don't fit at 1280 */}
      {!aligning && (
        <>
          {/* timed on the press, where the beat is; a key's click (detail 0) counts as one */}
          <button
            type="button"
            onPointerDown={(e) => songTempo.tap(e.timeStamp)}
            onClick={(e) => e.detail === 0 && songTempo.tap(e.timeStamp)}
          >
            Tap
          </button>
          {/* the estimate can land an octave off (see tempo.ts): one press puts it right */}
          <button type="button" onClick={() => songTempo.scale(1 / 2)}>
            Half
          </button>
          <button type="button" onClick={() => songTempo.scale(2)}>
            Double
          </button>
        </>
      )}
      {aligning && (
        <>
          <div className="song-nudge" role="group" aria-labelledby="song-grid-label">
            <span className="chips-label" id="song-grid-label">
              Grid
            </span>
            <button
              type="button"
              aria-label="Grid 10 ms earlier"
              onClick={() => songTempo.nudge(-NUDGE)}
            >
              Earlier
            </button>
            <button
              type="button"
              aria-label="Grid 10 ms later"
              onClick={() => songTempo.nudge(NUDGE)}
            >
              Later
            </button>
          </div>
          <div className="song-nudge" role="group" aria-labelledby="song-beat1-label">
            <span className="chips-label" id="song-beat1-label">
              Beat 1
            </span>
            <button
              type="button"
              aria-label="Beat 1 a beat earlier"
              onClick={() => songTempo.shiftDownbeat(-1)}
            >
              Earlier
            </button>
            <button
              type="button"
              aria-label="Beat 1 a beat later"
              onClick={() => songTempo.shiftDownbeat(1)}
            >
              Later
            </button>
          </div>
        </>
      )}
      {changed && (
        <button
          type="button"
          onClick={(e) => {
            // the button goes with the change: keep the keyboard's place on the tempo
            if (document.activeElement === e.currentTarget) field.current?.focus()
            songTempo.reset()
          }}
        >
          Back to {bpmText(guess.bpm)}
        </button>
      )}
      <p className="muted" aria-live="polite">
        {taps.length > 0 && taps.length < 4
          ? `Keep tapping: ${4 - taps.length} more.`
          : grid === guess && !aligning
            ? 'A guess: play the song and tap along to check it.'
            : ''}
      </p>
    </div>
  )
}

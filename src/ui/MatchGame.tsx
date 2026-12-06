import { useEffect } from 'react'
import { LAB_STEPS } from '../audio/presets/lab.ts'
import { audio, useAudioStore } from '../state/audio.ts'
import { LAB, useLabStore } from '../state/lab.ts'
import { match, useMatchStore } from '../state/match.ts'
import { NextIcon } from './icons.tsx'
import { Knobs } from './SoundPanel.tsx'

/**
 * Match this sound (P6-T7), the lab's last chip: a sound plays, you turn one knob (later two)
 * until yours sounds the same, and Check says which way to turn, never where to stop.
 */
export function MatchGame() {
  const { round, heard, line, result, marks } = useMatchStore()
  const missed = Object.values(marks).some((m) => m.misses > 0)
  useEffect(() => {
    // your own knobs come back when the game closes, unless a step is opening its own patch
    const before = { ...useAudioStore.getState().knobs[LAB] }
    void match.next()
    return () => {
      // shortcut: a reload or closed tab mid-round keeps the round's knobs as your saved Lab
      // Synth (this restore runs only on unmount); keep `before` for a pagehide restore if it bites.
      match.close()
      if (LAB_STEPS[useLabStore.getState().step]) return
      for (const [id, value] of Object.entries(before)) audio.setKnob(LAB, id, value)
    }
  }, [])
  if (!round) return null
  const asks = round.context.asks
  const them = asks.length > 1 ? 'the two knobs' : 'the knob'

  return (
    <div className="lab-body match" data-testid="match">
      <div className="lab-learn">
        <h3 className="lab-title">Match the sound</h3>
        <p className="lab-intro">
          Hear the sound, then turn {them} below until yours sounds the same. Play the keys, or Hear
          yours, to compare.
        </p>
        <Knobs presetId={LAB} only={asks} />
      </div>
      <div className="lab-try">
        {/* the stage's one line: a direction after a miss, or how the round ended */}
        <div className="match-line" role="status">
          {result === 'right' ? (
            <p className="match-act">That’s it: yours matches.</p>
          ) : result === 'shown' ? (
            <>
              <p className="match-act">That’s the sound, on your knobs now.</p>
              <p>The next round asks it again, from somewhere else.</p>
            </>
          ) : line ? (
            <>
              <p className="match-act">{line.act}</p>
              {line.also && <p>{line.also}</p>}
            </>
          ) : null}
        </div>
        <div className="actions">
          <button
            type="button"
            className={!heard && !result ? 'primary' : undefined}
            onClick={() => void match.hear('target')}
          >
            Hear the sound
          </button>
          <button type="button" onClick={() => void match.hear('yours')}>
            Hear yours
          </button>
          {result ? (
            <button type="button" className="primary" onClick={() => void match.next()}>
              <NextIcon />
              Next sound
            </button>
          ) : (
            <>
              <button
                type="button"
                className={heard ? 'primary' : undefined}
                disabled={!heard}
                title={heard ? undefined : 'Hear the sound first.'}
                onClick={match.check}
              >
                Check
              </button>
              {missed && (
                <button type="button" onClick={match.show}>
                  Show me
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

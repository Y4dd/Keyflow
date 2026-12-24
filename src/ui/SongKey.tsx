import type { Key } from '../music/harmony.ts'
import { keyName } from '../music/spelling.ts'
import { songKey, useSongKeyStore } from '../state/songKey.ts'

// The Song view's key line (P5-T3): the song's three likeliest keys as chips to pick from, and any
// other key from a menu. The estimate is a suggestion; the user's pick is the key, which comes
// back with the same file (songMemory.ts); a new song starts over.

const label = (k: Key) => `${keyName(k)} ${k.mode}`
const id = (k: Key) => `${k.tonic}-${k.mode}`
const ALL: Key[] = (['major', 'minor'] as const).flatMap((mode) =>
  Array.from({ length: 12 }, (_, tonic) => ({ tonic, mode })),
)

export function SongKey() {
  const { status, guesses, confirmed } = useSongKeyStore()
  // a pick outside the guesses gets its own chip, so the choice always shows
  const chips: Key[] = [...guesses]
  if (confirmed && !chips.some((k) => id(k) === id(confirmed))) chips.push(confirmed)

  return (
    <div className="song-key" data-testid="song-key" data-status={status}>
      <span className="chips-label" id="song-key-label">
        Key
      </span>
      {status === 'working' || status === 'idle' ? (
        <p className="muted" aria-live="polite">
          Listening for the key…
        </p>
      ) : (
        <>
          <div className="chips" role="radiogroup" aria-labelledby="song-key-label">
            {chips.map((k) => (
              <label key={id(k)} className="chip">
                <input
                  type="radio"
                  name="song-key"
                  checked={confirmed !== null && id(confirmed) === id(k)}
                  onChange={() => songKey.confirm(k)}
                />
                {label(k)}
              </label>
            ))}
          </div>
          <label className="field">
            Another key
            <select
              value=""
              onChange={(e) => {
                songKey.confirm(ALL.find((k) => id(k) === e.target.value) ?? null)
                e.currentTarget.blur() // a focused menu takes the computer keys
              }}
            >
              <option value="">Choose…</option>
              {ALL.map((k) => (
                <option key={id(k)} value={id(k)}>
                  {label(k)}
                </option>
              ))}
            </select>
          </label>
          <p className="muted" aria-live="polite">
            {confirmed
              ? `Solo in ${label(confirmed)} pentatonic.`
              : guesses.length > 0
                ? 'The likeliest first. Pick the one that sounds like home, to record over the song.'
                : 'Couldn’t hear a key in this one. Choose it yourself, to record over the song.'}
          </p>
        </>
      )}
    </div>
  )
}

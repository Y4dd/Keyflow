import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { LAB_GROUPS } from '../audio/presets/lab.ts'
import { cleanName, NAME_MAX } from '../audio/presets/user.ts'
import { useAudioStore } from '../state/audio.ts'
import { LAB } from '../state/lab.ts'
import { named, sounds, soundOf, useSoundsStore } from '../state/sounds.ts'
import { HelpTip } from './HelpTip.tsx'
import { TrashIcon } from './icons.tsx'
import { Knobs, SavedSounds } from './SoundPanel.tsx'

/**
 * The lab's last chip (P6-T2): every Lab Synth knob at once, then your sounds: save the knobs
 * under a name, play a saved one, and share one as a file.
 */
export function SoundEditor({ groove }: { groove: ReactNode }) {
  const list = useSoundsStore((s) => s.list)
  const message = useSoundsStore((s) => s.message)
  const current = useAudioStore((s) => soundOf(list, s.knobs[LAB]))
  const [name, setName] = useState(current?.name ?? '')
  // A sound put on the knobs (a chip, an import, a save) puts its name in the field.
  const [shown, setShown] = useState(current)
  if (current !== shown) {
    setShown(current)
    if (current) setName(current.name)
  }
  const clean = cleanName(name)
  const taken = clean ? named(list, clean) : undefined
  const unchanged = !!current && taken === current && current.name === clean

  const [asking, setAsking] = useState(false)
  if (asking && !current) setAsking(false) // the knobs moved off the sound asked about
  const keepRef = useRef<HTMLButtonElement>(null)
  const deleteRef = useRef<HTMLButtonElement>(null)
  const importRef = useRef<HTMLButtonElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const askTitle = useId()
  const nameId = useId()
  const wasAsking = useRef(false)
  useEffect(() => {
    // Keep first, the safe side; answered, focus goes back to Delete, or to Import once it's gone.
    if (asking) keepRef.current?.focus()
    // only focus the question took with it: a knob moved meanwhile keeps its own
    else if (wasAsking.current && document.activeElement === document.body)
      (deleteRef.current ?? importRef.current)?.focus()
    wasAsking.current = asking
  }, [asking])

  return (
    <div className="lab-editor">
      <div className="lab-groups">
        {LAB_GROUPS.map((g) => (
          <section key={g.title} className="lab-group" aria-label={g.title}>
            <div className="lab-group-head">
              <h3 className="chips-label">{g.title}</h3>
              {g.help && <HelpTip {...g.help} />}
            </div>
            <Knobs presetId={LAB} only={g.knobs} />
            {g.knobs.includes('wobble') && groove}
          </section>
        ))}
        <section className="lab-group lab-yours" aria-label="Your sounds">
          <h3 className="chips-label">
            <label htmlFor={nameId}>Name your sound</label>
          </h3>
          <form
            className="lab-save"
            onSubmit={(e) => {
              e.preventDefault()
              if (!clean || unchanged) return
              // Save turns into a disabled Saved, which drops a keyboard user's focus: back to the name
              void sounds.save(clean).then(() => {
                if (document.activeElement === document.body) nameRef.current?.focus()
              })
            }}
          >
            <div className="lab-name">
              <input
                id={nameId}
                ref={nameRef}
                type="text"
                value={name}
                maxLength={NAME_MAX}
                placeholder="Night Bus"
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setName(e.target.value)}
              />
              <button
                type="submit"
                className={clean && !unchanged ? 'primary' : undefined}
                disabled={!clean || unchanged}
              >
                {unchanged ? 'Saved' : taken ? 'Replace' : current ? 'Rename' : 'Save'}
              </button>
            </div>
          </form>
          <div className="lab-load">
            <SavedSounds label="Load" />
            {current && !asking && (
              <button
                type="button"
                ref={deleteRef}
                className="remove"
                aria-label={`Delete ${current.name}`}
                title={`Delete ${current.name}`}
                onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()}
                onClick={() => {
                  useSoundsStore.setState({ message: null }) // room for the question
                  setAsking(true)
                }}
              >
                <TrashIcon />
              </button>
            )}
          </div>
          {asking && current ? (
            // Inline, not window.confirm, which blocks the page's scripts while it's open.
            <div
              className="actions take-confirm"
              role="group"
              aria-labelledby={askTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.repeat) e.preventDefault()
                if (e.key !== 'Escape') return
                e.stopPropagation()
                setAsking(false)
              }}
            >
              {/* the select above names it */}
              <span id={askTitle}>Delete it for good?</span>
              <button type="button" ref={keepRef} onClick={() => setAsking(false)}>
                Keep
              </button>
              <button
                type="button"
                className="remove"
                // the question goes once the delete is done (or has failed, which the message says)
                onClick={() => void sounds.remove(current.id).then(() => setAsking(false))}
              >
                <TrashIcon />
                Delete sound
              </button>
            </div>
          ) : (
            <div className="actions">
              <button
                type="button"
                disabled={!current}
                onClick={() => sounds.exportFile(current!.id)}
              >
                Export
              </button>
              <button type="button" ref={importRef} onClick={() => fileRef.current?.click()}>
                Import
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                hidden
                aria-label="Sound file to import"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = '' // so picking the same file again still fires
                  if (file) void sounds.importFile(file)
                }}
              />
            </div>
          )}
          {message && (
            <p className="hint" role="status">
              {message}
            </p>
          )}
        </section>
      </div>
    </div>
  )
}

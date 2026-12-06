import { useEffect } from 'react'
import { LAB_STEPS } from '../audio/presets/lab.ts'
import { useAudioStore } from '../state/audio.ts'
import { groove, useGrooveStore } from '../state/groove.ts'
import { EDITOR, LAB, lab, MATCH_STEP, useLabStore } from '../state/lab.ts'
import { BackIcon, NextIcon } from './icons.tsx'
import { CheckMark } from './SetupSteps.tsx'
import { MatchGame } from './MatchGame.tsx'
import { SoundEditor } from './SoundEditor.tsx'
import { Knobs } from './SoundPanel.tsx'

/** The wobble step's beat to wobble against: the groove, played and stopped from here. */
function GrooveButton() {
  const playing = useGrooveStore((s) => s.playing)
  const running = useAudioStore((s) => s.status === 'running')
  return (
    <button
      type="button"
      disabled={!running && !playing}
      onClick={() => (playing ? groove.stop() : groove.play())}
    >
      {playing ? 'Stop the groove' : 'Play the groove'}
    </button>
  )
}

/**
 * The sound lab (P6-T1): seven short steps on Lab Synth, each one idea with its knobs, what to
 * listen for and a challenge passed by playing; then Your sound, every knob and your saved sounds
 * (P6-T2), and Match this sound, the lab's knobs practised by ear (P6-T7). The keys play Lab Synth
 * while it shows.
 */
export function LabPanel() {
  const { step, part, done } = useLabStore()
  const s = LAB_STEPS[step]
  const last = step === LAB_STEPS.length - 1
  const finished = !!s && part >= s.challenge.length
  const next = LAB_STEPS[step + 1]
  useEffect(() => {
    lab.enter()
    return lab.leave
  }, [])

  return (
    <section className="card lab" aria-labelledby="lab-tab" data-sound={LAB} data-testid="lab">
      <h2 className="visually-hidden" id="lab-tab">
        Sound lab
      </h2>
      <div className="chips lab-steps" role="radiogroup" aria-label="Step">
        {LAB_STEPS.map((x, i) => (
          <label key={x.id} className="chip">
            <input type="radio" name="lab-step" checked={i === step} onChange={() => lab.open(i)} />
            {done.includes(i) && (
              <span className="lab-done">
                <CheckMark />
              </span>
            )}
            {x.title}
            {done.includes(i) && <span className="visually-hidden"> (done)</span>}
          </label>
        ))}
        <label className="chip">
          <input
            type="radio"
            name="lab-step"
            checked={step === EDITOR}
            onChange={() => lab.open(EDITOR)}
          />
          Your sound
        </label>
        <label className="chip">
          <input
            type="radio"
            name="lab-step"
            checked={step === MATCH_STEP}
            onChange={() => lab.open(MATCH_STEP)}
          />
          Match a sound
        </label>
      </div>
      {s ? (
        <div className="lab-body">
          <div className="lab-learn">
            <h3 className="lab-title">{s.title}</h3>
            <p className="lab-intro">{s.intro}</p>
            <Knobs presetId={LAB} only={s.knobs} />
          </div>
          <div className="lab-try">
            <p className="lab-listen">
              <span className="chips-label">Listen for</span> {s.listen}
            </p>
            {s.id === 'wobble' && (
              <div className="actions">
                <GrooveButton />
              </div>
            )}
            <ol className="lab-parts" aria-label="Try it" data-part={part}>
              {s.challenge.map((p, i) => {
                const state = i < part ? 'done' : i === part ? 'now' : 'todo'
                return (
                  <li key={p.say} data-state={state}>
                    <span className="sticker" aria-hidden="true">
                      {state === 'done' ? <CheckMark /> : i + 1}
                    </span>
                    {p.say}
                    {state === 'done' && <span className="visually-hidden"> (done)</span>}
                  </li>
                )
              })}
            </ol>
            <div className="actions lab-actions">
              <button type="button" onClick={() => lab.open(step)}>
                Start again
              </button>
              {step > 0 && (
                <button type="button" className="leave" onClick={() => lab.open(step - 1)}>
                  <BackIcon />
                  Back
                </button>
              )}
              {last ? (
                // the step's end in use: the sound you built, over a groove (checklist rule 12)
                <button
                  type="button"
                  className={finished ? 'primary' : undefined}
                  onClick={() => {
                    lab.keepSound()
                    location.hash = '#/jam'
                  }}
                >
                  <NextIcon />
                  Jam with this sound
                </button>
              ) : (
                <button
                  type="button"
                  className={finished ? 'primary' : undefined}
                  onClick={() => lab.open(step + 1)}
                >
                  <NextIcon />
                  Next: {next?.title}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : step === MATCH_STEP ? (
        <MatchGame />
      ) : (
        <SoundEditor groove={<GrooveButton />} />
      )}
    </section>
  )
}

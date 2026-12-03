import { knobToPosition, positionToKnob } from '../audio/curves.ts'
import { useId, useSyncExternalStore, type ChangeEvent } from 'react'
import { Note } from 'tonal'
import { MAX_BEND_TIME_MS, type PedalMode } from '../audio/expression.ts'
import { getPreset, PRESETS } from '../audio/presets/index.ts'
import type { KnobSpec, PresetId } from '../audio/presets/types.ts'
import { GLIDE_HOLD_MIN_S } from '../audio/voices.ts'
import { MAX_OCTAVE, MIN_OCTAVE, type ZoneId } from '../audio/zones.ts'
import { BEND_KEYS } from '../input/computer/bend.ts'
import { audio, useAudioStore } from '../state/audio.ts'
import { laptopBend } from '../state/input.ts'
import { midi, useMidiStore } from '../state/midi.ts'
import { useSettled, useSetupSteps } from '../state/setup.ts'
import { CloseIcon } from './icons.tsx'
import { Fold, StepAction } from './SetupSteps.tsx'
import { SleeveArt } from './Sleeve.tsx'

const SLIDER_STEPS = 1000

function formatKnob(value: number, spec: KnobSpec): string {
  switch (spec.unit) {
    case 'Hz':
      return value >= 1000 ? `${(value / 1000).toFixed(1)} kHz` : `${Math.round(value)} Hz`
    case 's':
      return `${Math.round(value * 1000)} ms`
    case '%':
      return `${Math.round(value * 100)}%`
    case 'choice':
      return spec.choices?.[value] ?? ''
  }
}

const ms = (v: number) => `${Math.round(v)} ms`

function StatusLine() {
  const { status, error, notesWaiting, latency, startedBefore } = useAudioStore()
  const start = () => void audio.start()
  switch (status) {
    case 'unsupported':
      return <p>This browser can't play audio from web pages. Use Firefox or Chrome.</p>
    case 'off':
    case 'starting':
      // One branch for both, and nothing appears or disappears until sound runs: pressing the
      // button starts audio on pointerdown (attachAudioUnlock), so the layout must not shift
      // under the pointer before its click. The button comes before the status text, whose
      // length changes on "starting" and could wrap differently.
      return (
        <>
          {notesWaiting && (
            <p className="hint" role="status">
              Your keyboard is playing, but sound is off. Click anywhere on the page to hear it.
            </p>
          )}
          <StepAction step="sound" label="Start audio" onClick={start} />
          <p role="status">
            {status === 'starting'
              ? 'Starting audio...'
              : startedBefore
                ? 'Your sound settings are back. Click anywhere or press a key to turn sound on.'
                : 'Browsers start sound only after a click or key press on the page.'}
          </p>
        </>
      )
    case 'suspended':
      return (
        <>
          <p className="hint" role="status">
            The browser paused the sound. Click anywhere on the page to turn it back on.
          </p>
          <StepAction step="sound" label="Resume audio" onClick={start} />
        </>
      )
    case 'failed':
      return (
        <>
          <p className="hint" role="alert">
            Sound couldn't start{error ? `: ${error}` : ''}. Reload the page and try again.
          </p>
          <StepAction step="sound" label="Try again" onClick={start} />
        </>
      )
    case 'running':
      return (
        <>
          <p className="title">Sound is on</p>
          <p className="muted" data-testid="audio-latency">
            Output latency:{' '}
            {latency?.outputLatencyMs != null
              ? `${ms(latency.outputLatencyMs)} (the browser's estimate)`
              : 'not reported by this browser'}
            .
          </p>
        </>
      )
  }
}

/** The Sound card in the setup row: whether sound is on, and the button that starts it. */
export function SoundStatus() {
  const status = useAudioStore((s) => s.status)
  const state = useSetupSteps().sound
  return (
    <section className="card" id="sound" aria-labelledby="sound-tab" data-state={state}>
      <h2 className="tab" id="sound-tab">
        Sound
      </h2>
      <div data-testid="audio-status" data-status={status}>
        <StatusLine />
      </div>
    </section>
  )
}

// Split points offered in the menu: every key of the 61 but the lowest (C2 + 1 to C7). A
// point set by pressing a key outside that range is added to the menu.
const SPLIT_MENU_LOW = 37
const SPLIT_MENU_HIGH = 96

const name = (note: number) => Note.fromMidiSharps(note)

// A focused menu takes the computer keys (type-ahead: A would pick A2), so let go after a choice.
const blur = (e: ChangeEvent<HTMLSelectElement>) => e.currentTarget.blur()
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

/** Split on or off, the split point, and setting it by pressing a key. Sits under the keys. */
export function SplitControls() {
  const split = useAudioStore((s) => s.layout.split)
  const splitNote = useAudioStore((s) => s.layout.splitNote)
  const learning = useAudioStore((s) => s.learningSplit)
  const notes: number[] = []
  for (let n = SPLIT_MENU_LOW; n <= SPLIT_MENU_HIGH; n++) notes.push(n)
  if (!notes.includes(splitNote)) notes.push(splitNote)
  notes.sort((a, b) => a - b)

  return (
    <fieldset className="split">
      <legend className="visually-hidden">Split</legend>
      <div className="field">
        <label className="check">
          <input
            type="checkbox"
            checked={split}
            onChange={(e) => audio.setSplit(e.target.checked)}
          />
          Split keyboard
        </label>
        {split && (
          <>
            <label className="field">
              Split point
              <select
                value={splitNote}
                onChange={(e) => {
                  audio.setSplitNote(Number(e.target.value))
                  blur(e)
                }}
              >
                {notes.map((n) => (
                  <option key={n} value={n}>
                    {name(n)}
                  </option>
                ))}
              </select>
            </label>
            {learning ? (
              <>
                <span className="hint" role="status">
                  Press the lowest key for the main sound.
                </span>
                <button
                  type="button"
                  className="leave"
                  aria-label="Cancel setting the split"
                  onClick={() => audio.learnSplit(false)}
                >
                  <CloseIcon />
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" onClick={() => audio.learnSplit(true)}>
                Set by pressing a key
              </button>
            )}
          </>
        )}
      </div>
      {split && (
        <p className="muted small" data-testid="split-summary" style={{ marginTop: 8 }}>
          Keys below {name(splitNote)} play the left sound; {name(splitNote)} and up play the main
          sound.
        </p>
      )}
    </fieldset>
  )
}

function Knobs({ presetId }: { presetId: PresetId }) {
  const knobs = useAudioStore((s) => s.knobs[presetId])
  const preset = getPreset(presetId)
  // Both zones can show the same preset, so radio names and label ids come from the instance.
  const uid = useId()
  return (
    <div className="knobs">
      {Object.entries(preset.knobs).map(([id, spec]: [string, KnobSpec]) => {
        const value = knobs[id] ?? spec.default
        if (spec.choices) {
          return (
            <div key={`${presetId}-${id}`} className="knob">
              <span id={`${uid}-${id}`}>{spec.label}</span>
              <div className="chips knob-chips" role="radiogroup" aria-labelledby={`${uid}-${id}`}>
                {spec.choices.map((label, i) => (
                  <label key={label} className="chip">
                    <input
                      type="radio"
                      name={`${uid}-${id}`}
                      checked={value === i}
                      onChange={() => audio.setKnob(presetId, id, i)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          )
        }
        // A tempo-synced wobble doesn't use its free rate.
        const synced = id === 'lfoRate' && (knobs.lfoSync ?? 0) > 0
        return (
          <label key={`${presetId}-${id}`} className="knob">
            <span>{spec.label}</span>
            <input
              type="range"
              disabled={synced}
              min={0}
              max={SLIDER_STEPS}
              value={Math.round(
                knobToPosition(value, spec.min, spec.max, spec.curve) * SLIDER_STEPS,
              )}
              onChange={(e) =>
                audio.setKnob(
                  presetId,
                  id,
                  positionToKnob(
                    Number(e.target.value) / SLIDER_STEPS,
                    spec.min,
                    spec.max,
                    spec.curve,
                  ),
                )
              }
            />
            <output>{synced ? 'Synced' : formatKnob(value, spec)}</output>
          </label>
        )
      })}
    </div>
  )
}

const OCTAVES: number[] = []
for (let o = MIN_OCTAVE; o <= MAX_OCTAVE; o++) OCTAVES.push(o)

/** A zone's sleeves, octave and knobs, in the sound drawer over the keys (from any view). */
export function ZoneControls({ zone }: { zone: ZoneId }) {
  const title = zone === 'left' ? 'Left sound' : 'Main sound'
  const split = useAudioStore((s) => s.layout.split)
  const splitNote = useAudioStore((s) => s.layout.splitNote)
  const keys =
    zone === 'left'
      ? `below ${name(splitNote)}`
      : split
        ? `${name(splitNote)} and up`
        : 'whole keyboard'
  const { presetId, octave } = useAudioStore((s) => s.layout[zone])
  return (
    <fieldset className="card" data-sound={presetId}>
      <legend className="tab">
        {title} <span className="range">{keys}</span>
      </legend>
      <div className="sleeves" role="radiogroup" aria-label={`${title} preset`}>
        {PRESETS.map((p) => (
          <label key={p.id} className="sleeve">
            <input
              type="radio"
              name={`preset-${zone}`}
              value={p.id}
              checked={p.id === presetId}
              onChange={() => audio.setZonePreset(zone, p.id)}
            />
            <SleeveArt presetId={p.id} />
            <span className="sticker on" aria-hidden="true">
              ON
            </span>
            <span className="sleeve-name">{p.name}</span>
          </label>
        ))}
      </div>
      <p className="blurb">{getPreset(presetId).description}</p>
      <div className="fields">
        <label className="field">
          Octave
          <select
            value={octave}
            onChange={(e) => {
              audio.setZoneOctave(zone, Number(e.target.value))
              blur(e)
            }}
          >
            {OCTAVES.map((o) => (
              <option key={o} value={o}>
                {signed(o)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Knobs presetId={presetId} />
    </fieldset>
  )
}

const PEDAL_MODES: { mode: PedalMode; label: string; text: string }[] = [
  { mode: 'sustain', label: 'Sustain', text: 'holds the notes you lift until the pedal comes up.' },
  { mode: 'bend', label: 'Bend', text: 'bends the main sound up while the pedal is down.' },
  {
    mode: 'glideHold',
    label: 'Glide-hold',
    text: `the main sound glides into every note while the pedal is down, at its glide time but at least ${GLIDE_HOLD_MIN_S * 1000} ms (Funk Lead's Glide time knob, a fixed glide on Wobble Bass, none on EP Keys).`,
  },
]

/** Setup's Pedal & bend card, on the shelf: folded to its state line once setup is done. */
export function PedalCard() {
  const { pedalMode, bendSemitones, bendTimeMs } = useAudioStore((s) => s.expression)
  const invert = useMidiStore((s) => s.invertPedal)
  const bendKey = useSyncExternalStore(laptopBend.subscribe, laptopBend.getKey)
  const current = PEDAL_MODES.find((m) => m.mode === pedalMode)
  const folded = useSettled()
  // Short enough for a five-to-a-row shelf card, so a settled Setup fits at 1280×720 even in a
  // wide fallback font (Linux CI has no Segoe UI). Invert pedal is left out: a one-time fix for
  // the hardware, and the readout shows the pedal's state live.
  const amount =
    bendSemitones === 'scale'
      ? 'a scale step'
      : `${bendSemitones} semitone${bendSemitones === 1 ? '' : 's'}`
  const key = BEND_KEYS.find((k) => k.code === bendKey)
  const state = `${current?.label ?? 'Sustain'} · ${
    key ? `${key.label} bends ${amount}` : `bend ${amount}, no key`
  }`

  return (
    <section className="card" aria-labelledby="pedal-tab" data-folded={folded || undefined}>
      <h2 className="tab" id="pedal-tab">
        Pedal &amp; bend
      </h2>
      <Fold folded={folded} name="pedal and bend" state={state}>
        <div className="chips" role="radiogroup" aria-label="Pedal">
          {PEDAL_MODES.map(({ mode, label }) => (
            <label key={mode} className="chip">
              <input
                type="radio"
                name="pedal-mode"
                value={mode}
                checked={mode === pedalMode}
                onChange={() => audio.setExpression({ pedalMode: mode })}
              />
              {label}
            </label>
          ))}
        </div>
        {current && (
          <p className="blurb">
            {current.label} {current.text}
          </p>
        )}
        <label className="check" style={{ marginTop: 16 }}>
          <input
            type="checkbox"
            checked={invert}
            onChange={(e) => midi.setInvertPedal(e.target.checked)}
          />
          <span>
            Invert pedal{' '}
            <span className="muted small">
              (if the readout over the keys shows it down when it's up)
            </span>
          </span>
        </label>
        <div className="fields">
          <label className="field">
            Bend amount
            <select
              value={bendSemitones}
              onChange={(e) => {
                const v = e.target.value
                audio.setExpression({ bendSemitones: v === 'scale' ? 'scale' : v === '1' ? 1 : 2 })
                blur(e)
              }}
            >
              <option value={1}>1 semitone</option>
              <option value={2}>2 semitones</option>
              <option value="scale">To next scale tone</option>
            </select>
          </label>
          <label className="field">
            Bend key
            <select
              value={bendKey ?? ''}
              onChange={(e) => {
                laptopBend.setKey(e.target.value || null, performance.now())
                blur(e)
              }}
            >
              {BEND_KEYS.map((k) => (
                <option key={k.code} value={k.code}>
                  {k.label}
                </option>
              ))}
              <option value="">Off</option>
            </select>
          </label>
        </div>
        <div className="knobs">
          <label className="knob">
            <span>Bend time</span>
            <input
              type="range"
              min={0}
              max={MAX_BEND_TIME_MS}
              step={10}
              value={bendTimeMs}
              onChange={(e) => audio.setExpression({ bendTimeMs: Number(e.target.value) })}
            />
            <output>{bendTimeMs} ms</output>
          </label>
        </div>
        <p className="muted small" style={{ marginTop: 16 }}>
          Bends move the main sound. Hold the bend key, or scroll over the on-screen keys for a bend
          that springs back when you stop.
          {bendSemitones === 'scale' &&
            ' To next scale tone bends each note to the next note of Jam’s scale, 1 to 3 semitones up (scrolling down goes to the one below).'}
        </p>
      </Fold>
    </section>
  )
}

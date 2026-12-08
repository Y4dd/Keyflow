import { knobToPosition, positionToKnob } from '../audio/curves.ts'
import { Fragment, useEffect, useId, useSyncExternalStore, type ChangeEvent } from 'react'
import { Note } from 'tonal'
import { BEND_FEELS, MAX_BEND_TIME_MS, type PedalMode } from '../audio/expression.ts'
import {
  getPreset,
  JAZZ_SETS,
  PRESETS,
  SOUND_SETS,
  type JazzSetId,
  type SoundSetId,
} from '../audio/presets/index.ts'
import type { KnobSpec, PresetId } from '../audio/presets/types.ts'
import { GLIDE_HOLD_MIN_S } from '../audio/voices.ts'
import { MAX_OCTAVE, MIN_OCTAVE, type ZoneId } from '../audio/zones.ts'
import { BEND_KEYS } from '../input/computer/bend.ts'
import { audio, useAudioStore } from '../state/audio.ts'
import { laptopBend } from '../state/input.ts'
import { midi, useMidiStore } from '../state/midi.ts'
import { useShellStore } from '../state/route.ts'
import { useSetupSteps } from '../state/setup.ts'
import { sounds, soundOf, useSoundsStore } from '../state/sounds.ts'
import { EDITOR, lab } from '../state/lab.ts'
import { HelpTip } from './HelpTip.tsx'
import { CloseIcon } from './icons.tsx'
import { StepAction } from './SetupSteps.tsx'
import { SleeveArt } from './Sleeve.tsx'

const SLIDER_STEPS = 1000
const LAB: PresetId = 'lab-synth'
const closeDrawer = () => useShellStore.setState({ drawer: null })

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

/**
 * The sound drawer's top row (P2-T38, review D2): split on or off, its point, and setting it by
 * pressing a key, where the zones it makes are. Split off, it says what turning it on gives.
 */
export function SplitRow() {
  const split = useAudioStore((s) => s.layout.split)
  const splitNote = useAudioStore((s) => s.layout.splitNote)
  const learning = useAudioStore((s) => s.learningSplit)
  const notes: number[] = []
  for (let n = SPLIT_MENU_LOW; n <= SPLIT_MENU_HIGH; n++) notes.push(n)
  if (!notes.includes(splitNote)) notes.push(splitNote)
  notes.sort((a, b) => a - b)

  return (
    <div className="split" role="group" aria-label="Split">
      <label className="check">
        <input type="checkbox" checked={split} onChange={(e) => audio.setSplit(e.target.checked)} />
        {split ? 'Split at' : 'Split: a bass sound on the left'}
      </label>
      {split && (
        <>
          <select
            aria-label="Split point"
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
              Set by a key
            </button>
          )}
        </>
      )}
    </div>
  )
}

/**
 * Your saved sounds (P6-T2), a native select so any number fits: picking one puts it on Lab
 * Synth's knobs. Hidden until one is saved.
 */
export function SavedSounds({ label = 'Your sounds' }: { label?: string }) {
  const list = useSoundsStore((s) => s.list)
  const current = useAudioStore((s) => soundOf(list, s.knobs[LAB]))
  useEffect(() => void sounds.load(), [])
  if (!list.length) return null
  return (
    <label className="field">
      {label}
      <select
        value={current?.id ?? ''}
        onChange={(e) => {
          sounds.apply(e.target.value)
          blur(e)
        }}
      >
        {!current && (
          <option value="" disabled>
            Not saved
          </option>
        )}
        {list.map((sound) => (
          <option key={sound.id} value={sound.id}>
            {sound.name}
          </option>
        ))}
      </select>
    </label>
  )
}

/**
 * Each drawer knob's "?" (P7-T6, from the backlog), in the sound lab steps' words where a step
 * teaches the knob. The lab shows its own steps' words, so it shows none.
 */
const KNOB_TIPS: Record<string, string> = {
  cutoff: 'A filter takes the highs away. Cutoff is where it starts cutting: lower is darker.',
  glide:
    'Glide slides the pitch from one note to the next instead of jumping. It works only when you play legato: press the next key before you let go of the last.',
  lfoSync:
    'A slow wave sweeps the cutoff down and back up: a wobble. 8ths and 16ths move it in time with the groove’s tempo; Free uses Wobble rate.',
  lfoRate: 'How fast the wobble sweeps when Wobble sync is Free, in sweeps a second.',
  drive: 'Drive pushes the sound until its edges flatten: grit.',
  brightness: 'How bright each note starts. Playing harder adds more on top.',
  tone: 'A filter after the notes takes the highs away: lower is warmer and darker.',
  tremolo: 'How far the level swings up and down: the slow throb of a vintage electric piano.',
  rotary: 'How deep the swirl of a spinning organ speaker goes. At 0 the organ holds still.',
}

/** A preset's knobs; `only` picks and orders some of them (the sound lab's steps). */
export function Knobs({ presetId, only }: { presetId: PresetId; only?: readonly string[] }) {
  const knobs = useAudioStore((s) => s.knobs[presetId])
  const preset = getPreset(presetId)
  // Both zones can show the same preset, so radio names and label ids come from the instance.
  const uid = useId()
  return (
    <div className="knobs">
      {(only ?? Object.keys(preset.knobs)).map((id) => {
        const spec: KnobSpec | undefined = (preset.knobs as Record<string, KnobSpec>)[id]
        if (!spec) return null
        const value = knobs[id] ?? spec.default
        const tip = !only && KNOB_TIPS[id] && <HelpTip about={spec.label} text={KNOB_TIPS[id]} />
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
              {tip}
            </div>
          )
        }
        // A tempo-synced wobble doesn't use its free rate.
        const synced = id === 'lfoRate' && (knobs.lfoSync ?? 0) > 0
        return (
          <Fragment key={`${presetId}-${id}`}>
            <label className="knob">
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
            {tip}
          </Fragment>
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
  const soundSet = useAudioStore((s) => s.soundSet)
  const jazzSet = useAudioStore((s) => s.jazzSet)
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
        <label className="field">
          Sound set
          <select
            value={soundSet}
            onChange={(e) => {
              audio.setSoundSet(e.target.value as SoundSetId)
              blur(e)
            }}
          >
            {SOUND_SETS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {/* shortcut: P10-T3's taste round, heard through Jam's chart over its jazz backing; goes
            once the pick ships */}
        <label className="field">
          Jazz set
          <select
            value={jazzSet}
            onChange={(e) => {
              audio.setJazzSet(e.target.value as JazzSetId)
              blur(e)
            }}
          >
            {JAZZ_SETS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {presetId === LAB ? (
          <SavedSounds />
        ) : (
          <a className="lab-link" href="#/lab" onClick={closeDrawer}>
            Build your own in the Sound lab
          </a>
        )}
      </div>
      {presetId === LAB ? (
        // Its knobs are many and taught a step at a time, so they live in the lab.
        <p className="lab-link">
          <a
            href="#/lab"
            onClick={() => {
              lab.open(EDITOR) // every knob, as the sound is now
              closeDrawer()
            }}
          >
            Shape it in the Sound lab
          </a>
        </p>
      ) : (
        <Knobs presetId={presetId} />
      )}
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

const BEND_AMOUNTS: { value: 1 | 2 | 'scale'; label: string }[] = [
  { value: 1, label: '1 semitone' },
  { value: 2, label: '2 semitones' },
  { value: 'scale', label: 'Next scale tone' },
]

/** Radio chips under a name on their row: none takes the computer keys the way a select does. */
function ChipRow<T>(props: {
  name: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  /** A "?" after the chips, outside the radiogroup and its name. */
  tip?: string
}) {
  const id = useId()
  return (
    <div className="chip-row">
      <span id={id} className="chips-label">
        {props.name}
      </span>
      <div className="chips" role="radiogroup" aria-labelledby={id}>
        {props.options.map((o) => (
          <label key={o.label} className="chip">
            <input
              type="radio"
              name={id}
              checked={o.value === props.value}
              onChange={() => props.onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
      {props.tip && <HelpTip about={props.name} text={props.tip} />}
    </div>
  )
}

/**
 * The pedal drawer over the keys (P2-T38, review D2), opened from the readout's Pedal pill: the
 * mode and Invert on the left beside a dot that shows the pedal live, the bends on the right.
 */
export function PedalControls() {
  const { pedalMode, bendSemitones, bendTimeMs } = useAudioStore((s) => s.expression)
  const bendFeel = useAudioStore((s) => s.bendFeel)
  const invert = useMidiStore((s) => s.invertPedal)
  const bendKey = useSyncExternalStore(laptopBend.subscribe, laptopBend.getKey)
  const current = PEDAL_MODES.find((m) => m.mode === pedalMode)!

  return (
    <fieldset className="card pedal-card">
      <legend className="tab">Pedal &amp; bend</legend>
      <div className="pedal-mode">
        <ChipRow
          name="Pedal"
          options={PEDAL_MODES.map((m) => ({ value: m.mode, label: m.label }))}
          value={pedalMode}
          onChange={(mode) => audio.setExpression({ pedalMode: mode })}
        />
        <p className="blurb">
          {current.label} {current.text}
        </p>
        <div className="pedal-invert">
          <label className="check">
            <input
              type="checkbox"
              checked={invert}
              onChange={(e) => midi.setInvertPedal(e.target.checked)}
            />
            Invert pedal
          </label>
          <span className="pedal-dot" aria-hidden="true" />
          <span className="muted small">if this dot fills when your pedal is up</span>
        </div>
      </div>
      <div className="pedal-bend">
        <ChipRow
          name="Bend amount"
          options={BEND_AMOUNTS}
          tip="How far a bend goes. A semitone is the very next key, black or white; Next scale tone goes to the scale’s next note."
          value={bendSemitones}
          onChange={(v) => audio.setExpression({ bendSemitones: v })}
        />
        <ChipRow
          name="Bend key"
          options={[
            ...BEND_KEYS.map((k) => ({ value: k.code as string | null, label: k.label })),
            { value: null, label: 'Off' },
          ]}
          value={bendKey}
          onChange={(code) => laptopBend.setKey(code, performance.now())}
        />
        <ChipRow
          name="Lead feel"
          options={BEND_FEELS.map((f) => ({ value: f.id, label: f.name }))}
          tip="How a lead moves: how fast a bend goes and comes back, a scoop up into notes you play hard, and vibrato, a slow wobble in pitch, on notes you hold. It changes Funk Lead and Velvet Lead."
          value={bendFeel}
          onChange={(id) => audio.setBendFeel(id)}
        />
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
          <HelpTip
            about="Bend time"
            text="How long a full bend takes to slide up, and to slide back when you let go. On Funk Lead and Velvet Lead, the lead feel makes it faster or slower."
          />
        </div>
        <p className="muted small">
          Bends move the main sound. Hold the bend key, or scroll over the on-screen keys for a bend
          that springs back when you stop.
          {bendSemitones === 'scale' &&
            ' Next scale tone bends each note to the next note of Jam’s scale, 1 to 3 semitones up (scrolling down goes to the one below).'}
        </p>
      </div>
    </fieldset>
  )
}

/** The pedal mode's name, for the readout's Pedal pill. */
export const PedalModeName = ({ mode }: { mode: PedalMode }) =>
  PEDAL_MODES.find((m) => m.mode === mode)?.label

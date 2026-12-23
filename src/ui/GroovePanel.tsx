import { Fragment, useEffect, useRef, type ChangeEvent } from 'react'
import {
  BAND_MIXES,
  MAX_LEVEL_DB,
  MIN_LEVEL_DB,
  type BandMixId,
  type Channel,
} from '../audio/mixer.ts'
import type { BackingPresetId, PresetId } from '../audio/presets/types.ts'
import { audio, useAudioStore } from '../state/audio.ts'
import { GROOVES } from '../grooves/library.ts'
import type { ScaleId } from '../music/harmony.ts'
import type { Wheels } from '../music/highlight.ts'
import {
  GROOVE_PARTS,
  harmonyAt,
  BRUSH_SETS,
  KIT_SETS,
  KITS,
  kitOf,
  nextChangeAt,
  stepIndexAt,
  type KitId,
  type BrushSetId,
  type KitSetId,
} from '../grooves/groove.ts'
import { isTextEntry } from '../input/computer/keyboard.ts'
import { PROGRESSIONS } from '../music/progressions.ts'
import { chordSymbol, keyName, noteNames, numeralText } from '../music/spelling.ts'
import { CHART_ID } from '../grooves/chart.ts'
import {
  groove,
  grooveOf,
  chartBlocker,
  jamScale,
  scalesOf,
  shownGroove,
  shownTick,
  shownWheels,
  tempoRange,
  useGrooveStore,
} from '../state/groove.ts'
import { lickById, licks, lickStep, stepLabel, useLickStore } from '../state/licks.ts'
import { useRoute, useShellStore } from '../state/route.ts'
import { takes, useTakesStore } from '../state/takes.ts'
import { today, useTodayStore } from '../state/today.ts'
import { useDayStep, useExerciseStep } from './useDayStep.ts'
import { EXERCISE, EXERCISES, exerciseFits } from '../practice/exercises.ts'
import { STEP_NAMES, stepShape, type CompStep } from '../practice/comprun.ts'
import { HelpTip } from './HelpTip.tsx'
import { useLocked } from './useLocked.ts'
import { jamLine } from './jamLine.ts'
import { useViewStore, view } from '../state/view.ts'
import type { Degree } from '../music/degrees.ts'
import type { Look } from './canvas/keys.ts'

/** The tags' colour key (P4-T7): each degree's number on its colour. */
const DEGREE_KEY: [Degree, string][] = [
  ['R', 'R'],
  ['3', '3'],
  ['5', '5'],
  ['7', '7'],
  ['9', '9'],
  ['ext', '11 13'],
]

/** The Scale menu's value for each chord's own scale (P10-T6), on a groove that follows its chords. */
const EACH_CHORD = 'each-chord'

const SCALE_NAMES: Record<ScaleId, string> = {
  'minor pentatonic': 'Minor pentatonic',
  'minor blues': 'Blues',
  dorian: 'Dorian',
  'major pentatonic': 'Major pentatonic',
  major: 'Major',
  mixolydian: 'Mixolydian',
}

// "Help on the keys": the training-wheels level and the highlighting look (both saved as before)
// in one menu. Chord tones only and Off keep whichever look was chosen last.
const HELP: { wheels: Wheels; look?: Look; label: string; text: string }[] = [
  {
    wheels: 3,
    look: 'tags',
    label: 'Tags with names',
    text: 'A named tag on each chord tone, names on the other scale tones, the other keys dimmed.',
  },
  {
    wheels: 2,
    look: 'tags',
    label: 'Tags',
    text: 'A tag on each chord tone, a small dash on the other scale tones, the other keys dimmed.',
  },
  {
    wheels: 3,
    look: 'spotlight',
    label: 'Spotlight with names',
    text: 'Chord tones brightest, the other scale tones dimmer, the rest darkest, with names.',
  },
  {
    wheels: 2,
    look: 'spotlight',
    label: 'Spotlight',
    text: 'No marks, only light: chord tones brightest, the other scale tones dimmer, the rest darkest.',
  },
  { wheels: 1, label: 'Chord tones only', text: 'Only the chord tones marked.' },
  { wheels: 0, label: 'Off', text: 'No help on the keys: play by ear.' },
]
const helpValue = (wheels: Wheels, look?: Look) => (wheels >= 2 ? `${wheels} ${look}` : `${wheels}`)

// In Comp the same levels fade the suggested voicing (P3-T1), so the description says that.
const COMP_HELP: Record<Wheels, string> = {
  3: 'A suggested voicing on the keys, each note named.',
  2: 'A suggested voicing on the keys.',
  1: 'Only the voicing’s guide tones, the 3rd and the 7th.',
  0: 'No voicing on the keys: find your own.',
}

/**
 * Comp's line for the run's step (P10-T9): a shaped step shows its whole shape at Chord tones only,
 * and the ladder's Roots step the root alone, so the line says what the keys show.
 */
function compHelp(wheels: Wheels, ladder: CompStep): string {
  if (ladder === 'roots' && wheels > 0)
    return 'Only each chord’s root on the keys, or a slash chord’s bass.'
  const shape = wheels === 1 && stepShape(shownGroove(), ladder)
  if (shape === 'shell') return 'The whole shell on the keys: root, 3rd and 7th.'
  if (shape === 'rootless') return 'The whole rootless shape on the keys.'
  return COMP_HELP[wheels]
}

function useHelp() {
  const wheels = useGrooveStore((s) => s.wheels)
  const look = useViewStore((s) => s.look)
  const value = helpValue(wheels, look)
  return { value, wheels, help: HELP.find((h) => helpValue(h.wheels, h.look) === value)! }
}

// Loop and Count-in's "?" (side job, the jargon backlog entry): what each does, and while a run
// holds them, why first.
const ABOUT = {
  loop: 'On, the groove repeats until you stop it; off, it plays through once.',
  countIn: 'A bar of four clicks before the groove starts.',
  // P10-T10: what "Each chord’s scale" does, on a groove that offers it
  eachChord:
    'With Each chord’s scale picked, the keys’ scale changes with each chord, as the Groove line names it.',
}
const RUN_HOLDS = {
  prog: 'A run plays once, counted in.',
  solo: 'An exercise plays once, counted in.',
}

// A focused menu takes the computer keys (type-ahead), so let go after a choice.
const blur = (e: ChangeEvent<HTMLSelectElement>) => e.currentTarget.blur()

/** The Help on the keys menu: Groove options, and the Song view's Chords panel (P5-T6). */
export function HelpOnKeys({ describedBy }: { describedBy?: string }) {
  const { value } = useHelp()
  const dark = useGrooveStore((s) => s.dark) // a Today block's dark keys read Off (P12-T1)
  return (
    <label className="field">
      Help on the keys
      <select
        value={dark ? '0' : value}
        aria-describedby={describedBy}
        onChange={(e) => {
          const h = HELP.find((x) => helpValue(x.wheels, x.look) === e.target.value)!
          groove.setWheels(h.wheels)
          groove.setDark(false) // a level picked lights the keys for the block (P12-T1)
          if (h.look) view.setLook(h.look)
          blur(e)
        }}
      >
        {HELP.map((h) => (
          <option key={h.label} value={helpValue(h.wheels, h.look)}>
            {h.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function TransportIcon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      {playing ? (
        <rect x="3" y="3" width="10" height="10" rx="1.5" fill="currentColor" />
      ) : (
        <path d="M4.5 2.5v11l9-5.5z" fill="currentColor" strokeLinejoin="round" />
      )}
    </svg>
  )
}

/** A filled dot: record (no red: the dot is the shape, bone like the other icons). */
export function RecordIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <circle cx="8" cy="8" r="5.5" fill="currentColor" />
    </svg>
  )
}

/** The top bar's small stop button: shown while a groove (or a replay) plays, outside Jam, whose
 *  transport has its own Stop. */
export function StopGroove() {
  const playing = useGrooveStore((s) => s.playing)
  const route = useRoute()
  const jam = route === 'jam' || route === 'comp' // their transport has its own Stop
  if (!playing || jam) return null
  return (
    <button type="button" className="stop-groove" onClick={groove.stop}>
      <TransportIcon playing />
      Stop groove
    </button>
  )
}

// The groove's bass and chords keep their sounds' colours on their sliders (One Colour Per Sound):
// the groove's own parts (GROOVE_PARTS), Round Bass and EP Keys unless a jazz groove plays.
const MIX_ROWS: { channel: Channel; label: string; part?: 'bass' | 'chords' }[] = [
  { channel: 'drums', label: 'Drums' },
  { channel: 'bass', label: 'Bass', part: 'bass' },
  { channel: 'chords', label: 'Chords', part: 'chords' },
  { channel: 'you', label: 'Your synth' },
]

const signedDb = (db: number) => `${db > 0 ? '+' : db < 0 ? '−' : ''}${Math.abs(db)} dB`

/** Jam's Mix panel: levels and mutes for the groove's parts and your synth, then "you play bass"
 *  (P1-T6) with its note on a line under it. No tab: Jam's chips name it (P2-T25). */
export function Mix() {
  const { channels, youPlayBass } = useAudioStore((s) => s.mixer)
  const split = useAudioStore((s) => s.layout.split)
  const bassYours = youPlayBass && split
  const parts = useGrooveStore((s) => grooveOf(s.grooveId).parts ?? 'funk')
  return (
    <section className="card mix" aria-label="Mix" data-testid="mix">
      <div className="knobs mix-rows">
        {MIX_ROWS.map(({ channel, label, part }) => {
          const { db, muted } = channels[channel]
          const sound: PresetId | BackingPresetId | undefined = part && GROOVE_PARTS[parts][part]
          const silent = muted || (channel === 'bass' && bassYours)
          return (
            <Fragment key={channel}>
              <label className="knob" data-sound={sound}>
                <span>{label}</span>
                <input
                  type="range"
                  min={MIN_LEVEL_DB}
                  max={MAX_LEVEL_DB}
                  step={1}
                  value={db}
                  onChange={(e) => audio.setChannel(channel, { db: Number(e.target.value) })}
                />
                <output className={silent ? 'muted' : undefined}>
                  {silent ? (muted ? 'Muted' : 'Yours') : signedDb(db)}
                </output>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  aria-label={`Mute ${label.toLowerCase()}`}
                  checked={muted}
                  onChange={(e) => audio.setChannel(channel, { muted: e.target.checked })}
                />
                Mute
              </label>
            </Fragment>
          )
        })}
      </div>
      <div className="mix-bass">
        <label className="check">
          <input
            type="checkbox"
            checked={youPlayBass}
            aria-describedby="mix-bass-note"
            onChange={(e) => audio.setYouPlayBass(e.target.checked)}
          />
          You play bass
        </label>
        <p className="mix-note" id="mix-bass-note">
          {split
            ? 'Mutes the groove’s bass while the split is on, so your left hand is the bass.'
            : 'Mutes the groove’s bass once you turn on the split, in the Main sound’s drawer.'}
        </p>
      </div>
    </section>
  )
}

/** Jam's top line: what is playing, or the one next step. */
export function GrooveNote() {
  const { grooveId, tonic, playing, prog, step, hear } = useGrooveStore()
  const running = useAudioStore((s) => s.status === 'running')
  const recording = useTakesStore((s) => s.recording)
  const replaying = useTakesStore((s) => s.replaying !== null)
  const soloRun = useGrooveStore((s) => s.solo) // a free take started in Comp is no run
  const route = useRoute()
  const panel = useShellStore((s) => s.panel)
  // an exercise (P4-T2) is Jam's: Comp's Record is a free take, and so is one that doesn't fit
  // the groove (Answer the groove on swing 8, P12-T2). Its Start is in the Takes panel (P13-T7)
  const exercise = useTakesStore((s) =>
    route === 'jam' && (panel === 'takes' || s.recording)
      ? EXERCISES.find((e) => e.id === s.exercise && exerciseFits(e.id, grooveOf(grooveId)))
      : undefined,
  )
  const asking = useTakesStore((s) => s.asking)
  const lick = useLickStore((s) => (lickStep(s) ? stepLabel(s.ladder) : undefined))
  const lickScale = useLickStore((s) => (lickStep(s) ? lickById(s.lick)?.scale : undefined))
  const dayStep = useDayStep(route ?? '')
  const mode = shownGroove().key.mode // a run's progression has its own
  useGrooveStore((s) => s.chart) // its blocker follows the chart's text
  const blocked = chartBlocker()
  const text = jamLine({
    route: route === 'comp' ? 'comp' : 'jam',
    groove: grooveOf(grooveId).name,
    root: keyName({ tonic, mode }),
    mode,
    // at rest the line names the Licks panel's step, which plays in the lick's own scale
    scale: (!playing && lickScale) || (jamScale() ?? 'each chord'),
    run: PROGRESSIONS.find((p) => p.id === prog)?.title,
    step: step === 'time' ? undefined : STEP_NAMES[step],
    hear,
    exercise: exercise?.name,
    lick,
    soloRun,
    running,
    playing,
    recording,
    replaying,
    bars: EXERCISE.bars,
    blocked: blocked ?? undefined,
    held: dayStep || asking,
  })
  return (
    <p className="jam-line" data-testid="jam-line">
      {text}
    </p>
  )
}

/**
 * The groove's chord and the next one ("Dm7 → G7") in the readout while it plays (P2-T29): what
 * a soloist plays over, with the keyboard's tags (half a beat ahead, as they are). While playing,
 * one step lookup a frame, as the keyboard does; the DOM is written only when the chord moves on,
 * never through React, so a screen reader hears each chord once.
 */
export function GrooveChord() {
  const boxRef = useRef<HTMLParagraphElement>(null)
  const nowRef = useRef<HTMLSpanElement>(null)
  const nextRef = useRef<HTMLSpanElement>(null)
  const nowRnRef = useRef<HTMLSpanElement>(null)
  const nextRnRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let frame = 0
    let shown = ''
    const follow = () => {
      frame = 0
      const { playing, grooveId, tonic, scale } = useGrooveStore.getState()
      const g = shownGroove()
      const tick = shownTick()
      const at = playing ? `${grooveId} ${tonic} ${scale} ${stepIndexAt(g, tick)}` : ''
      if (at !== shown) {
        shown = at
        const names = playing ? noteNames({ tonic, mode: g.key.mode }, scale) : []
        boxRef.current!.toggleAttribute('data-playing', playing)
        const now = harmonyAt(g, tick, scale)
        const next = harmonyAt(g, nextChangeAt(g, tick), scale)
        nowRef.current!.textContent = playing ? chordSymbol(now, names) : ''
        nowRnRef.current!.textContent = playing ? numeralText(now.rn) : ''
        nextRef.current!.textContent = playing ? chordSymbol(next, names) : ''
        nextRnRef.current!.textContent = playing ? numeralText(next.rn) : ''
      }
      if (playing) frame = requestAnimationFrame(follow)
    }
    follow()
    const unsubscribe = useGrooveStore.subscribe(() => {
      if (frame === 0) frame = requestAnimationFrame(follow)
    })
    return () => {
      unsubscribe()
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <p ref={boxRef} className="groove-chord" aria-live="polite" aria-atomic="true">
      <span className="groove-chord-label">Groove</span>
      <span ref={nowRef} className="groove-chord-now" data-testid="groove-chord" />
      <span ref={nowRnRef} className="groove-chord-rn" data-testid="groove-chord-rn" />
      <span className="groove-chord-next">
        <span aria-hidden="true">→</span>
        <span className="visually-hidden">, then</span>{' '}
        <span ref={nextRef} data-testid="groove-chord-next" />
        <span ref={nextRnRef} className="groove-chord-rn" data-testid="groove-chord-next-rn" />
      </span>
    </p>
  )
}

/**
 * Jam's transport, one row over the keys: play and record, groove, key and tempo, then the
 * set-once Groove options (scale, drums, help on the keys, loop, count-in), which rise over the view.
 */
export function Transport() {
  const { grooveId, tonic, bpm, loop, countIn, playing, scale, prog, step, solo, kit, kitSet } =
    useGrooveStore()
  const brushes = useGrooveStore((s) => s.brushes)
  const bandMix = useGrooveStore((s) => s.bandMix)
  const eachChord = useGrooveStore((s) => s.chordScales)
  // a Today block's keys start dark (P12-T1); Show the keys lights them for a bar
  const dark = useGrooveStore((s) => s.dark)
  const lit = useGrooveStore((s) => shownWheels(s) > 0)
  const held = prog !== null ? RUN_HOLDS.prog : solo && RUN_HOLDS.solo
  const running = useAudioStore((s) => s.status === 'running')
  const g = grooveOf(grooveId)
  const [min, max] = tempoRange(g)
  const { wheels: wheelsNow, help } = useHelp()
  const look = useViewStore((s) => s.look)
  const route = useRoute()
  const recording = useTakesStore((s) => s.recording)
  const replaying = useTakesStore((s) => s.replaying !== null)
  const licksStep = useLickStore(lickStep) && !playing // the Licks panel's, on its button (P6-T4)
  // the day has the step once an unscored block counted here (P7-T12) or a run ended in one (P13-T6)
  const dayStep = useDayStep(route ?? '')
  const exerciseStep = useExerciseStep() // or the exercise chosen (P13-T7)
  const taken = dayStep || exerciseStep || licksStep
  // a Today block plays its own groove and key: named here, not picked (P13-T7)
  const inBlock = useTodayStore((s) => today.blockIn(route ?? '', s) !== null)
  useEffect(() => {
    // a Play or Record just pressed keeps focus, and would take Enter from that step
    const f = document.activeElement
    if (taken && f instanceof HTMLElement && f.matches('.transport-play, .transport-record'))
      f.blur()
  }, [taken])
  const lickPass = useLickStore((s) => s.passing)
  const locked = useLocked()
  const mode = shownGroove().key.mode
  // Jam's chart (P7-T10): its key offers both modes, and a bar that doesn't read can't play
  useGrooveStore((s) => s.chart)
  const charted = grooveId === CHART_ID
  const blocked = chartBlocker()
  const unread = blocked !== null
  const options = useRef<HTMLDetailsElement>(null)

  // Like the sound drawer, open options close on Escape or a press outside them, and give way to
  // the drawer however it opens (a zone pill reached by keyboard makes no press outside).
  useEffect(() => {
    const d = options.current!
    const close = () => {
      if (!d.open) return
      if (d.contains(document.activeElement)) d.querySelector('summary')!.focus()
      d.open = false
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    const onDown = (e: PointerEvent) => {
      if (!d.contains(e.target as Node)) close()
    }
    // Enter plays and stops (P2-T29), so the hands stay on the keys. A focused link, button or
    // disclosure keeps its own Enter (a focused Play presses itself), and so does a field.
    const onEnter = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      if (isTextEntry(e.target) || (e.target as Element).closest?.('a, button, summary')) return
      // With sound off, the press only starts it (attachAudioUnlock): Play comes next. One more
      // while it starts is Play's, and what that is (takes.step) is known only once sound runs.
      const { status } = useAudioStore.getState()
      if (status !== 'running' && (status !== 'starting' || audio.woke(e))) return
      e.preventDefault()
      if (status === 'running' || !audio.hold(enter, true)) enter()
    }
    const enter = () => {
      if (useShellStore.getState().drawer !== null) return // as in Practice: tuning a sound
      const dayStep = today.enter(location.hash.slice(2)) // P7-T12, P13-T6
      if (useGrooveStore.getState().playing) groove.stop()
      else if (dayStep) dayStep()
      else if (lickStep()) licks.play()
      else (takes.step() ?? groove.play)()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keydown', onEnter)
    window.addEventListener('pointerdown', onDown)
    const unsubscribe = useShellStore.subscribe((s) => {
      if (s.drawer) d.open = false
    })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keydown', onEnter)
      window.removeEventListener('pointerdown', onDown)
      unsubscribe()
    }
  }, [])

  return (
    <div className="transport" role="group" aria-label="Groove" data-testid="groove">
      {/* Jam's one next step once sound is on, yellow while stopped (P2-T29). */}
      <button
        type="button"
        // not while the chart can't play: fixing it is the step, which the top line names (P7-T11)
        className={
          running && !playing && !unread && !taken ? 'transport-play primary' : 'transport-play'
        }
        data-on={playing}
        aria-keyshortcuts={taken ? undefined : 'Enter'}
        disabled={!running || (unread && !playing)}
        title={blocked ?? undefined}
        onClick={playing ? groove.stop : groove.play}
      >
        <TransportIcon playing={playing} />
        {playing ? 'Stop' : 'Play'}
        {!taken && <kbd aria-hidden="true">Enter</kbd>}
      </button>
      <button
        type="button"
        className="transport-record"
        data-on={recording}
        disabled={!running || replaying || prog !== null || lickPass}
        // the exercise only from the panel that names it (P13-T7): elsewhere a free take
        onClick={
          recording
            ? groove.stop
            : () => takes.record(route === 'jam' && useShellStore.getState().panel === 'takes')
        }
      >
        <RecordIcon />
        {recording ? 'Save take' : 'Record'}
      </button>
      {dark && (
        <button
          type="button"
          className="transport-peek"
          data-on={lit}
          title="Lights the keys for one bar."
          onClick={(e) => {
            groove.peek()
            e.currentTarget.blur() // Enter stays Play's
          }}
        >
          Show the keys
        </button>
      )}
      {inBlock ? (
        <p className="transport-groove" data-testid="block-groove">
          {g.name} in {keyName({ tonic, mode })} {mode}
        </p>
      ) : (
        <>
          <label className="field">
            Groove
            <select
              value={grooveId}
              disabled={locked}
              onChange={(e) => {
                groove.setGroove(e.target.value)
                // the chart's editor shows with it (Jam's panel; Comp has none)
                if (e.target.value === CHART_ID && route === 'jam')
                  useShellStore.setState({ panel: 'chart' })
                blur(e)
              }}
            >
              {GROOVES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
              <option value={CHART_ID}>Your chart</option>
            </select>
          </label>
          <label className="field">
            Key
            <select
              value={charted ? `${tonic} ${mode}` : tonic}
              disabled={locked}
              onChange={(e) => {
                const [pc, m] = e.target.value.split(' ')
                groove.setTonic(Number(pc))
                if (m === 'major' || m === 'minor') groove.setChartMode(m)
                blur(e)
              }}
            >
              {(charted ? (['major', 'minor'] as const) : [mode]).flatMap((m) =>
                Array.from({ length: 12 }, (_, pc) => (
                  <option key={`${pc} ${m}`} value={charted ? `${pc} ${m}` : pc}>
                    {keyName({ tonic: pc, mode: m })} {m}
                  </option>
                )),
              )}
            </select>
          </label>
        </>
      )}
      <label className="tempo">
        <span>Tempo</span>
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          value={bpm}
          disabled={locked}
          onChange={(e) => groove.setBpm(Number(e.target.value))}
        />
        <output>{bpm} BPM</output>
      </label>
      <details
        ref={options}
        className="drawer groove-options"
        onToggle={(e) => {
          // One panel over the view at a time.
          if (e.currentTarget.open) useShellStore.setState({ drawer: null })
        }}
      >
        <summary>Groove options</summary>
        <div className="groove-options-body">
          <span className="tipped">
            <label className="field">
              Scale
              <select
                value={g.chordScales && eachChord ? EACH_CHORD : scale}
                onChange={(e) => {
                  if (e.target.value === EACH_CHORD) groove.eachChordsScale()
                  else groove.setScale(e.target.value as ScaleId)
                  blur(e)
                }}
              >
                {g.chordScales && <option value={EACH_CHORD}>Each chord’s scale</option>}
                {scalesOf(g).map((id) => (
                  <option key={id} value={id}>
                    {SCALE_NAMES[id]}
                  </option>
                ))}
              </select>
            </label>
            {g.chordScales && <HelpTip about="Scale" text={ABOUT.eachChord} />}
          </span>
          <label className="field">
            Drums
            <select
              value={kit ?? ''}
              onChange={(e) => {
                groove.setKit((e.target.value || null) as KitId | null)
                blur(e)
              }}
            >
              <option value="">Groove’s own ({KITS.find((k) => k.id === kitOf(g))!.name})</option>
              {KITS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
          {/* shortcut: P7-T5's audition, removed with the kit sets not picked */}
          <label className="field">
            Kit set
            <select
              value={kitSet}
              onChange={(e) => {
                groove.setKitSet(e.target.value as KitSetId)
                blur(e)
              }}
            >
              {KIT_SETS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
          {/* shortcut: P12-T5's audition, removed with the brush voicings not picked */}
          <label className="field">
            Brushes
            <select
              value={brushes}
              onChange={(e) => {
                groove.setBrushes(e.target.value as BrushSetId)
                blur(e)
              }}
            >
              {BRUSH_SETS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
          {/* shortcut: P12-T6's audition, removed with the band mixes not picked */}
          <label className="field">
            Room
            <select
              value={bandMix}
              onChange={(e) => {
                groove.setBandMix(e.target.value as BandMixId)
                blur(e)
              }}
            >
              {BAND_MIXES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <HelpOnKeys describedBy="help-text" />
          <p className="help-text" id="help-text">
            {dark
              ? 'The keys start dark here. Show the keys lights them for a bar; pick a level to keep them lit.'
              : route === 'comp'
                ? compHelp(wheelsNow, prog === null ? 'time' : step)
                : help.text}
          </p>
          {look === 'tags' && lit && (
            <p className="degree-key">
              <span>Tag colours by degree:</span>
              {DEGREE_KEY.map(([d, text]) => (
                <span key={d} data-degree={d}>
                  {text}
                </span>
              ))}
            </p>
          )}
          <span className="tipped">
            <label className="check">
              <input
                type="checkbox"
                checked={loop && prog === null && !solo}
                disabled={prog !== null || solo} // a run (Comp's, an exercise's) is one pass
                onChange={(e) => groove.setLoop(e.target.checked)}
              />
              Loop
            </label>
            <HelpTip about="Loop" text={held ? `${held} ${ABOUT.loop}` : ABOUT.loop} />
          </span>
          <span className="tipped">
            <label className="check">
              <input
                type="checkbox"
                checked={countIn || prog !== null || solo}
                disabled={prog !== null || solo} // a run always counts in
                onChange={(e) => groove.setCountIn(e.target.checked)}
              />
              Count-in
            </label>
            <HelpTip about="Count-in" text={held ? `${held} ${ABOUT.countIn}` : ABOUT.countIn} />
          </span>
        </div>
      </details>
    </div>
  )
}

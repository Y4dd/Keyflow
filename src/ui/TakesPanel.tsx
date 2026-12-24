import { BlockStep, DayPlace } from './DayNote.tsx'
import { StepKeys } from './StepKeys.tsx'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from 'react'
import {
  blueNote,
  evidence,
  landed,
  noteMarks,
  suggest,
  takeStats,
  type Evidence,
  type NoteMark,
  type Suggestion,
  type TakeStats,
} from '../analysis/stats.ts'
import { kindOf, TAKE_KINDS, takeToMidi, timelineOf, type Take } from '../analysis/take.ts'
import type { Chart } from '../grooves/chart.ts'
import { pc } from '../music/harmony.ts'
import { GROOVES } from '../grooves/library.ts'
import { keyName, noteNames } from '../music/spelling.ts'
import {
  EXERCISE,
  EXERCISES,
  exerciseFits,
  exerciseItem,
  type ExerciseId,
} from '../practice/exercises.ts'
import { exercisesFor } from '../practice/suits.ts'
import { CALL_TRIES, type CallTry } from '../practice/answer.ts'
import { examplesOf } from '../practice/examples.ts'
import { answer, useAnswerStore } from '../state/answer.ts'
import { loadItems, type StoredTake } from '../storage/db.ts'
import { useAudioStore } from '../state/audio.ts'
import { chartBlocker, grooveOf, useGrooveStore } from '../state/groove.ts'
import { songTitle } from '../state/song.ts'
import { canReplay, takes, useTakesStore, type TakesState } from '../state/takes.ts'
import { today, useTodayStore } from '../state/today.ts'
import { cantCut, lastBar, pickBar, type Cut } from '../analysis/phrase.ts'
import { barAtX, drawRoll, noteLabel, type RollFocus } from './canvas/roll.ts'
import { LickCut } from './LickCut.tsx'
import { GroupedOptions } from './GroupedOptions.tsx'
import { HelpTip } from './HelpTip.tsx'
import { TrashIcon } from './icons.tsx'
import { useDayStep, useExerciseStep } from './useDayStep.ts'

const clock = (ms: number) => {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// one formatter: making one for each of hundreds of takes is slow
// shortcut: no year; add it once takes a year apart are listed.
const WHEN = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

const KIND_LABELS = {
  free: 'Free takes',
  earlier: 'Earlier takes, free or an exercise',
  exercise: 'Exercise runs',
}

/**
 * "21 Dec, 18:04 · 1:00 · Electro-funk vamp · D minor · 108 BPM", or an exercise's run: "… · 0:20 ·
 * Space · Electro-funk vamp", as both show whole beside Save as lick's row at 1280.
 */
const takeLabel = (t: Take) =>
  [
    // a time no Date holds (a damaged backup's) would throw, and take the whole list with it
    Math.abs(t.createdAt) <= 8.64e15 ? WHEN.format(t.createdAt) : 'No date',
    clock(t.lengthMs),
    ...(t.exercise
      ? [EXERCISES.find((e) => e.id === t.exercise)?.name ?? 'Exercise', grooveName(t)]
      : [grooveName(t), keyOf(t), `${Math.round(t.bpm)} BPM`]),
  ].join(' · ')

// shortcut: a take whose groove was removed from the app shows the first groove's key mode (none
// exists yet); store the groove's name and mode in the take if one does.
const grooveName = (take: Take) =>
  take.song
    ? `Song: ${songTitle(take.song.name)}`
    : take.chart
      ? 'Your chart'
      : (GROOVES.find((g) => g.id === take.grooveId)?.name ?? 'A groove no longer in the app')

const modeOf = (take: Take) =>
  take.song?.mode ?? take.chart?.mode ?? grooveOf(take.grooveId).key.mode

const keyOf = (take: Take) => {
  const mode = modeOf(take)
  return `${keyName({ tonic: take.tonic, mode })} ${mode}`
}

/** "keyflow-neo-soul-drift-2026-11-26-2114.mid": the groove and when, in local time. */
function fileName(take: Take) {
  const d = new Date(take.createdAt)
  const two = (n: number) => String(n).padStart(2, '0')
  const date = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
  return `keyflow-${take.grooveId}-${date}-${two(d.getHours())}${two(d.getMinutes())}.mid`
}

function download(take: Take) {
  const url = URL.createObjectURL(new Blob([takeToMidi(take)], { type: 'audio/midi' }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName(take)
  a.click()
  // After the click has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** What the roll and the stats share: one take's marks, stats and evidence (P2-T11). */
interface Analysis {
  /** The take's groove in its key, or its song's chart, for the roll's chords; null: none. */
  shown: Chart | null
  names: readonly string[]
  marks: NoteMark[]
  stats: TakeStats
  suggestion: Suggestion
  evidence: Evidence | null
}

function analyse(take: StoredTake): Analysis {
  // Without its groove (or its song's chart) there are no chords to compare with.
  const shown = timelineOf(take)
  const names = noteNames({ tonic: take.tonic, mode: modeOf(take) }, take.scale)
  const marks = noteMarks(take, shown)
  const stats = takeStats(take, shown, marks)
  const suggestion = suggest(stats, take)
  const ev = evidence(suggestion, take, marks)
  return {
    shown,
    names,
    marks,
    stats,
    suggestion,
    evidence: ev,
  }
}

/** What the roll reads each frame: the stat in focus, and the bars chosen to save as a lick. */
interface RollState {
  focus: RollFocus
  cut: Cut | null
}

/**
 * The chosen take's piano roll. It reads the focus and its size each frame and redraws only when
 * one changed, so hovering a stat re-renders nothing.
 */
function Roll({
  take,
  a,
  state,
  onPick,
}: {
  take: StoredTake
  a: Analysis
  state: RefObject<RollState>
  /** While bars are being chosen: a press (drag false) or a drag over bar `bar`. */
  onPick: ((bar: number, drag: boolean) => void) | null
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let drawn = ''
    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const { width, height } = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const { focus, cut } = state.current
      const key = `${width}x${height}@${dpr} ${focus} ${cut?.from}+${cut?.bars}`
      if (key === drawn || width === 0) return
      drawn = key
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawRoll(ctx, {
        width,
        height,
        take,
        groove: a.shown,
        scale: take.scale,
        marks: a.marks,
        stats: a.stats,
        evidence: a.evidence,
        focus,
        names: a.names,
        cut,
      })
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [take, a, state])
  const { marks } = a
  const out = marks.filter((m) => !m.inScale).length
  const strong = marks.filter((m) => m.strong).length
  const chordTones = marks.filter((m) => m.chordTone).length
  const { lowest, highest } = a.stats
  const name = (n: number) => noteLabel(n, a.names)
  const pick = (e: PointerEvent<HTMLCanvasElement>, drag: boolean) => {
    const box = e.currentTarget.getBoundingClientRect()
    onPick?.(barAtX(take, box.width, e.clientX - box.left), drag)
  }
  const range =
    lowest === null || highest === null
      ? ''
      : lowest === highest
        ? `, all on ${name(lowest)}`
        : `, ${name(lowest)} to ${name(highest)}`
  return (
    <div className="roll">
      <canvas
        ref={canvasRef}
        className="roll-canvas"
        role="img"
        data-cutting={onPick !== null || undefined}
        // the bars to save as a lick, by mouse; the row's From bar and Length do it by keyboard
        onPointerDown={
          onPick
            ? (e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                pick(e, false)
              }
            : undefined
        }
        onPointerMove={onPick ? (e) => e.buttons === 1 && pick(e, true) : undefined}
        data-in-scale={marks.length - out}
        data-out={out}
        data-strong={strong}
        data-chord-tones={chordTones}
        aria-label={`Piano roll: ${marks.length} notes${range} over ${grooveName(take)}, ${clock(take.lengthMs)} long; ${marks.length - out} in the scale, ${out} outside it${a.shown ? `; ${chordTones} of ${strong} on beats 1 and 3 landed on a chord tone` : ''}`}
      />
    </div>
  )
}

const percent = (share: number) => `${Math.round(share * 100)}%`

/** "1.5 bars", "3 beats": a rest in the take's own beats, to the half. */
function restLength(ms: number, bpm: number) {
  const beats = (ms * bpm) / 60_000
  // Down, so a rest just short of a bar never reads as one beside the "bar of space" tip.
  const half = (n: number) => Math.floor(n * 2) / 2
  const [n, unit] = beats >= 4 ? [half(beats / 4), 'bar'] : [half(beats), 'beat']
  if (n === 0) return 'Under half a beat'
  return `${n} ${unit}${n === 1 ? '' : 's'}`
}

function suggestionText(s: Suggestion, take: Take, names: readonly string[]): string {
  switch (s) {
    case 'longer':
      return 'Play a little longer next time: a few phrases give you more to hear back.'
    case 'space':
      return 'Try leaving a full bar of space between phrases.'
    case 'blueNote':
      return `You haven’t used the blue note yet: try ${names[blueNote(take.tonic)]} on the way from ${names[pc(take.tonic + 5)]} to ${names[pc(take.tonic + 7)]}.`
    case 'land':
      return 'Try landing on a chord tone on beats 1 and 3: the keyboard marks them as the chords change.'
    case 'range':
      return 'Try starting your next phrase an octave higher or lower than the last.'
    case 'scale':
      return 'Try one pass using only the scale’s notes, so the outside notes you add later stand out.'
    case 'repeat':
      return 'Next time, try playing one short idea twice and changing how it ends.'
  }
}

/**
 * What the chosen take holds, in a column beside the roll (P2-T25): no score, and no Notes or
 * Range, which the roll shows. A stat that can be pointed at has a dotted underline; pointing at
 * it lights the notes it counts.
 */
function Stats({
  take,
  a,
  state,
  why,
}: {
  take: StoredTake
  a: Analysis
  state: RefObject<RollState>
  /** The id of the line that says what Chord tones on 1 and 3 counts. */
  why: string
}) {
  const { stats } = a
  // Hover (a mouse) or focus (a tap or Tab) lights the notes a stat counts on the roll.
  const point = (focus: RollFocus) => ({
    tabIndex: 0,
    onFocus: () => (state.current.focus = focus),
    onBlur: () => (state.current.focus = null),
    onPointerEnter: (e: { pointerType: string }) => {
      if (e.pointerType === 'mouse') state.current.focus = focus
    },
    onPointerLeave: (e: { pointerType: string; currentTarget: Element }) => {
      if (e.pointerType === 'mouse' && document.activeElement !== e.currentTarget)
        state.current.focus = null
    },
  })
  const { inScale, strongBeats, longestRestMs } = stats
  return (
    <dl className="take-stats" data-testid="take-stats">
      {inScale !== null && (
        <div {...point('inScale')}>
          <dt>In the scale</dt>
          <dd>{percent(inScale)}</dd>
        </div>
      )}
      {strongBeats && stats.notes > 0 && (
        <div {...point('strong')} className="take-landed" aria-describedby={why}>
          <dt>Chord tones on 1 and 3</dt>
          <dd>{landed(strongBeats)}</dd>
        </div>
      )}
      {longestRestMs !== null && (
        <div {...point('rest')}>
          <dt>Longest rest</dt>
          <dd>{restLength(longestRestMs, take.bpm)}</dd>
        </div>
      )}
    </dl>
  )
}

/**
 * The one suggestion, and the line that takes its place while Chord tones on 1 and 3 is pointed at. On
 * an exercise run's take, its verdict and tip are the one suggestion (P4-T2): never red. Save as
 * lick's line (`said`) is the one line while it shows, and its row while open (`cutting`): the
 * suggestion returns after (P6-T10).
 */
function Tip({
  take,
  a,
  why,
  said,
  cutting,
}: {
  take: StoredTake
  a: Analysis
  why: string
  said: string | null
  cutting: boolean
}) {
  const result = useTakesStore((s) => (s.result?.take === take.id ? s.result : null))
  return (
    <>
      {said !== null ? (
        <p className="take-tip lick-said" role="status">
          {said}
        </p>
      ) : result ? (
        <Verdict result={result} held={cutting} />
      ) : (
        <p className="take-tip" data-held={cutting || undefined}>
          {suggestionText(a.suggestion, take, a.names)}
        </p>
      )}
      {/* Takes the tip's place while Chord tones on 1 and 3 is pointed at, so nothing moves. */}
      <p className="take-tip take-why" id={why}>
        A chord tone is a note of the chord playing then. Playing them on 1 and 3 makes a solo
        follow the changes.
      </p>
    </>
  )
}

/**
 * The chosen take: which take and its actions, its roll with the stats beside it, and one thing
 * to try next, all fitted to the panel (P2-T25).
 */
function TakeView({
  list,
  take,
  running,
}: {
  list: readonly StoredTake[]
  take: StoredTake
  running: boolean
}) {
  const a = useMemo(() => analyse(take), [take])
  // hundreds of options, kept while a drag over the roll renders this again and again
  const options = useMemo(
    () =>
      TAKE_KINDS.map((kind) => [kind, list.filter((t) => kindOf(t) === kind)] as const)
        .filter(([, of]) => of.length > 0)
        .map(([kind, of]) => (
          <optgroup key={kind} label={KIND_LABELS[kind]}>
            {of.map((t) => (
              <option key={t.id} value={t.id}>
                {takeLabel(t)}
              </option>
            ))}
          </optgroup>
        )),
    [list],
  )
  const state = useRef<RollState>({ focus: null, cut: null })
  // Save as lick (P6-T5): the bars chosen, for this take, and the line saying how it went.
  const [cut, setCut] = useState<Cut | null>(null)
  const [said, setSaid] = useState<{ take: number; line: string } | null>(null)
  if (cut && cut.take !== take.id) setCut(null)
  if (said && said.take !== take.id) setSaid(null)
  useEffect(() => {
    state.current.cut = cut
  }, [cut])
  const cantSave = useMemo(() => cantCut(take), [take])
  const last = useMemo(() => lastBar(take), [take])
  const isReplaying = useTakesStore((s) => s.replaying === take.id)
  const why = useId()
  // The take Delete asked about, by id: a recording landing or another pick drops the question.
  const [asking, setAsking] = useState<number | null>(null)
  const askTitle = useId()
  const askedByKey = useRef(false)
  const keepRef = useRef<HTMLButtonElement>(null)
  const deleteRef = useRef<HTMLButtonElement>(null)
  const closeAsk = () => setAsking(null)
  if (asking !== null && asking !== take.id) setAsking(null) // another take is showing
  // Asked from the keyboard, focus lands on Keep, the safe side. Answered, focus that went with
  // the question comes back to Delete (the next take's, after a delete), never from elsewhere.
  const wasAsking = useRef(false)
  useEffect(() => {
    if (asking !== null && askedByKey.current) keepRef.current?.focus()
    else if (asking === null && wasAsking.current && document.activeElement === document.body)
      deleteRef.current?.focus()
    wasAsking.current = asking !== null
  }, [asking])
  return (
    <div className="take-view">
      <div className="take-head">
        {/* A select, not a list beside the roll, so the roll has the card's width (audit C). */}
        <label className="take-pick">
          Take
          <select value={take.id} onChange={(e) => takes.select(Number(e.target.value))}>
            {options}
          </select>
        </label>
        {asking === take.id ? (
          // Inline, not window.confirm, which blocks the page's scripts while it's open.
          <div
            className="take-confirm"
            role="group"
            aria-labelledby={askTitle}
            onKeyDown={(e) => {
              // Enter held on Delete repeats onto Keep once it takes focus: not a press of Keep
              if (e.key === 'Enter' && e.repeat) e.preventDefault()
              if (e.key !== 'Escape') return
              e.stopPropagation() // before Groove options' own Escape
              closeAsk()
            }}
          >
            <span id={askTitle}>Delete this take for good?</span>
            {/* Keep first, the safe side (D4) */}
            <button type="button" ref={keepRef} aria-label="Keep this take" onClick={closeAsk}>
              Keep
            </button>
            <button
              type="button"
              className="remove"
              onClick={() => {
                closeAsk()
                void takes.remove(take.id)
              }}
            >
              <TrashIcon />
              Delete take
            </button>
          </div>
        ) : cut ? (
          // Save as lick's choice takes the action pills' place, as Delete's question does
          <LickCut
            take={take}
            cut={cut}
            onChange={setCut}
            onClose={() => setCut(null)}
            onSay={(line) => setSaid({ take: take.id, line })}
          />
        ) : (
          <>
            <button
              type="button"
              disabled={!running || !canReplay(take)}
              title={
                !canReplay(take)
                  ? take.song
                    ? `Load ${songTitle(take.song.name)} in Song to replay it over the song; the export still works.`
                    : take.chart
                      ? 'Your chart has changed since, so it can’t replay over it; the export still works.'
                      : 'Its groove isn’t in the app any more, so it can’t replay; the export still works.'
                  : !running
                    ? 'Turn sound on to replay.'
                    : take.song
                      ? 'Replays over its song in Song, through the sounds set now.'
                      : 'Replays over its groove, through the sounds set now.'
              }
              onClick={
                isReplaying
                  ? takes.stopReplay
                  : () => {
                      if (take.song) location.hash = '#/song' // its keys show the song's chords
                      takes.replay(take.id)
                    }
              }
            >
              {isReplaying ? 'Stop replay' : 'Replay'}
            </button>
            <button
              type="button"
              disabled={cantSave !== null}
              title={cantSave ?? 'Pick bars of this take to learn as a lick, in every key.'}
              onClick={() => {
                setSaid(null)
                setCut({ take: take.id, from: Math.min(1, last), bars: 1 })
              }}
            >
              Save as lick
            </button>
            <button type="button" onClick={() => download(take)}>
              Export .mid
            </button>
            {/* No shortcut: a take goes only by this pill and its confirm (polish D12). */}
            <button
              type="button"
              ref={deleteRef}
              className="remove"
              aria-label="Delete this take"
              disabled={isReplaying}
              // Enter held through an answer repeats onto this pill once it has focus again: not a new ask
              onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()}
              onClick={(e) => {
                askedByKey.current = e.detail === 0 // a click from a key press has no pointer clicks
                setAsking(take.id)
              }}
            >
              <TrashIcon />
              Delete
            </button>
          </>
        )}
      </div>
      <div className="take-body">
        <Roll
          take={take}
          a={a}
          state={state}
          onPick={cut ? (bar, drag) => setCut((c) => c && pickBar(c, bar, drag, last)) : null}
        />
        <Stats take={take} a={a} state={state} why={why} />
        <Tip take={take} a={a} why={why} said={said?.line ?? null} cutting={cut !== null} />
      </div>
    </div>
  )
}

const ABOUT_EXERCISES = `An exercise is one goal over ${EXERCISE.bars} bars of the groove: pick one and start it, and the take is checked against it. Each comes back when it’s due.`

/**
 * The soloing exercise Record runs (P4-T2), a due one marked; its "?" says what the chosen one
 * asks, since an option can't carry a tip (as Comp's Rhythm). A Today block has chosen it already
 * (P13-T7). `start`: its Start is here, as a take has the room below.
 */
function ExerciseRow({ recording, start }: { recording: boolean; start: boolean }) {
  const inBlock = useTodayStore((s) => today.blockIn('jam', s) !== null)
  const exercise = useTakesStore((s) => s.exercise)
  const saved = useTakesStore((s) => s.saved)
  const chosen = EXERCISES.find((e) => e.id === exercise)
  const g = useGrooveStore((s) => grooveOf(s.grooveId))
  const callTry = useAnswerStore((s) => s.callTry)
  const [due, setDue] = useState(new Set<string>())
  useEffect(() => {
    let live = true
    const now = new Date()
    loadItems()
      .then((items) => {
        const ids = items.filter((i) => i.id.startsWith('solo:') && i.card.dueAt <= now)
        if (live) setDue(new Set(ids.map((i) => i.id)))
      })
      .catch(() => {}) // storage unavailable: nothing is marked due
    return () => {
      live = false
    }
  }, [saved])
  return (
    <div className="exercise-row">
      {!inBlock && (
        <span className="tipped">
          <label className="field">
            Exercise
            <select
              value={exercise ?? ''}
              disabled={recording}
              onChange={(e) => {
                takes.setExercise((e.target.value || null) as ExerciseId | null)
                e.currentTarget.blur() // a focused menu takes the computer keys
              }}
            >
              <option value="">Free play</option>
              <GroupedOptions
                choices={exercisesFor(g, exercise)}
                option={(x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                    {due.has(exerciseItem(x.id)) ? ' (due)' : ''}
                  </option>
                )}
              />
            </select>
          </label>
          <HelpTip
            about="Exercise"
            text={chosen ? `${chosen.name}: ${chosen.about}` : ABOUT_EXERCISES}
          />
        </span>
      )}
      {/* shortcut: P12-T2's audition of the call's sound and length, removed once one is picked */}
      {exercise === 'answer' && !inBlock && (
        <label className="field">
          Call
          <select
            value={callTry}
            disabled={recording}
            onChange={(e) => {
              useAnswerStore.setState({ callTry: e.target.value as CallTry['id'] })
              answer.prepare() // loads its sound
              e.currentTarget.blur()
            }}
          >
            {CALL_TRIES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {start && (
        <>
          <StartExercise />
          <HearOne />
        </>
      )}
      <DayPlace route="jam" />
    </div>
  )
}

/** An exercise run's verdict and its one tip, then Three-note solo's question (P12-T3). */
function Verdict({ result, held }: { result: NonNullable<TakesState['result']>; held?: boolean }) {
  const land = useTakesStore((s) => s.land ?? (s.asking ? '\u00a0' : null)) // due: its room is kept
  return (
    <p
      className="take-tip take-verdict"
      data-testid="exercise-result"
      data-met={result.met}
      data-held={held || undefined}
    >
      <strong>
        {EXERCISES.find((e) => e.id === result.exercise)?.name}: {result.met ? 'met' : 'not yet'}.
      </strong>{' '}
      {result.text}
      {land && (
        <span className="take-land" data-testid="exercise-land">
          {land}
        </span>
      )}
    </p>
  )
}

/**
 * Starts the exercise chosen (P13-T7): yellow and Enter's while nothing plays, as a lick's pass is.
 * Not while Three-note solo's question waits, which the keys answer.
 */
function StartExercise() {
  const exercise = useTakesStore((s) => EXERCISES.find((e) => e.id === s.exercise))
  const held = useTakesStore((s) => s.checking || s.asking)
  const busy = useTakesStore((s) => s.recording || s.replaying !== null)
  const running = useAudioStore((s) => s.status === 'running')
  const dayStep = useDayStep('jam') // the day's next block, offered in the top line, comes first
  const step = useExerciseStep() === 'start' && !dayStep && !held
  return (
    exercise && (
      <button
        type="button"
        className={step ? 'primary' : undefined}
        aria-keyshortcuts={step ? 'Enter' : undefined}
        disabled={!running || busy || chartBlocker() !== null}
        onClick={() => takes.record(true)}
      >
        Start {exercise.name}
        {step && <StepKeys />}
      </button>
    )
  )
}

/**
 * Plays an example of the exercise chosen (P14-T3): yellow and Enter's before Start until the
 * exercise was rated or one was heard, then beside it. None for Answer the groove, whose calls play.
 */
function HearOne() {
  const has = useTakesStore((s) => s.exercise !== null && examplesOf(s.exercise).length > 0)
  const busy = useTakesStore((s) => s.recording || s.replaying !== null || s.hearing || s.checking)
  const running = useAudioStore((s) => s.status === 'running')
  const dayStep = useDayStep('jam')
  const step = useExerciseStep() === 'hear' && !dayStep && !busy
  return (
    has && (
      <button
        type="button"
        className={step ? 'primary' : undefined}
        aria-keyshortcuts={step ? 'Enter' : undefined}
        disabled={!running || busy || chartBlocker() !== null}
        onClick={(e) => {
          e.currentTarget.blur() // Enter then stops it, and starts the learner's own
          takes.hear()
        }}
      >
        Hear one
        {step && <StepKeys />}
      </button>
    )
  )
}

/** After an example (P14-T3): it's to be answered, not copied. */
const HAND_OVER = 'Now you: borrow its rhythm, choose your own notes.'

/** After a run with nothing played (P14-T7): that, and what to do next. */
const silentLine = (exercise: ExerciseId | null) =>
  exercise === 'answer'
    ? 'No notes came in. Next time, play when it says Your turn.'
    : 'No notes came in. Next time, play over the groove.'

/**
 * Answer the groove's cue (P14-T7): "Listen" while the call plays, "Your turn" in its gap, by the
 * groove's clock. Looked up each frame and written only as it changes, never through React.
 */
function Turn() {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    let frame = 0
    let shown: boolean | null = null
    const follow = () => {
      frame = requestAnimationFrame(follow)
      const yours = answer.yours()
      if (yours === shown) return
      shown = yours
      ref.current!.textContent = yours ? 'Your turn' : 'Listen'
      ref.current!.toggleAttribute('data-yours', yours)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [])
  return <strong ref={ref} className="take-turn" data-testid="answer-turn" />
}

/**
 * What to do or how it went, in the take's place and read from the stand, with its buttons beside
 * it: before a run, the exercise's goal, Hear one and Start (P13-T7, P14-T3); in a Today block after
 * one, the verdict, Again and Next (P13-T6). A block's jam with no exercise says so.
 */
function Ask() {
  const result = useTakesStore((s) => s.result)
  const exercise = useTakesStore((s) => EXERCISES.find((e) => e.id === s.exercise))
  const block = useTodayStore((s) => today.blockIn('jam', s))
  const ran = useTodayStore((s) => today.stepIn('takes', s) !== null)
  const yours = useTakesStore((s) => s.heard && !s.hearing)
  const silent = useTakesStore((s) => s.silent)
  return (
    <div className="block-result">
      {result ? (
        <Verdict result={result} />
      ) : (
        <p className="take-goal take-ask" data-testid="exercise-ask">
          <strong>{exercise ? exercise.goal : block?.title}</strong>{' '}
          {!exercise
            ? block?.why
            : yours
              ? HAND_OVER
              : silent
                ? silentLine(exercise.id)
                : exercise.about}
        </p>
      )}
      {ran ? (
        <BlockStep route="jam" beside={<HearOne />} />
      ) : (
        <div className="block-step">
          <HearOne />
          <StartExercise />
        </div>
      )}
    </div>
  )
}

/**
 * A free take's time while it records (P13-T11), read from the stand, in the take's place: the
 * length it will be listed with. An exercise's run is as long as its bars, so it shows its goal.
 */
function TakeTime() {
  const [time, setTime] = useState(clock(0))
  useEffect(() => {
    const timer = window.setInterval(() => setTime(clock(takes.elapsed() ?? 0)), 200)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <div className="block-result">
      <p className="take-goal take-ask">
        <strong role="timer" aria-label="Recording time" data-testid="take-time">
          {time}
        </strong>{' '}
        The take lands here once it’s saved.
      </p>
    </div>
  )
}

/** Song's line in the top bar (P13-T11): where the take just recorded there went. */
export function SongNote() {
  const id = useTakesStore((s) => s.takes.find((t) => t.id === s.songTake)?.id)
  return (
    <p className="jam-line" role="status" data-testid="song-note">
      {id !== undefined && (
        <>
          Your take is in{' '}
          <a href="#/jam" onClick={() => takes.select(id)}>
            Jam’s Takes
          </a>
          .
        </>
      )}
    </p>
  )
}

/** Saved takes: pick one to see its piano roll, replay it over its groove, or export it. No tab:
 *  Jam's Takes · Mix chips name the panel (P2-T25). */
export function TakesPanel() {
  const {
    takes: list,
    selected,
    recording,
    error,
    exercise,
    asks,
    replaying,
    result,
    chosen,
    land,
    hearing,
    heard,
    silent,
  } = useTakesStore()
  useEffect(() => takes.unhear, []) // its notes would play into the view or panel opened next
  const running = useAudioStore((s) => s.status === 'running')
  const take = list.find((t) => t.id === selected) ?? list[0]
  // a run's goal, read from the stand while it plays, in the take's place (P4-T13); a free take
  // from Comp records with an exercise chosen too
  const run = useGrooveStore((s) => s.solo)
  const goal = recording && run ? EXERCISES.find((e) => e.id === exercise) : undefined
  const verdict = EXERCISES.find((e) => e.id === result?.exercise)?.name
  // Answer the groove's line after each answer, naming the call (P12-T2)
  const answerLine = useAnswerStore((s) => s.line)
  const inBlock = useTodayStore((s) => today.blockIn('jam', s) !== null)
  const g = grooveOf(useGrooveStore((s) => s.grooveId))
  const fits = exercise !== null && exerciseFits(exercise, g)
  // old takes wait until the exercise has run, and out of a Today block altogether (P13-T7)
  const ask = inBlock || (asks && fits && replaying === null)

  return (
    <section className="card takes" aria-label="Takes" data-testid="takes">
      <ExerciseRow recording={recording} start={fits && !ask && !recording} />
      {error && <p className="hint">{error}</p>}
      {/* never unmounted, so a run's verdict is announced as it lands; the take shows it */}
      <p className="visually-hidden" aria-live="polite">
        {result && `${verdict}: ${result.met ? 'met' : 'not yet'}. ${result.text}`} {land}
        {ask && !result && heard && !hearing && HAND_OVER}
        {ask && silent && silentLine(exercise)}
      </p>
      {goal?.id === 'answer' ? (
        // where its goal stood, one line each, so the cue holds still
        <div className="block-result">
          <p className="take-goal take-ask" data-testid="exercise-goal">
            <Turn /> <span data-testid="answer-line">{answerLine ?? goal.goal}</span>
          </p>
        </div>
      ) : goal ? (
        <p className="take-goal" data-testid="exercise-goal">
          <strong>{goal.name}.</strong>{' '}
          {chosen ? (
            // your three, named as you chose them (P12-T3)
            <span data-testid="three-chosen">
              {chosen} Solo on them; then it stops and checks the take.
            </span>
          ) : (
            <>{goal.about} Then it stops and checks the take.</>
          )}
        </p>
      ) : recording ? (
        <TakeTime />
      ) : ask ? (
        <Ask />
      ) : !take ? (
        // one span, so the framed line stays one flowing sentence (a flex item each otherwise)
        <p className="blurb takes-empty">
          <span>
            No takes yet. Press <strong>Record</strong> over the keys, play over the groove, then{' '}
            <strong>Save take</strong>: it lands here, to replay over its groove or export as a MIDI
            file.
          </span>
        </p>
      ) : (
        <TakeView list={list} take={take} running={running} />
      )}
    </section>
  )
}

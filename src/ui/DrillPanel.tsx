import { useEffect, useState } from 'react'
import { GROOVES } from '../grooves/library.ts'
import { isTextEntry } from '../input/computer/keyboard.ts'
import { pretty } from '../music/spelling.ts'
import { useCalibrationStore } from '../state/calibration.ts'
import { drills, useDrillStore } from '../state/drills.ts'
import { useEarStore } from '../state/ear.ts'
import { useShellStore } from '../state/route.ts'
import { session, summary, useDrillStage, useSessionStore } from '../state/session.ts'
import { today, useTodayStore, type TodayPlan, type TodayState } from '../state/today.ts'
import { useViewStore, view } from '../state/view.ts'
import type { Minutes } from '../practice/today.ts'
import { MINUTES } from '../storage/settings.ts'
import { BackIcon, CloseIcon, NextIcon } from './icons.tsx'

const check = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
  </svg>
)

const close = () => {
  session.leave()
  drills.stop()
}

const PIANO_STATE = {
  ready: '',
  loading: 'Loading the piano…',
  failed: 'The piano didn’t load, so EP keys plays.',
}

/** The prompt piano's load, and its credit: shown wherever it plays, our reading of CC BY 3.0. */
function PianoNote() {
  const piano = useEarStore((s) => s.piano)
  return (
    <>
      {piano && PIANO_STATE[piano] && (
        <span className="muted" data-testid="piano-state" aria-live="polite">
          {PIANO_STATE[piano]}
        </span>
      )}
      <span className="muted small" data-testid="piano-credit">
        Piano: Salamander Grand Piano by Alexander Holm, edited,{' '}
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">
          CC BY 3.0
        </a>
      </span>
    </>
  )
}

/** The stage's one exit (D3): a drill from Learn goes back there; a session, or its end, ends. */
const leave = () =>
  useDrillStore.getState().drill && useSessionStore.getState().status !== 'on'
    ? drills.next()
    : close()

/** Enter on the session's end within this long of it is the last drill's late Enter, not Jam. */
const END_GRACE_MS = 1000

/**
 * Practice's keys (P2-T19), so both hands stay on the keyboard. In a drill, Enter is Next once
 * the answer is right and nothing before (it sits beside the ' note key), overriding the stage's
 * focused buttons, so a fat finger never skips; links and the rest of the page keep their own
 * Enter. With nothing focused, Enter elsewhere takes the one yellow step. Escape is the stage's
 * one exit: End session, or Back to Learn. The sound drawer's Escape comes first.
 */
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Enter' && e.key !== 'Escape') return
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || isTextEntry(e.target)) return
  if (useShellStore.getState().drawer !== null) return
  const d = useDrillStore.getState()
  const s = useSessionStore.getState()
  const t = e.target
  const unfocused = !(t instanceof Element) || t === document.body
  let act: (() => void) | null = null
  if (e.key === 'Escape') act = d.drill || s.status === 'done' ? leave : null
  else if (d.drill) {
    if (!unfocused && (t.closest('a') || !t.closest('.drill-stage'))) return
    e.preventDefault()
    act = d.done ? drills.next : null
  } else if (!unfocused) return
  else if (s.status === 'done')
    act =
      performance.now() - session.endedAt() < END_GRACE_MS
        ? null
        : today.next()
          ? today.run
          : s.jam
            ? session.jam
            : session.leave
  else if (s.status === 'off') {
    const t = useTodayStore.getState().status
    // a finished day has no step for Enter to take (its Practice more is a choice, not the next step)
    act =
      t === 'planning' || t === 'done' ? null : t === 'on' ? today.run : () => void today.start()
  } else if (s.status === 'failed') act = () => location.reload()
  if (!act) return
  e.preventDefault()
  act()
}

/** "E minor, D minor pentatonic and hearing ♭3" (no serial comma, as the app's lines write lists). */
const listed = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`

const Key = ({ k }: { k: string }) => <kbd aria-hidden="true">{k}</kbd>

/**
 * What Start would run for the minutes chosen, for the start screen; null until read. Read again
 * each time the screen shows, so it follows the block just done; Start plans afresh, so a stale
 * list never runs stale.
 * shortcut: the list can lag a give-up still being saved (Close mid-drill) or the clock; re-read
 * on each save (liveQuery) if the mismatch is ever seen.
 */
function usePlan(showing: boolean, minutes: Minutes) {
  const [plan, setPlan] = useState<TodayPlan | null>(null)
  useEffect(() => {
    if (!showing) return
    let live = true
    today
      .plan(minutes)
      .then((p) => live && setPlan(p))
      .catch(() => undefined) // a chunk gone after a deploy: Start says so when pressed
    return () => {
      live = false
    }
  }, [showing, minutes])
  return plan
}

/** The day's blocks in order, each with its minutes and its one-line why; done ones checked. */
function Blocks({ day }: { day: Pick<TodayState, 'blocks' | 'ends'> }) {
  return (
    <ol className="today-blocks" data-testid="today-blocks">
      {day.blocks.map((b, i) => {
        const state = day.ends[i] ?? (i === day.ends.length ? 'next' : 'later')
        return (
          <li key={i} data-state={state}>
            <span className="today-mark" aria-hidden="true">
              {state === 'done' ? check : i + 1}
            </span>
            <span className="today-title">
              {state === 'done' && <span className="visually-hidden">Done: </span>}
              {b.title}
            </span>
            <span className="today-min">
              {state === 'skipped' ? 'skipped' : `${b.minutes} min`}
            </span>
            <span className="today-why">{b.why}</span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Drills: today's session (P2-T6), or one item from the library's Drill this (P2-T10). With nothing open, a row with the one Start; with a
 * drill open, the stage: its top row pinned to the view's top (polish D3), the drill centred in
 * the room between it and the pinned keys (P2-T13, P2-T33). Answer the
 * prompt on the keys. A stalled answer gets hints in steps (the keys they mark are on the canvas
 * keyboard). A right answer moves on by Enter, a pedal tap or, in a session, by itself after a
 * beat (P2-T19). Re-renders on a new drill, a new feedback line, a hint or the right answer,
 * never per note.
 */
export function DrillPanel() {
  const { drill, done, ms, say, played, fix, why, whyKeys, hint, retry, cue, repeat } =
    useDrillStore()
  const calibrated = useCalibrationStore((s) => s.offsetMs != null)
  const { status, at, total, extra, jam, tally, learned } = useSessionStore()
  const stage = useDrillStage()
  const day = useTodayStore()
  const minutes = useViewStore((s) => s.todayMinutes)
  const plan = usePlan(!stage && status === 'off', minutes)
  const next = day.status === 'on' ? (day.blocks[day.ends.length] ?? null) : null
  const more = plan?.blocks.length === 1 && plan.blocks[0]!.title === 'Practice more'
  const inSession = status === 'on'

  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!stage)
    return (
      <section className="drills" aria-labelledby="drills-tab" data-testid="drills">
        <h2 className="visually-hidden" id="drills-tab">
          Today
        </h2>
        {/* Today (P7-T2): the one step, its line and the minutes, then the day's blocks */}
        <div className="drills-row">
          {next ? (
            <>
              <button
                type="button"
                className={status === 'failed' ? undefined : 'primary'}
                aria-keyshortcuts={status === 'failed' ? undefined : 'Enter'}
                onClick={today.run}
              >
                Next: {next.title} {status !== 'failed' && <Key k="Enter" />}
              </button>
              <button type="button" onClick={today.skip}>
                Skip it
              </button>
            </>
          ) : day.status === 'done' ? (
            // the day is over, so no yellow step: more of what you know, never a new day's new things
            // (P7-T8's backlog: "That's today" beside a yellow Start said stop and go at once)
            <button
              type="button"
              disabled={status === 'building'}
              onClick={() => void session.start(true)}
            >
              Practice more
            </button>
          ) : (
            <button
              type="button"
              className={status === 'failed' ? undefined : 'primary'}
              disabled={status === 'building' || day.status === 'planning'}
              aria-keyshortcuts={status === 'failed' ? undefined : 'Enter'}
              onClick={() => void today.start()}
            >
              {more ? 'Practice more' : 'Start today’s session'}{' '}
              {status !== 'failed' && <Key k="Enter" />}
            </button>
          )}
          <p className="drills-what" data-testid="today-line" aria-live="polite">
            {/* the block just ended says its result first, its mode's own line */}
            {day.result && (
              <>
                <strong>{day.blocks[day.ends.length - 1]!.title}:</strong> {day.result}{' '}
              </>
            )}
            {day.status === 'done' ? (
              <>That’s today.{day.when && ` The next review is ${day.when}.`}</>
            ) : day.result || (next && next.kind !== 'core') ? null : (
              <>
                Answer on the keys; a right answer moves on by itself, or by Enter or the pedal. To
                drill one chord or scale, find it in <a href="#/learn">Learn</a>.
              </>
            )}
          </p>
          {day.status !== 'on' && day.status !== 'planning' && (
            <div className="chips today-minutes" role="radiogroup" aria-label="Minutes">
              <span className="chips-label" aria-hidden="true">
                Today
              </span>
              {MINUTES.map((m) => (
                <label key={m} className="chip">
                  <input
                    type="radio"
                    name="today-minutes"
                    checked={m === minutes}
                    onChange={() => {
                      view.setTodayMinutes(m)
                      if (day.status === 'done') today.reset() // show what Start will run
                    }}
                  />
                  {m} min
                </label>
              ))}
            </div>
          )}
        </div>
        <Blocks
          day={
            day.status === 'on' || day.status === 'done'
              ? day
              : { blocks: plan?.blocks ?? [], ends: [] }
          }
        />
        {status === 'failed' && (
          <div className="drills-failed" role="alert" data-testid="session-failed">
            <p>Today’s session didn’t load. Reload the page, then start again.</p>
            <button
              type="button"
              className="primary"
              aria-keyshortcuts="Enter"
              onClick={() => location.reload()}
            >
              Reload <Key k="Enter" />
            </button>
          </div>
        )}
      </section>
    )

  const ended = !drill
  // a hint and a miss replace each other, so feedback never stacks past two lines
  // (learning-design.md checklist, rule 4): a hint clears the miss, a miss hides it. The answer
  // step stays, in place of what was played: it's what to play
  const hintShown = hint && (!say || hint.level === 3)
  // the say-the-names cue (P11-T4) holds the hint's line until a hint takes it; the retry says its own
  const sayCue = !!cue && !done && !retry && !hintShown
  return (
    <section className="drill-stage" aria-labelledby="drills-tab" data-testid="drills">
      <h2 className="visually-hidden" id="drills-tab">
        Drills
      </h2>
      {drill && (
        <div className="stage-bar">
          {/* Left, moving through the task; right, the one exit, named for where it goes (D3). */}
          {inSession && (
            <div className="session-progress">
              <ol className="session-dots" aria-hidden="true">
                {Array.from({ length: total }, (_, i) => (
                  <li key={i} data-at={i + 1 < at ? 'past' : i + 1 === at ? 'now' : 'next'} />
                ))}
              </ol>
              <span className="drill-step" data-testid="session-count">
                Session: {at} of {total}
              </span>
              <button
                type="button"
                className={done ? 'drill-on primary' : 'drill-on'}
                aria-keyshortcuts={done ? 'Enter' : undefined}
                onClick={drills.next}
              >
                <NextIcon />
                {done ? 'Next' : 'Skip this one'}
                {done && <Key k="Enter" />}
              </button>
              {/* why the count grew (P11-T6): in the top row, so the stage's two lines stay two,
                  and after Skip, so the button holds still between drills */}
              {repeat && (
                <span className="drill-back" data-testid="drill-back">
                  Back for a try on your own
                </span>
              )}
            </div>
          )}
          {inSession ? (
            <button type="button" className="leave" aria-keyshortcuts="Escape" onClick={close}>
              <CloseIcon />
              End session <Key k="Esc" />
            </button>
          ) : (
            <button
              type="button"
              className={done ? 'leave primary' : 'leave'}
              aria-keyshortcuts={done ? 'Enter Escape' : 'Escape'}
              onClick={drills.next}
            >
              <BackIcon />
              Back to Learn <Key k={done ? 'Enter' : 'Esc'} />
            </button>
          )}
        </div>
      )}
      {ended ? (
        <div className="drill" data-testid="session-done">
          <p className="drill-prompt">
            {total === 0
              ? 'Nothing is due right now.'
              : extra
                ? 'That’s the extra round.'
                : 'That’s today’s session.'}
          </p>
          <p className="drill-detail" data-testid="session-summary">
            {total === 0 ? 'New items come as the ones you have settle in.' : summary(tally)}
          </p>
          {learned.length > 0 && (
            // what was new, named; the Jam below is the one place to use it (checklist rule 12)
            <p className="drill-detail" data-testid="session-new">
              New today: {listed(learned)}.
            </p>
          )}
          <div className="actions">
            {next && (
              // a day's next block is the one step; what's new keeps its Jam beside it (rule 12)
              <button
                type="button"
                className="primary"
                aria-keyshortcuts="Enter"
                onClick={today.run}
              >
                Next: {next.title} <Key k="Enter" />
              </button>
            )}
            {jam && (!next || learned.length > 0) && (
              <button
                type="button"
                className={next ? undefined : 'primary'}
                aria-keyshortcuts={next ? undefined : 'Enter'}
                onClick={session.jam}
              >
                Jam: {jam.chord ? `play ${jam.chord}` : `${pretty(jam.root)} ${jam.scale}`} over the{' '}
                {GROOVES.find((g) => g.id === jam.grooveId)?.name.toLowerCase()}{' '}
                {!next && <Key k="Enter" />}
              </button>
            )}
            <button
              type="button"
              className={jam || next ? undefined : 'primary'}
              aria-keyshortcuts={jam || next ? undefined : 'Enter'}
              onClick={session.leave}
            >
              Back to progress {!jam && !next && <Key k="Enter" />}
            </button>
          </div>
        </div>
      ) : (
        <div className="drill" data-state={done ? 'done' : 'now'} data-item={drill.item}>
          <p className="drill-prompt" data-testid="drill-prompt">
            {drill.prompt}
          </p>
          {drill.detail && <p className="drill-detail">{drill.detail}</p>}
          {drill.kind === 'ear' && (
            <div className="actions">
              <button type="button" onClick={drills.replay}>
                Hear it again
              </button>
              {!drill.loop && <PianoNote />}
            </div>
          )}
          {drill.kind === 'scale' && drill.bpm !== null && !calibrated && (
            <p className="hint timing-offer" data-testid="timing-offer">
              This one is in time. For fair timing, <a href="#/setup">calibrate Timing in Setup</a>{' '}
              first; it takes one short tap test{inSession && ', and this drill waits'}.
            </p>
          )}
          <div
            className="drill-result"
            aria-live="polite"
            data-testid="drill-result"
            data-fix={fix?.map((k) => k.note).join(' ')}
          >
            {done ? (
              <>
                <span className="sticker drill-check">{check}</span>
                <span>
                  <strong>Right</strong>, in {((ms ?? 0) / 1000).toFixed(1)} s
                  {drill.kind === 'chordInKey' && `: ${drill.chordName}`}
                  {drill.kind === 'ear' && `: ${drill.solution}`}
                </span>
                {say && <span className="muted">{say}</span>}
                {why && (
                  <>
                    <span className="drill-break" />
                    <span
                      className="drill-why"
                      data-testid="drill-why"
                      data-keys={whyKeys?.map((k) => `${k.note}:${k.degree ?? ''}`).join(' ')}
                    >
                      {why}
                    </span>
                    <PianoNote />
                  </>
                )}
              </>
            ) : (
              // P4-T18: one action first, the drill's most prominent line; what was played under it
              <>
                <span className="drill-act">{say ?? ' '}</span>
                {/* the say-the-names cue takes the second line in its place (P11-T4, rule 4) */}
                {played && hint?.level !== 3 && !sayCue && (
                  <span className="drill-played muted" data-testid="drill-played">
                    {played}
                  </span>
                )}
              </>
            )}
          </div>
          <p
            className="drill-hint"
            data-testid="drill-hint"
            data-level={hint?.level}
            data-keys={hint?.keys.map((k) => k.note).join(' ')}
          >
            {hintShown ? (
              <>
                <span className="drill-step">Hint {hint.level}</span> {hint.say}
              </>
            ) : (
              sayCue && <span data-testid="drill-cue">{cue}</span>
            )}
          </p>
        </div>
      )}
    </section>
  )
}

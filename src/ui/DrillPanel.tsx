import { useEffect, useState } from 'react'
import { GROOVES } from '../grooves/library.ts'
import { isTextEntry } from '../input/computer/keyboard.ts'
import { pretty } from '../music/spelling.ts'
import { useCalibrationStore } from '../state/calibration.ts'
import { drills, useDrillStore } from '../state/drills.ts'
import { useEarStore } from '../state/ear.ts'
import { useShellStore } from '../state/route.ts'
import {
  session,
  summary,
  useDrillStage,
  useSessionStore,
  type StartPlan,
} from '../state/session.ts'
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
        : s.jam
          ? session.jam
          : session.leave
  else if (s.status === 'off') act = () => void session.start()
  else if (s.status === 'failed') act = () => location.reload()
  if (!act) return
  e.preventDefault()
  act()
}

/** "E minor, D minor pentatonic and hearing ♭3" (no serial comma, as the app's lines write lists). */
const listed = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`

const Key = ({ k }: { k: string }) => <kbd aria-hidden="true">{k}</kbd>

/**
 * What Start would play, for the start row; null until read. Read again each time the row shows,
 * so it follows the session just done; start() builds afresh, so a stale row never plays stale.
 * shortcut: the row can lag a give-up still being saved (Close mid-drill) or the clock ("in 20
 * minutes" stays once it's due); re-read on each save (liveQuery) if the mismatch is ever seen.
 */
function usePlan(showing: boolean) {
  const [plan, setPlan] = useState<StartPlan | null>(null)
  useEffect(() => {
    if (!showing) return
    let live = true
    session
      .plan()
      .then((p) => live && setPlan(p))
      .catch(() => undefined) // a chunk gone after a deploy: Start says so when pressed
    return () => {
      live = false
    }
  }, [showing])
  return plan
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
  const { drill, done, ms, say, played, fix, why, whyKeys, hint } = useDrillStore()
  const calibrated = useCalibrationStore((s) => s.offsetMs != null)
  const { status, at, total, extra, jam, tally, learned } = useSessionStore()
  const stage = useDrillStage()
  const plan = usePlan(!stage && status === 'off')
  const more = plan?.kind === 'more'
  const inSession = status === 'on'

  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!stage)
    return (
      <section className="drills" aria-labelledby="drills-tab" data-testid="drills">
        <h2 className="visually-hidden" id="drills-tab">
          Drills
        </h2>
        <div className="drills-row">
          <button
            type="button"
            className={status === 'failed' ? undefined : 'primary'}
            disabled={status === 'building'}
            aria-keyshortcuts={status === 'failed' ? undefined : 'Enter'}
            onClick={() => void session.start()}
          >
            {more ? 'Practice more' : 'Start today’s session'}{' '}
            {status !== 'failed' && <Key k="Enter" />}
          </button>
          {more ? (
            <p className="drills-what">
              Nothing is due
              {plan.when && `; the next review is ${plan.when}`}. Practice more goes over the ones
              you know least, about two minutes. To drill one chord or scale, find it in{' '}
              <a href="#/learn">Learn</a>.
            </p>
          ) : (
            <p className="drills-what">
              About five minutes{plan?.due ? `, ${plan.due} due` : ''}: what’s due, then a few new
              things. Answer on the keys; a right answer moves on by itself, or press Enter or tap
              the pedal. To drill one chord or scale, find it in <a href="#/learn">Learn</a>.
            </p>
          )}
        </div>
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
            {jam && (
              <button
                type="button"
                className="primary"
                aria-keyshortcuts="Enter"
                onClick={session.jam}
              >
                Jam: {jam.chord ? `play ${jam.chord}` : `${pretty(jam.root)} ${jam.scale}`} over the{' '}
                {GROOVES.find((g) => g.id === jam.grooveId)?.name.toLowerCase()} <Key k="Enter" />
              </button>
            )}
            <button
              type="button"
              className={jam ? undefined : 'primary'}
              aria-keyshortcuts={jam ? undefined : 'Enter'}
              onClick={session.leave}
            >
              Back to progress {!jam && <Key k="Enter" />}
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
                {played && hint?.level !== 3 && (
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
            {/* a hint and a miss replace each other, so feedback never stacks past two lines
                (learning-design.md checklist, rule 4): a hint clears the miss, a miss hides it.
                The answer step stays, in place of what was played: it's what to play */}
            {hint && (!say || hint.level === 3) && (
              <>
                <span className="drill-step">Hint {hint.level}</span> {hint.say}
              </>
            )}
          </p>
        </div>
      )}
    </section>
  )
}

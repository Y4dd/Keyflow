import { useEffect, useRef, useState } from 'react'
import { harmonyAt, PPQ, BEATS_PER_BAR, STEPS_PER_BEAT, transpose } from '../grooves/groove.ts'
import type { Lick, LickTag } from '../grooves/lick.ts'
import { chordSymbol, noteNames } from '../music/spelling.ts'
import { lickPitches } from '../grooves/lick.ts'
import {
  barStarts,
  lickBars,
  lickItem,
  shownKeys,
  type NoteMark,
  type Stage,
} from '../practice/licks.ts'
import { grooveOf, useGrooveStore } from '../state/groove.ts'
import { licks, licksFor, stepLabel, useLickStore } from '../state/licks.ts'
import { isMine, myLicks, useMyLicks } from '../state/mylicks.ts'
import { useTakesStore } from '../state/takes.ts'
import { today, useTodayStore } from '../state/today.ts'
import { useAudioStore } from '../state/audio.ts'
import { RATING } from '../practice/grading.ts'
import { BlockStep, DayPlace } from './DayNote.tsx'
import { HelpTip } from './HelpTip.tsx'
import { StepKeys } from './StepKeys.tsx'
import { useDayStep } from './useDayStep.ts'
import { BendIcon, SlideIcon, TrashIcon } from './icons.tsx'

// Jam's Licks panel (P6-T4): pick a lick that fits the groove, see its notes on the beat grid,
// and climb the ladder: Listen, Slowly, At tempo, From memory (rated), Jam. One step's button is
// the yellow one, Enter presses it; one line says how the last pass went. No card tab: Jam's
// chips name the panel (P2-T25). The store changes on clicks and passes, never per note: while a
// pass plays, an animation frame follows it on the grid (P6-T12), writing the DOM directly.

const STEP_NAMES: Record<Stage, string> = {
  listen: 'Listen',
  slow: 'Slowly',
  full: 'At tempo',
  memory: 'From memory',
  jam: 'Jam',
}

const TAG_NAMES: Record<LickTag, string> = {
  slide: 'Slide',
  blue: 'Blue note',
  motif: 'Repeated motif',
  target: 'Lands on a chord tone',
}

const MARK_WORDS: Record<NoteMark, string> = {
  good: 'on time',
  early: 'early',
  late: 'late',
  wrong: 'wrong key',
  missed: 'missed',
}

const ABOUT = `A lick is a short phrase to learn by heart, then drop into your solos. Listen, play along slowly with its keys shown, then at tempo as they fade, then from memory: that pass is rated and the lick comes back when it’s due. A slide holds the key before into the next, so the lead glides; a bend lifts the note one scale step after you press it (the pedal in Bend mode, or the laptop bend key).`

/** The step's button: what it plays. */
// Stable, so it focuses once, as the question opens, not on every render
const focusOnMount = (b: HTMLButtonElement | null) => b?.focus()

/** "Fits from bar 1 or 2, over Dm7." in the groove's key. */
function fitLine(lick: Lick, grooveId: string, tonic: number): string {
  const base = grooveOf(grooveId)
  const g = transpose(base, tonic - base.key.tonic)
  const starts = barStarts(lick, base)
  const names = noteNames(g.key, lick.scale)
  const chords = lick.over.map((_, i) => {
    const beat = starts[0]! + lick.over.slice(0, i).reduce((sum, c) => sum + c.beats, 0)
    return chordSymbol(harmonyAt(g, beat * PPQ, lick.scale), names)
  })
  const bars = starts.map((b) => b / BEATS_PER_BAR + 1)
  const where =
    bars.length === 1 ? `bar ${bars[0]}` : `bar ${bars.slice(0, -1).join(', ')} or ${bars.at(-1)}`
  return `Fits from ${where} of the loop, over ${chords.join(' then ')}.`
}

/**
 * The lick's notes on its bars' 16th grid: names shown as far as the step shows the keys. While a
 * pass plays, a playhead crosses it in time, the note sounding takes the playing mark, the notes
 * ended dim and a note missed (or a wrong key) takes the miss frame once its window closes.
 */
function Grid({
  lick,
  tonic,
  shown,
}: {
  lick: Lick
  tonic: number
  shown: 'all' | 'first' | 'none'
}) {
  const grade = useLickStore((s) => s.grade)
  const passing = useLickStore((s) => s.passing)
  const gridRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLSpanElement>(null)
  const names = noteNames({ tonic, mode: lick.mode }, lick.scale)
  const keys = lickPitches(lick, tonic)
  const bars = lickBars(lick)
  const barSteps = BEATS_PER_BAR * STEPS_PER_BEAT

  useEffect(() => {
    const head = headRef.current
    const els = gridRef.current?.querySelectorAll<HTMLElement>('.lick-note')
    if (!passing || !head || !els) return
    // reduced motion: the playhead steps by 16ths instead of gliding
    const steps = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let shown = ''
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const f = licks.follow()
      const step = f?.step ?? null
      head.hidden = step === null
      if (step !== null) {
        const at = Math.min(steps ? Math.floor(step) : step, bars * barSteps)
        const bar = Math.min(Math.floor(at / barSteps), bars - 1)
        head.style.gridRow = String(bar + 2)
        head.style.setProperty('--at', String(at / barSteps - bar))
      }
      if (!f) return // the settle after the last bar: the marks hold until the grade
      const key = `${f.place.now} ${f.place.ended} ${f.missed.join()}`
      if (key === shown) return
      shown = key
      els.forEach((el, i) => {
        el.toggleAttribute('data-now', f.place.now === i)
        el.toggleAttribute('data-played', i < f.place.ended)
        el.toggleAttribute('data-missed', f.missed[i] === true)
      })
    }
    draw()
    return () => {
      cancelAnimationFrame(frame)
      head.hidden = true
      els.forEach((el) => {
        el.removeAttribute('data-now')
        el.removeAttribute('data-played')
        el.removeAttribute('data-missed')
      })
    }
  }, [passing, lick, bars, barSteps])

  return (
    <div
      ref={gridRef}
      className="lick-grid"
      style={{ gridTemplateRows: `auto repeat(${bars}, var(--lick-row))` }}
    >
      {Array.from({ length: BEATS_PER_BAR }, (_, b) => (
        <span
          key={b}
          className="lick-beat"
          aria-hidden="true"
          style={{ gridColumn: `${b * 4 + 1} / span 4` }}
        >
          {b + 1}
        </span>
      ))}
      {Array.from({ length: bars }, (_, bar) =>
        Array.from({ length: BEATS_PER_BAR }, (_, b) => (
          <span
            key={`${bar} ${b}`}
            className="lick-beat-cell"
            aria-hidden="true"
            style={{ gridRow: bar + 2, gridColumn: `${b * 4 + 1} / span 4` }}
          />
        )),
      )}
      <span ref={headRef} className="lick-playhead" aria-hidden="true" hidden />
      <ol className="lick-notes" role="list" aria-label="The lick’s notes">
        {lick.notes.map((n, i) => {
          const bar = Math.floor(n.step / barSteps)
          const col = n.step % barSteps
          const name =
            shown === 'all' || (shown === 'first' && i === 0) ? names[keys[i]! % 12]! : null
          const mark = grade?.[i]
          return (
            <li
              key={i}
              className="lick-note"
              data-mark={mark}
              style={{
                gridRow: bar + 2,
                gridColumn: `${col + 1} / span ${Math.min(n.length, barSteps - col)}`,
              }}
            >
              <span className="lick-name">
                {n.glide && <SlideIcon />}
                {name ?? <span className="visually-hidden">hidden</span>}
                {n.bend ? <BendIcon /> : null}
              </span>
              <span className="visually-hidden">
                {`, note ${i + 1}`}
                {n.glide ? ', slide in' : ''}
                {n.bend ? ', bend up' : ''}
              </span>
              {mark && mark !== 'good' && <span className="lick-mark">{MARK_WORDS[mark]}</span>}
              {mark === 'good' && <span className="visually-hidden">, on time</span>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function LicksPanel() {
  const grooveId = useGrooveStore((s) => s.grooveId)
  const tonic = useGrooveStore((s) => s.tonic)
  const recording = useTakesStore((s) => s.recording || s.replaying !== null)
  // Enter stops what plays (its Jam step loops the groove), or runs the day's next block
  const playing = useGrooveStore((s) => s.playing)
  const dayStep = useDayStep('jam')
  // yellow once sound runs, as the transport's Play: before that, Start audio is the step
  const running = useAudioStore((s) => s.status === 'running')
  const { lick: id, ladder, passing, line, due, firstAsked, rated } = useLickStore()
  // a Today block after a run (P13-T6): its two buttons take the pass's button's place
  const blockStep = useTodayStore((s) => today.stepIn('licks', s))
  const inBlock = useTodayStore((s) => today.blockIn('jam', s) !== null)
  useMyLicks((s) => s.mine) // your licks, read again on entering (P6-T5)
  const list = licksFor(grooveId)
  // the lick Delete asked about: another pick drops the question (as a take's)
  const [asking, setAsking] = useState<string | null>(null)
  const lick = list.find((l) => l.id === id)
  const first = list[0]?.id ?? null

  useEffect(() => {
    licks.enter(first)
    return () => licks.leave()
    // once per visit: a groove change is the store's to follow (src/state/licks.ts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!lick)
    return (
      <section className="card licks" aria-label="Licks" data-testid="licks">
        <p className="blurb takes-empty">
          <span>No lick fits this groove yet: pick another groove in the dock.</span>
        </p>
      </section>
    )

  const stage = ladder?.stage ?? null
  const deciding = asking === lick.id
  // the delete question, while open, is the next step: no yellow here, and Enter is Keep
  const isStep = !deciding && !playing && !dayStep
  const shown =
    !ladder || stage === 'listen' || stage === 'jam' ? 'all' : shownKeys(ladder, firstAsked)
  return (
    <section className="card licks" aria-label="Licks" data-testid="licks">
      <div className="lick-head">
        <span className="tipped">
          <label className="field">
            Lick
            <select
              value={lick.id}
              disabled={passing}
              onChange={(e) => {
                licks.choose(e.target.value)
                e.currentTarget.blur() // a focused menu takes the computer keys
              }}
            >
              {list
                .filter((l) => !isMine(l.id))
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                    {due.has(lickItem(l.id, tonic)) ? ' (due)' : ''}
                  </option>
                ))}
              {list.some((l) => isMine(l.id)) && (
                <optgroup label="Yours">
                  {list
                    .filter((l) => isMine(l.id))
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                        {due.has(lickItem(l.id, tonic)) ? ' (due)' : ''}
                      </option>
                    ))}
                </optgroup>
              )}
            </select>
          </label>
          <HelpTip about="Licks" text={ABOUT} />
        </span>
        <div className="chips" role="radiogroup" aria-label="Step">
          {(Object.keys(STEP_NAMES) as Stage[]).map((s) => (
            <label key={s} className="chip">
              <input
                type="radio"
                name="lick-step"
                checked={stage === s}
                disabled={passing || !ladder}
                onChange={() => licks.go(s)}
              />
              {STEP_NAMES[s]}
            </label>
          ))}
        </div>
        <DayPlace route="jam" />
      </div>
      {/* a Today block's verdict takes this line's room (P13-T6) */}
      <p className="lick-about" hidden={blockStep !== null}>
        {(lick.tags.length > 0 || isMine(lick.id)) && (
          <span className="lick-tags">
            {isMine(lick.id)
              ? 'Yours, from a take'
              : lick.tags.map((t) => TAG_NAMES[t]).join(' · ')}
            .
          </span>
        )}{' '}
        {fitLine(lick, grooveId, tonic)}
      </p>
      <Grid lick={lick} tonic={tonic} shown={shown} />
      <div className="lick-foot" data-block={blockStep !== null || undefined}>
        <div className="lick-actions">
          {passing ? (
            <button type="button" data-on="true" onClick={licks.stop}>
              Stop
            </button>
          ) : blockStep ? null : (
            <button
              type="button"
              className={running && isStep ? 'primary' : undefined}
              disabled={!ladder || recording}
              aria-keyshortcuts={isStep ? 'Enter' : undefined}
              onClick={(e) => {
                e.currentTarget.blur() // Enter then stops what it starts
                licks.play()
              }}
            >
              {stepLabel(ladder)}
              {isStep && <StepKeys />}
            </button>
          )}
          {stage === 'memory' && (
            <button type="button" disabled={passing || firstAsked} onClick={licks.showFirst}>
              Show the first key
            </button>
          )}
          {isMine(lick.id) &&
            !inBlock &&
            (deciding ? (
              // inline, as a take's Delete: its ratings stay, the lick goes (P6-T5)
              <span className="take-confirm" role="group" aria-label="Delete this lick for good?">
                <span>Delete this lick for good?</span>
                <button type="button" ref={focusOnMount} onClick={() => setAsking(null)}>
                  Keep
                </button>
                <button
                  type="button"
                  className="remove"
                  disabled={passing}
                  onClick={() => {
                    setAsking(null)
                    const next = list.find((l) => l.id !== lick.id)?.id ?? null
                    void myLicks
                      .remove(lick.id)
                      .then(() => licks.choose(next))
                      .catch((err: unknown) =>
                        console.error('Keyflow: could not delete the lick', err),
                      )
                  }}
                >
                  <TrashIcon />
                  Delete lick
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="remove"
                aria-label="Delete this lick"
                disabled={passing}
                onClick={() => setAsking(lick.id)}
              >
                <TrashIcon />
                Delete
              </button>
            ))}
        </div>
        <p className="lick-line" aria-live="polite" data-testid="lick-line">
          {blockStep && rated !== null && (
            <strong>From memory: {rated >= RATING.good ? 'met' : 'not yet'}. </strong>
          )}
          {line}
        </p>
        <BlockStep route="jam" again={stepLabel(ladder)} />
      </div>
    </section>
  )
}

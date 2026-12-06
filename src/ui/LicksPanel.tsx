import { useEffect } from 'react'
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
import { licks, licksFor, useLickStore } from '../state/licks.ts'
import { useTakesStore } from '../state/takes.ts'
import { useAudioStore } from '../state/audio.ts'
import { HelpTip } from './HelpTip.tsx'
import { BendIcon, SlideIcon } from './icons.tsx'

// Jam's Licks panel (P6-T4): pick a lick that fits the groove, see its notes on the beat grid,
// and climb the ladder: Listen, Slowly, At tempo, From memory (rated), Jam. One step's button is
// the yellow one, Enter presses it; one line says how the last pass went. No card tab: Jam's
// chips name the panel (P2-T25). The store changes on clicks and passes, never per note.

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
function actionLabel(stage: Stage, bpm: number): string {
  switch (stage) {
    case 'listen':
      return 'Listen'
    case 'slow':
    case 'full':
      return `Play along at ${bpm} BPM`
    case 'memory':
      return 'Play from memory'
    case 'jam':
      return 'Jam with it'
  }
}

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

/** The lick's notes on its bars' 16th grid: names shown as far as the step shows the keys. */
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
  const names = noteNames({ tonic, mode: lick.mode }, lick.scale)
  const keys = lickPitches(lick, tonic)
  const bars = lickBars(lick)
  const barSteps = BEATS_PER_BAR * STEPS_PER_BEAT
  return (
    <div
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
  // yellow once sound runs, as the transport's Play: before that, Start audio is the step
  const running = useAudioStore((s) => s.status === 'running')
  const { lick: id, ladder, passing, line, due, firstAsked } = useLickStore()
  const list = licksFor(grooveId)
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
              {list.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                  {due.has(lickItem(l.id, tonic)) ? ' (due)' : ''}
                </option>
              ))}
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
      </div>
      <p className="lick-about">
        <span className="lick-tags">{lick.tags.map((t) => TAG_NAMES[t]).join(' · ')}.</span>{' '}
        {fitLine(lick, grooveId, tonic)}
      </p>
      <Grid lick={lick} tonic={tonic} shown={shown} />
      <div className="lick-foot">
        <div className="lick-actions">
          {passing ? (
            <button type="button" data-on="true" onClick={licks.stop}>
              Stop
            </button>
          ) : (
            <button
              type="button"
              className={running ? 'primary' : undefined}
              disabled={!ladder || recording}
              aria-keyshortcuts="Enter"
              onClick={licks.play}
            >
              {ladder ? actionLabel(ladder.stage, ladder.bpm) : 'Listen'}
              <kbd aria-hidden="true">Enter</kbd>
            </button>
          )}
          {stage === 'memory' && (
            <button type="button" disabled={passing || firstAsked} onClick={licks.showFirst}>
              Show the first key
            </button>
          )}
        </div>
        <p className="lick-line" aria-live="polite" data-testid="lick-line">
          {line}
        </p>
      </div>
    </section>
  )
}

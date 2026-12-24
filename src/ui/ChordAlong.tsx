import { BlockStep, DayPlace } from './DayNote.tsx'
import { useEffect, useRef, useState } from 'react'
import { spansOf, type ChordSpan, type RhythmPattern } from '../analysis/comping.ts'
import { harmonyAt, PPQ, STEPS_PER_BEAT, type Groove } from '../grooves/groove.ts'
import { laneAt, laneBlocks, laneEnd, laneOnsets } from '../grooves/lane.ts'
import { RHYTHMS, rhythmOf } from '../grooves/rhythms.ts'
import { nextProgKey, PROGRESSIONS, progOf } from '../music/progressions.ts'
import { chordSymbol, keyName, noteNames, numeralText } from '../music/spelling.ts'
import { RUN, STEP_NAMES, stepsFor } from '../practice/comprun.ts'
import { progressionsFor, rhythmsFor } from '../practice/suits.ts'
import { useAudioStore } from '../state/audio.ts'
import { useTodayStore } from '../state/today.ts'
import { compRun, useCompRunStore, type CompRunState } from '../state/comprun.ts'
import { CHART_ID } from '../grooves/chart.ts'
import { grooveFor } from '../grooves/library.ts'
import {
  groove,
  grooveOf,
  looping,
  playTick,
  shownGroove,
  shownRhythm,
  useGrooveStore,
} from '../state/groove.ts'
import { loadItems } from '../storage/db.ts'
import { GroupedOptions } from './GroupedOptions.tsx'
import { HelpTip } from './HelpTip.tsx'

/** The lane's reach: beats shown before the playhead and in all. */
const BEHIND = 2
const WIDTH = 16
/** The rhythm strip under the blocks, CSS px: an 18px accent with room around it. */
const FOOT = 30

interface Loop {
  at: string
  groove: Groove
  spans: ChordSpan[]
  symbols: string[]
  /** Each span's numeral as written (♭VII9), beside its symbol (P8-T5). */
  numerals: string[]
  rhythm: RhythmPattern | null
  /** Each rhythm onset's length in ticks, by its tick in the bar. */
  lengths: Map<number, number>
}

const loopKey = () => {
  const { grooveId, tonic, scale, prog, rhythm } = useGrooveStore.getState()
  return `${grooveId} ${tonic} ${scale} ${prog} ${rhythm}`
}

function loopOf(): Loop {
  const { scale, rhythm: id } = useGrooveStore.getState()
  const groove = shownGroove()
  const names = noteNames(groove.key, scale)
  const length = groove.progression.reduce((sum, s) => sum + s.beats, 0) * PPQ
  const spans = spansOf(groove.progression, groove.key.tonic, length)
  const chords = spans.map((s) => harmonyAt(groove, s.start, scale))
  const symbols = chords.map((h) => chordSymbol(h, names))
  const numerals = chords.map((h) => numeralText(h.rn))
  const rhythm = shownRhythm()
  const hits = RHYTHMS.find((r) => r.id === id)?.hits ?? []
  const lengths = new Map(
    rhythm?.onsets.map((o, i) => [o.tick, (hits[i]!.length * PPQ) / STEPS_PER_BEAT]),
  )
  return { at: loopKey(), groove, spans, symbols, numerals, rhythm, lengths }
}

/**
 * Comp's chord-along view (P3-T1): the chord now at prompt size with its numeral, the next and
 * the beats to go before it, and a lane of the chords scrolling past a playhead in time with the
 * groove (on the beat, not half a beat ahead like the keyboard's suggested voicing, which is
 * ready before the change). One animation frame a frame while playing draws the lane; the text
 * is written to the DOM only when it changes, never through React, and only the chord is
 * announced.
 * With a progression chosen (P3-T11) the lane is the whole run, and each span gets its mark once
 * its score is final; a finished run's lane shows the whole run at once, marked.
 * With a rhythm pattern chosen (P3-T5) its hits run along the lane's foot, where scoring expects
 * them (laneOnsets).
 */
export function ChordAlong() {
  // a finished run's result, once (not per note): it takes the head row's place (P3-T16)
  const result = useCompRunStore((s) => (s.running ? null : s.result))
  const step = useGrooveStore((s) => s.step)
  const inBlock = useInBlock()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const nowRef = useRef<HTMLSpanElement>(null)
  const rnRef = useRef<HTMLSpanElement>(null)
  const nextRef = useRef<HTMLSpanElement>(null)
  const nextRnRef = useRef<HTMLSpanElement>(null)
  const beatsRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const style = getComputedStyle(canvas)
    const token = (name: string) => style.getPropertyValue(`--${name}`).trim()
    const [card, raised, line, bone, muted, well] = [
      'card',
      'card-raised',
      'line',
      'bone',
      'bone-muted',
      'well',
    ].map(token)
    const font = (size: number, weight = 700) => `${weight} ${size}px ${token('text')}`
    let size = { width: 0, height: 0 }
    let frame = 0
    let run = loopOf()
    let text = ''
    const write = (el: HTMLElement | null, value: string) => {
      if (el && el.textContent !== value) el.textContent = value
    }

    const draw = () => {
      frame = 0
      const s = useGrooveStore.getState()
      if (run.at !== loopKey()) run = loopOf()
      const tick = playTick() ?? 0
      const lane = laneAt(run.spans, tick, looping())
      const { marks, waiting } = useCompRunStore.getState()
      // a finished run, stopped: the whole run in view, marked
      const whole = !s.playing && marks.length === run.spans.length

      const now = lane.now === null ? '' : run.symbols[lane.now]!
      const next = lane.next === null ? '' : run.symbols[lane.next]!
      const changed = `${now} ${next} ${lane.beats} ${waiting}`
      if (changed !== text) {
        text = changed
        write(nowRef.current, lane.now === null ? 'Count-in' : now)
        nowRef.current!.toggleAttribute('data-quiet', lane.now === null)
        write(rnRef.current, lane.now === null ? '' : run.numerals[lane.now]!)
        write(nextRef.current, next)
        write(nextRnRef.current, lane.next === null ? '' : run.numerals[lane.next]!)
        write(
          beatsRef.current,
          waiting // a waiting step's backing holds on the chord now (P11-T3), the last one too
            ? `once you play ${now}${s.step === 'roots' ? '’s root' : s.step === 'shells' ? '’s shell' : ''}`
            : lane.next === null
              ? ''
              : `in ${lane.beats} ${lane.beats === 1 ? 'beat' : 'beats'}`,
        )
      }

      // The lane: a beat is width / WIDTH px; the playhead stands BEHIND beats in.
      const { width, height } = size
      const [shown, behind] = whole ? [run.spans.at(-1)!.end / PPQ, 0] : [WIDTH, BEHIND]
      const beat = width / shown
      const x = (t: number) => ((t - tick) / PPQ + behind) * beat
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = well
      ctx.fillRect(0, 0, width, height)
      ctx.textBaseline = 'middle'
      const from = tick - behind * PPQ
      const to = from + shown * PPQ
      // With a rhythm, its own strip under the blocks (P3-T10): the chords say what, the strip when.
      const foot = run.rhythm ? FOOT : 0
      const top = height - foot
      if (tick < 0) {
        ctx.font = font(16, 600)
        ctx.fillStyle = muted
        ctx.fillText('Count-in', Math.max(x(from), 0) + 12, height / 2)
      }
      for (const b of laneBlocks(
        run.spans,
        from,
        Math.min(to, laneEnd(run.spans, tick, looping())),
      )) {
        const current = !whole && lane.now === b.index && b.start <= tick && tick < b.end
        const [left, right] = [x(b.start), x(b.end)]
        ctx.fillStyle = current ? raised : card
        ctx.fillRect(left + 1, 0, right - left - 2, top)
        // Beat marks along the blocks' foot, a longer one on each bar; with a rhythm they hang
        // from the strip's top, and a change's edge runs down through it.
        ctx.fillStyle = line
        for (let t = b.start + PPQ; t < b.end; t += PPQ) {
          const bar = (t - b.start) % (4 * PPQ) === 0
          const long = bar ? 20 : 10
          ctx.fillRect(x(t) - 0.5, foot ? top : top - long, 1, foot ? long - 4 : long)
        }
        if (foot) ctx.fillRect(left - 0.5, top, 1, foot)
        // The chord sounding is named just past the playhead, in bone, so it never sits in the dimmed
        // past; one already played keeps its name in view as it slides out to the left.
        const label = (current ? x(tick) : Math.max(left, 0)) + 16
        const mark = marks[b.index]
        ctx.font = font(28)
        // a block marked wrong keeps its symbol in bone, so the chord to check reads first (P3-T16)
        ctx.fillStyle = current || mark === 'wrong' ? bone : muted
        // squeezed to its block, and left out where it would be a sliver
        if (right - label > 48) {
          const symbol = run.symbols[b.index]!
          ctx.fillText(symbol, label, top / 2 - 4, right - label - 8)
          // its numeral after it, 18px muted as the head row's, only where it fits whole (P8-T5)
          const after = label + ctx.measureText(symbol).width + 10
          ctx.font = font(18, 600)
          const rn = run.numerals[b.index]!
          if (after + ctx.measureText(rn).width <= right - 8) {
            ctx.fillStyle = muted
            ctx.fillText(rn, after, top / 2 - 4)
          }
        }
        // The run's mark (P3-T16), a 24px sticker under the symbol in the house's bone, by shape
        // as well as tone (never red): right on the change a filled disc with the Right check cut
        // out of it, right but early, late or off the rhythm a hollow ring, not the chord a
        // dashed `line` ring.
        // shortcut: under the lane's 92px it overlaps the symbol; move it beside it if that shows.
        if (mark && right - label > 36) {
          const [cx, cy] = [label + 12, Math.min(top / 2 + 30, top - 16)]
          ctx.beginPath()
          ctx.arc(cx, cy, mark === 'good' ? 12 : 11, 0, 2 * Math.PI)
          if (mark === 'good') {
            ctx.fillStyle = bone
            ctx.fill()
            // the Right sticker's check (DrillPanel), on its 16-unit box scaled to 18px
            ctx.beginPath()
            ctx.moveTo(cx - 6.75, cy + 0.75)
            ctx.lineTo(cx - 2.25, cy + 5.25)
            ctx.lineTo(cx + 7.5, cy - 5.25)
            ctx.strokeStyle = current ? raised : card
            ctx.lineWidth = 3
            ctx.stroke()
          } else {
            ctx.strokeStyle = mark === 'wrong' ? line : bone
            ctx.lineWidth = 2
            ctx.setLineDash(mark === 'wrong' ? [4, 4] : [])
            ctx.stroke()
            ctx.setLineDash([])
          }
        }
      }
      // The rhythm pattern in its strip: a pill per hit, as long as it's held, standing on the
      // strip's floor; an accent taller and in bone (shape and tone), the rest in bone-muted.
      if (run.rhythm) {
        const end = laneEnd(run.spans, tick, looping())
        const countIn = s.countIn || s.prog !== null
        const onsets = laneOnsets(run.rhythm, from, to, end, countIn)
        for (const o of onsets) {
          const length =
            run.lengths.get((o.tick + run.rhythm.length) % run.rhythm.length) ??
            PPQ / STEPS_PER_BEAT
          const [left, right] = [x(o.tick), Math.min(x(o.tick + length), x(end))]
          const tall = o.accent ? 18 : 10
          ctx.fillStyle = o.accent ? bone : muted
          ctx.beginPath()
          ctx.roundRect(left + 1, height - 6 - tall, Math.max(right - left - 3, 4), tall, 3)
          ctx.fill()
          // Each strike's start in bone, so held hits in a row don't run into one bar.
          ctx.fillStyle = bone
          ctx.fillRect(left + 1, height - 6 - tall, 3, tall)
        }
        // for e2e, stopped: the onsets in view
        if (!s.playing) canvas.dataset.onsets = onsets.map((o) => o.tick).join(' ')
      } else delete canvas.dataset.onsets
      if (whole) return
      // Behind the playhead is played: dimmed toward the well.
      ctx.globalAlpha = 0.55
      ctx.fillStyle = well
      ctx.fillRect(0, 0, x(tick), height)
      ctx.globalAlpha = 1
      ctx.fillStyle = bone
      ctx.fillRect(x(tick) - 1, 0, 2, height)

      if (s.playing) frame = requestAnimationFrame(draw)
    }
    const redraw = () => {
      if (frame === 0) frame = requestAnimationFrame(draw)
    }

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      size = { width, height }
      redraw()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    const unsubscribe = useGrooveStore.subscribe(redraw)
    const unsubscribeRun = useCompRunStore.subscribe(({ marks }) => {
      canvas.dataset.marks = marks.map((m) => m ?? '-').join(' ') // for e2e
      redraw()
    })
    void document.fonts.ready.then(redraw) // the symbols in the bundled face, not a fallback
    return () => {
      unsubscribe()
      unsubscribeRun()
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <section className="chord-along" aria-label="Chord along" data-testid="chord-along">
      <RunRow />
      <StepRow />
      <div className="along-head" data-block={inBlock || undefined}>
        {/* hidden, not unmounted: the lane's frames write to them */}
        <p className="along-now" aria-live="polite" aria-atomic="true" hidden={!!result}>
          <span ref={nowRef} className="along-chord" data-testid="along-now" />
          <span ref={rnRef} className="along-rn" data-testid="along-rn" />
        </p>
        <p className="along-next" hidden={!!result}>
          <span className="along-label">Next</span>
          <span ref={nextRef} className="along-next-chord" data-testid="along-next" />
          <span ref={nextRnRef} className="along-rn" data-testid="along-next-rn" />
          <span ref={beatsRef} className="along-beats" data-testid="along-beats" />
        </p>
        <RunResult result={result} />
        <BlockStep
          route="comp"
          // a clean pass moved the ladder on, or a step was picked: say which one plays
          again={result && !result.next ? 'Again' : `Play ${STEP_NAMES[step]}`}
        />
      </div>
      <div className="along-lane">
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>
      <LaneKey />
    </section>
  )
}

/** One mark of the lane, drawn as the canvas draws it (16px here, 24 there). */
function LaneMark({ kind }: { kind: 'good' | 'near' | 'wrong' }) {
  return (
    <svg className="lane-key-mark" viewBox="0 0 16 16" aria-hidden="true">
      {kind === 'good' ? (
        <>
          <circle cx="8" cy="8" r="8" fill="var(--bone)" />
          <path d="M3.5 8.5l3 3 6.5-7" fill="none" stroke="var(--bin)" strokeWidth="2" />
        </>
      ) : (
        <circle
          cx="8"
          cy="8"
          r="7"
          fill="none"
          stroke={kind === 'wrong' ? 'var(--line)' : 'var(--bone)'}
          strokeWidth="2"
          strokeDasharray={kind === 'wrong' ? '3 3' : undefined}
        />
      )}
    </svg>
  )
}

/** A rhythm hit as the strip draws it: a pill with a bone cap, an accent taller and in bone. */
function LaneHit({ accent }: { accent: boolean }) {
  const tall = accent ? 14 : 8
  return (
    <svg className="lane-key-mark" viewBox="0 0 20 16" aria-hidden="true">
      <rect
        x="0"
        y={16 - tall}
        width="20"
        height={tall}
        rx="3"
        fill={accent ? 'var(--bone)' : 'var(--bone-muted)'}
      />
      <rect x="0" y={16 - tall} width="3" height={tall} fill="var(--bone)" />
    </svg>
  )
}

/**
 * What the lane's marks and the rhythm strip's pills mean (the P3-T10 audit: a first-timer had to
 * guess), one line under the lane while either can show: a scored run's marks, a pattern's hits.
 */
function LaneKey() {
  // a waiting step of the ladder has no marks (P11-T3)
  const prog = useGrooveStore((s) => (s.step === 'time' ? s.prog : null))
  const rhythm = useGrooveStore((s) => s.rhythm)
  if (prog === null && rhythm === null) return null
  return (
    <p className="lane-key" data-testid="lane-key">
      {prog !== null && (
        <>
          <span>
            <LaneMark kind="good" /> Right on the change
          </span>
          <span>
            <LaneMark kind="near" /> Right, but early, late or off the rhythm
          </span>
          <span>
            <LaneMark kind="wrong" /> Not the chord, or missed
          </span>
        </>
      )}
      {rhythm !== null && (
        <>
          <span>
            <LaneHit accent /> Accent
          </span>
          <span>
            <LaneHit accent={false} /> Hit, as long as it’s held
          </span>
        </>
      )}
    </p>
  )
}

/**
 * The finished run (P3-T16), at reading size in the head row: the lane's checks counted, then the
 * one suggestion and the ramp's line. No rating word: the count and the suggestion say how it
 * went, and help's cap is said as what it does. The misses are listed for a screen reader, since
 * the lane is a canvas; outside the live region, so the end announces only the line.
 */
function RunResult({ result }: { result: CompRunState['result'] }) {
  return (
    // never hidden: a live region shown in the same update as its text may go unannounced; empty,
    // it takes no room
    <div className="along-result">
      <p aria-live="polite" data-testid="along-result" data-rating={result?.rating}>
        {result && (
          <>
            <strong>{result.count}</strong> {result.text}
          </>
        )}
      </p>
      {!!result?.misses.length && (
        <ul className="visually-hidden" aria-label="Changes not clean">
          {result.misses.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

const percent = (share: number) => `${Math.round(share * 100)}%`

/** The "?" sentences (P3-T13), in the learner's words rather than the app's. */
const ABOUT = {
  comp: 'Comping is playing the chords behind a groove: pick a progression in Chords, press Play, and each chord gets a mark as you play it.',
  chords:
    'The groove’s own chords, to play along with freely, or a progression to play as a scored run in the key you picked.',
  changes:
    'When to strike each chord: once on its change, or pick a soul or funk pattern, drawn under the lane.',
  twoHands:
    'Your left hand plays each chord’s root on the change, below the split; your right hand plays the chord.',
  ramp: `Starts a progression at ${percent(RUN.ramp.start)} of the groove’s tempo and goes ${percent(RUN.ramp.step)} faster after each run that passes. A Today block opens where your last passing run left it.`,
  steps:
    'Learn a progression in steps: each chord’s root, then its shell (root, 3rd and 7th), then its full voicing, with the backing waiting on each chord until you play it. In time is the scored run.',
  hear: 'Plays this step for you once over the groove, as your run will ask for it; then your run starts.',
  locked: 'Stop the run to change this.',
  noProg: 'Choose a progression in Chords to use this.',
}

/** A disabled control's reason first, then what it does. */
const why = (reason: string | false, text: string) => (reason ? `${reason} ${text}` : text)

/** A scored Today block is open here (P13-T6): its result shows larger, with Again and Next. */
const useInBlock = () => {
  const open = useTodayStore((s) => s.open === 'comp')
  return useGrooveStore((s) => s.prog !== null) && open
}

/**
 * The run's row: which chords to comp (the groove's own, or a progression from the library as a
 * scored run in the transport's key, a due one marked and opened in its due key). A finished run's
 * result is in the head row (RunResult), so the row never reflows. The Rhythm picker (P3-T5) sets the pattern to comp to;
 * Two hands (P3-T7) makes the left zone the bass; Ramp tempo (P3-T6) starts a progression's runs
 * slow and speeds up each passing one.
 */
function RunRow() {
  const g = useGrooveStore((s) => grooveOf(s.grooveId)) // its own chords, not a run's
  const prog = useGrooveStore((s) => s.prog)
  const rhythm = useGrooveStore((s) => s.rhythm)
  const ramp = useGrooveStore((s) => s.ramp)
  const twoHand = useGrooveStore((s) => s.twoHand)
  const split = useAudioStore((s) => s.layout.split)
  const locked = useGrooveStore((s) => s.playing && s.prog !== null)
  const saved = useCompRunStore((s) => s.saved)
  // a scored run's: a waiting step's pass offers the next step instead (P11-T3)
  const done = useCompRunStore((s) => !s.running && s.result?.rating != null)
  const tonic = useGrooveStore((s) => s.tonic)
  const stop = locked && ABOUT.locked
  const inBlock = useInBlock()
  // after a run, the same progression in the next key (the backlog's power user): one press, no menus
  const mode = PROGRESSIONS.find((p) => p.id === prog)?.mode
  const next = nextProgKey(tonic)
  const pattern = rhythmOf(rhythm)
  // the most overdue key of each progression with one due, as a tonic
  const [due, setDue] = useState(new Map<string, number>())
  useEffect(() => {
    let live = true
    const now = new Date()
    loadItems()
      .then((items) => {
        const map = new Map<string, number>()
        for (const i of items
          .filter((i) => i.id.startsWith('prog:') && i.unlocked && i.card.dueAt <= now)
          .sort((a, b) => b.card.dueAt.getTime() - a.card.dueAt.getTime())) {
          const p = progOf(i.id)
          map.set(p.progression.id, p.tonic) // the most overdue is set last
        }
        if (live) setDue(map)
      })
      .catch(() => {}) // storage unavailable: nothing is marked due
    return () => {
      live = false
    }
  }, [saved])

  return (
    <div className="along-run">
      <HelpTip about="Comp" text={ABOUT.comp} />
      <span className="tipped">
        <label className="field">
          Chords
          <select
            value={prog ?? ''}
            disabled={locked}
            onChange={(e) => {
              const id = e.target.value || null
              // a run starts from Play; first, as a replay's end gives Jam its groove and key back
              if (useGrooveStore.getState().playing) groove.stop()
              const { grooveId, tonic: now } = useGrooveStore.getState()
              // a shaped run opens over a jazz groove (P10-T7 audit), in the transport's key
              const shaped = PROGRESSIONS.find((p) => p.id === id)
              if (shaped?.voicing) {
                const g = grooveFor(shaped, grooveId === CHART_ID ? undefined : grooveOf(grooveId))
                if (g.id !== grooveId) groove.setGroove(g.id)
              }
              groove.setProg(id, id === null ? undefined : (due.get(id) ?? now))
              e.currentTarget.blur() // a focused menu takes the computer keys
            }}
          >
            <option value="">The groove’s own</option>
            <GroupedOptions
              choices={progressionsFor(g)}
              option={(p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                  {due.has(p.id)
                    ? ` (due in ${keyName({ tonic: due.get(p.id)!, mode: p.mode })})`
                    : ''}
                </option>
              )}
            />
          </select>
        </label>
        <HelpTip about="Chords" text={why(stop, ABOUT.chords)} />
      </span>
      <span className="tipped">
        <label className="field">
          Rhythm
          <select
            value={rhythm ?? ''}
            disabled={locked}
            onChange={(e) => {
              groove.setRhythm(e.target.value || null)
              e.currentTarget.blur()
            }}
          >
            <option value="">On the changes</option>
            <GroupedOptions
              choices={rhythmsFor(g)}
              option={(r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              )}
            />
          </select>
        </label>
        {/* a native option can't carry a tip, so this one says the rhythm chosen */}
        <HelpTip
          about="Rhythm"
          text={why(stop, pattern ? `${pattern.name}: ${pattern.about}` : ABOUT.changes)}
        />
      </span>
      <span className="tipped">
        <label className="check">
          <input
            type="checkbox"
            checked={twoHand && split}
            disabled={locked}
            onChange={(e) => groove.setTwoHand(e.target.checked)}
          />
          Two hands
        </label>
        <HelpTip about="Two hands" text={why(stop, ABOUT.twoHands)} />
      </span>
      <span className="tipped">
        <label className="check">
          <input
            type="checkbox"
            checked={ramp}
            disabled={prog === null || locked} // the ramp climbs a progression's runs
            onChange={(e) => groove.setRamp(e.target.checked)}
          />
          Ramp tempo
        </label>
        <HelpTip
          about="Ramp tempo"
          text={why(stop || (prog === null && ABOUT.noProg), ABOUT.ramp)}
        />
      </span>
      <DayPlace route="comp" />
      {done && mode && !inBlock && (
        // outlined, not yellow: Play (the same key again) stays the one next step
        <button
          type="button"
          className="along-again"
          onClick={(e) => {
            groove.setTonic(next)
            groove.play() // with sound off it only changes the key, and Play starts it
            e.currentTarget.blur() // Enter keeps Play's job, the computer keys theirs
          }}
        >
          Again in {keyName({ tonic: next, mode })} {mode}
        </button>
      )}
    </div>
  )
}

/**
 * Comp's ladder (P11-T3): a progression's steps as chips, like the lick panel's, on a row of their
 * own under the run row (which has no room left at 1280), shown with a progression chosen. A clean
 * pass of a waiting step moves the chip on; any step can be chosen while no run plays.
 */
function StepRow() {
  const prog = useGrooveStore((s) => s.prog)
  const step = useGrooveStore((s) => s.step)
  const locked = useGrooveStore((s) => s.playing && s.prog !== null)
  const running = useAudioStore((s) => s.status === 'running')
  // offered before the rung's first run (P12-T4), on request after
  const first = useCompRunStore((s) => !s.tried.has(`${prog} ${step}`))
  if (prog === null) return null
  return (
    <div className="along-steps">
      <span className="chips-label" id="comp-steps">
        Steps
      </span>
      <div className="chips" role="radiogroup" aria-labelledby="comp-steps">
        {stepsFor(PROGRESSIONS.find((p) => p.id === prog)?.voicing).map((s) => (
          <label key={s} className="chip">
            <input
              type="radio"
              name="comp-step"
              checked={step === s}
              disabled={locked}
              onChange={() => compRun.choose(s)}
            />
            {STEP_NAMES[s]}
          </label>
        ))}
      </div>
      <HelpTip about="Steps" text={why(locked && ABOUT.locked, ABOUT.steps)} />
      {/* Hear it (P12-T4): outlined, never yellow, so Play stays the one next step */}
      <span className="tipped along-hear">
        <button
          type="button"
          disabled={locked || !running}
          onClick={(e) => {
            groove.hear()
            e.currentTarget.blur() // Enter keeps Play's job (Stop), the computer keys theirs
          }}
        >
          {first ? 'Hear it first' : 'Hear it'}
        </button>
        <HelpTip about="Hear it" text={ABOUT.hear} />
      </span>
    </div>
  )
}

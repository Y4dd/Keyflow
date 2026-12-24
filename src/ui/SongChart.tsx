import { useEffect, useRef, useState } from 'react'
import { barsOf, chartOf, pentatonicOf } from '../grooves/chart.ts'
import {
  barHear,
  barText,
  fillBars,
  similarBars,
  symbolOf,
  writeBar,
  writtenBars,
  type Segment,
} from '../grooves/chartEdit.ts'
import { BEATS_PER_BAR, harmonyAt, nextChangeAt, PPQ } from '../grooves/groove.ts'
import { chordOf, type Key } from '../music/harmony.ts'
import { chordSymbol, noteNames, numeralText } from '../music/spelling.ts'
import { VOICING } from '../music/voicing.ts'
import { library, useLibraryStore } from '../state/library.ts'
import { song, useSongStore } from '../state/song.ts'
import { chartLens, chartTick, songChart, useSongChartStore } from '../state/songChart.ts'
import { chordSuggestions, useSongChordsStore } from '../state/songChords.ts'
import { songChordModel, useSongChordModelStore } from '../state/songChordModel.ts'
import { useSongKeyStore } from '../state/songKey.ts'
import { useSongTempoStore } from '../state/songTempo.ts'
import { useTakesStore } from '../state/takes.ts'
import { HelpOnKeys } from './GroovePanel.tsx'
import { HelpTip } from './HelpTip.tsx'

// The Song view's chord chart (P5-T5): the chords typed bar by bar, a | between bars, from the
// grid's first downbeat, in a panel the Chords pill in the controls row opens over the key and
// tempo lines (the view has no row to spare at 1280×720), so the waveform stays free to seek.
// One line says what's wrong or how the chart sits on the song; the bar and chord at the playhead
// show in the head row, written by an animation frame, never by React.
//
// P9-T2 writes the chart on the waveform: a strip of bar cells under it, each the chord written
// there or, dashed and unfilled, the suggester's guess (P9-T1) with its confidence as a bar along its foot (P9-T8), and the
// waveform marking the strip's bars. A click or Enter writes a guess, the two next-likeliest are a
// press away, a typed chord replaces it, a bar splits at a beat, and a confirmed bar offers its
// repeats. The cells write the same text the field holds, so the two stay in step.

const ABOUT =
  'Type the chords bar by bar with a | between bars: | Fm7 | Bb7 | Ebmaj7 |. Up to four chords share a bar, % or an empty bar holds the last chord (before the first one the keys show the key’s own scale, so you can write only the bars you loop), and Roman numerals like ii7 V7 count from the confirmed key (a minor key writes ♭III, ♭VI, ♭VII). A slash puts a note in the bass: C/E, or I/3 with the bass as a number counted from the key. Bar 1 is the grid’s first bar line, and a chart shorter than the song plays again from its top. The cells under the waveform write it for you: a dashed cell is a guess at the chord heard there, the line along its foot as long as the guess is sure; Enter or a click writes it, and the bar’s field takes a typed one.'

/** "Bar 5 · Fm7 iv7 → B♭7 ♭VII7" at the playhead, each numeral small and muted after its chord
 *  (P8-T5), or nothing before the first bar or without a chart; "Bar 2 → Fm7 iv7" over opening bars
 *  left empty (P14-T8). */
export function SongChartNow() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let shown = ''
    let frame = requestAnimationFrame(function tick() {
      frame = requestAnimationFrame(tick)
      const { grid } = useSongTempoStore.getState()
      const { chart } = songChart.read()
      const t = grid && chart ? chartTick(grid, song.time()) : -1
      // the bar, the chord now and the next chord, each a chord's text then its numeral; the spaces
      // stay in the text, so it reads "Bar 2 · F IV → Dm7 ii7" to a screen reader
      let parts: string[] = []
      if (chart && t >= 0) {
        const names = noteNames(chart.key, chart.soloScale)
        const now = harmonyAt(chart, t)
        // steps don't join across the repeat, so "C | F | G | C" would end on C → C: look one on
        let at = nextChangeAt(chart, t)
        if (harmonyAt(chart, at).rn === now.rn) at = nextChangeAt(chart, at)
        const next = harmonyAt(chart, at)
        const bar = Math.floor(t / (BEATS_PER_BAR * PPQ)) + 1
        parts = now.rn
          ? [`Bar ${bar} · `, `${chordSymbol(now, names)} `, numeralText(now.rn)]
          : [`Bar ${bar}`, '', '']
        if (next.rn && next.rn !== now.rn)
          parts = [...parts, ` → ${chordSymbol(next, names)} `, numeralText(next.rn)]
      }
      const text = parts.join('|')
      if (text === shown) return
      shown = text
      const rn = (s: string | undefined) =>
        s
          ? [
              Object.assign(document.createElement('span'), {
                className: 'chart-rn',
                textContent: s,
              }),
            ]
          : []
      const [bar, chord, next] = ref.current!.children
      bar!.textContent = parts[0] ?? ''
      // no empty text node, so :empty keeps the row's height with no chart
      chord!.replaceChildren(...parts.slice(1, 2).filter(Boolean), ...rn(parts[2]))
      next!.replaceChildren(...parts.slice(3, 4), ...rn(parts[4]))
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  // three fixed spans: the chord now sits at the waveform's centre whatever the others hold (P5-T12)
  return (
    <span className="song-chart-now" ref={ref} data-testid="song-chart-now">
      <span className="chart-bar" />
      <span className="chart-chord" />
      <span className="chart-next" />
    </span>
  )
}

/** The bars the strip shows at once. */
const STRIP = 8

/** A key's note names for the guesses' roots; flats with no key. */
const namesOf = (key: Key | null) =>
  noteNames(key ?? { tonic: 5, mode: 'major' }, pentatonicOf(key?.mode ?? 'major'))

/** "Bb7" as the screen writes it: "B♭7", "♭VII", "I/♭7", "Cm7♭5". */
const pretty = (chord: string) =>
  chord
    .replace(/(^|\/)([A-G]?)b/g, '$1$2♭')
    .replace(/#/g, '♯')
    .replace(/b5$/, '♭5')

/** The bars Apply to similar writes, named, so one off the strip isn't a surprise: "5", "5 and 9",
 *  "5, 9 and 3 more". shortcut: the rest are counted, not named, to keep the edits' row one line
 *  with two long runners-up beside it; name them all if the row gets room. */
const barList = (bars: number[]) => {
  const n = bars.map((b) => b + 1)
  if (n.length > 2) return `${n.slice(0, 2).join(', ')} and ${n.length - 2} more`
  return n.join(' and ')
}

/** A numeral can't be heard before the key is confirmed; a symbol reads the same in any key. */
const NUMERAL = /^[b#]*[IViv]/

/** The bar cells and the selected bar's edits (P9-T2), over the waveform while the panel is open. */
/** What Use all wrote (P14-T9), and whether from the chord model's guesses. */
type Used = { before: string; after: string; sharp: boolean } | null

function ChartCells({
  open,
  used,
  setUsed,
}: {
  open: boolean
  used: Used
  setUsed: (u: Used) => void
}) {
  const text = useSongChartStore((s) => s.text)
  const key = useSongKeyStore((s) => s.confirmed)
  const grid = useSongTempoStore((s) => s.grid)
  const duration = useSongStore((s) => s.duration)
  const status = useSongChordsStore((s) => s.status)
  useSongChordsStore((s) => s.frames) // suggestions read again when the song's are in
  const model = useSongChordModelStore((s) => s.status) // and when the chord model's are (P9-T4)
  const recording = useTakesStore((s) => s.recording)
  const hearing = useLibraryStore((s) => s.hearing)
  const [selected, select] = useState(0)
  const [typed, setTyped] = useState('')
  /** The bar just confirmed and its unwritten repeats, offered while the text is as it left it. */
  const [offer, setOffer] = useState<{
    bar: number
    to: number[]
    text: string
    after: string
  } | null>(null)
  const sharp = model === 'done'
  // one press takes it back while the text is as it left it; sharper guesses that come after it
  // are used in place of the ones it wrote
  const last = used?.after === text ? used : null
  const base = last?.before ?? text
  const input = useRef<HTMLInputElement>(null)

  const suggestions = chordSuggestions()
  const written = writtenBars(text)
  const songBars = grid ? Math.ceil(((duration - grid.offset) * grid.bpm) / 60 / BEATS_PER_BAR) : 0
  const count = Math.max(songBars, written.length)
  const bar = Math.min(selected, Math.max(0, count - 1))
  const first = Math.floor(bar / STRIP) * STRIP
  const barS = grid ? (60 / grid.bpm) * BEATS_PER_BAR : 0
  const at = (b: number) => (grid ? grid.offset + b * barS : 0)

  // the waveform marks the strip and the selected bar while the panel is open
  useEffect(() => {
    chartLens.current =
      open && grid && count
        ? {
            strip: { start: at(first), end: Math.min(at(first + STRIP), duration) },
            bar: { start: at(bar), end: Math.min(at(bar + 1), duration) },
          }
        : null
    return () => {
      chartLens.current = null
    }
  })

  const names = namesOf(key)
  const guess = (b: number) => {
    const g = suggestions?.[b]
    if (!g) return null
    const segments = (k: number): Segment[] =>
      g.segments.map((s) => ({
        beat: s.beat,
        chord: symbolOf(s.chords[k]!.root, s.chords[k]!.quality, names),
      }))
    const confidence = Math.max(...g.segments.map((s) => s.chords[0]!.confidence))
    // the guess and its two runners-up, each a bar of text, the runners-up when they differ
    const texts = [0, 1, 2].map((k) => barText(segments(k)))
    return {
      segments: segments(0),
      confidence,
      alternates: [...new Set(texts.slice(1))].filter((t) => t !== texts[0]),
    }
  }
  const shown = (b: number) => written[b] ?? guess(b)?.segments ?? null
  /** "Bar 5: Fm7, a guess": a cell's name, and the bar's field's description. */
  const named = (b: number) => {
    const segs = shown(b)
    return `Bar ${b + 1}: ${segs ? segs.map((s) => pretty(s.chord)).join(' then ') : 'no chord yet'}${!written[b] && segs ? ', a guess' : ''}`
  }

  const write = (b: number, bar: string) => {
    const next = writeBar(useSongChartStore.getState().text, b, bar)
    songChart.set(next)
    setTyped('')
    const to = suggestions
      ? similarBars(
          suggestions.map((s) => s.repeatOf),
          writtenBars(next),
          b,
        )
      : []
    setOffer(to.length ? { bar: b, to, text: bar, after: next } : null)
  }
  const all = Array.from({ length: count }, (_, b) => {
    const g = guess(b)
    return g && barText(g.segments)
  })
  const filled = fillBars(base, all)
  // sharper guesses that are all the same leave nothing to replace, only to take back
  const undo = last !== null && (last.sharp === sharp || filled === text)
  const fillOrUndo = () => {
    const after = undo ? base : filled
    setUsed(undo ? null : { before: base, after, sharp })
    songChart.set(after)
    setTyped('')
  }
  const go = (b: number) => {
    select(Math.min(Math.max(b, 0), Math.max(0, count - 1)))
    setTyped('')
  }
  /** Enter: the typed chords, or the guess; then the next bar. */
  const confirm = () => {
    // a | would add bars and move the rest of the chart along
    const t = typed.replaceAll('|', ' ').trim().replace(/\s+/g, ' ')
    const g = guess(bar)
    if (t) write(bar, t)
    else if (!written[bar] && g) write(bar, barText(g.segments))
    go(bar + 1)
  }

  // Hear's notes would land in a take: Record stops it
  useEffect(() => {
    if (recording) library.stop()
  }, [recording])

  if (!grid) return null
  const segments = shown(bar)
  const g = guess(bar)
  // a split's second chord: its own as it moves, the guess's there, or the runner-up; with none
  // differing, that beat isn't offered
  const secondAt = (beat: number) =>
    [
      segments?.[1]?.chord,
      g?.segments.findLast((s) => s.beat <= beat)?.chord,
      g?.alternates[0]?.split(' ')[0],
    ].find((c) => c && c !== segments?.[0]?.chord)
  // a bar splits once, on a whole beat; one with more chords is retyped
  const split =
    segments && segments.length <= 2 && segments.every((s) => Number.isInteger(s.beat))
      ? (segments[1]?.beat ?? 0)
      : null
  const heard =
    segments !== null &&
    !recording &&
    (key !== null || segments.every((s) => !NUMERAL.test(s.chord)))
  const hear = () => {
    const k = key ?? { tonic: 0, mode: 'major' as const }
    const rns = segments!.map((s) => chartOf([s.chord], k).chart?.progression[0]?.rn)
    if (rns.some((rn) => rn === undefined)) return
    library.hear(
      barHear(
        rns.map((rn) => chordOf(rn!, k.tonic)),
        segments!.map((s) => s.beat),
        60000 / grid.bpm,
        VOICING.low,
      ),
    )
  }

  return (
    <>
      <div className="chart-cells" data-testid="chart-cells" data-status={status}>
        {/* in the order to take them (P14-T9): the chord model (P9-T4), asked for with its size, never
            loaded unasked; Use all; then bar by bar. Once the model has answered, its slot says
            whose the guesses are, so the cells keep their width */}
        {suggestions && model !== 'done' ? (
          <button
            type="button"
            className="chart-model"
            disabled={model === 'loading'}
            aria-busy={model === 'loading'}
            title={
              model === 'error'
                ? 'The chord model couldn’t run, so these guesses stay. Press to try again.'
                : 'Listens to the whole song with a chord model: an 18 MB download the first time, then about 10 seconds a song. Its guesses replace these.'
            }
            onClick={songChordModel.request}
          >
            {model === 'loading'
              ? 'Listening…'
              : model === 'error'
                ? 'Sharper guesses again'
                : 'Sharper guesses (18 MB)'}
          </button>
        ) : (
          model === 'done' && <span className="chart-model muted">The model’s guesses</span>
        )}
        {suggestions && (
          <button
            type="button"
            className="chart-all"
            disabled={!undo && filled === text}
            title={
              undo
                ? 'Takes back every guess Use all wrote.'
                : 'Writes every guess into the chart. The bars you wrote stay.'
            }
            onClick={fillOrUndo}
          >
            {undo ? 'Undo' : 'Use all'}
          </button>
        )}
        <button
          type="button"
          className="chart-page"
          aria-label="Earlier bars"
          disabled={first === 0}
          onClick={() => go(first - STRIP)}
        >
          ‹
        </button>
        {Array.from({ length: Math.min(STRIP, count - first) }, (_, i) => {
          const b = first + i
          const segs = shown(b)
          const guessed = !written[b]
          const conf = guessed ? (guess(b)?.confidence ?? 0) : 1
          return (
            <button
              key={b}
              type="button"
              tabIndex={-1}
              className="chart-cell"
              data-bar={b + 1}
              data-written={!guessed}
              aria-current={b === bar || undefined}
              aria-label={named(b)}
              style={guessed ? { ['--conf' as string]: conf.toFixed(2) } : undefined}
              onClick={() => {
                const g = guessed && guess(b)
                if (g) write(b, barText(g.segments))
                go(b)
                input.current?.focus()
              }}
            >
              <span className="chart-cell-bar">{b + 1}</span>
              {segs?.map((s, j) => (
                <span
                  key={j}
                  className="chart-cell-chord"
                  style={{
                    gridColumn: `${Math.round(s.beat) + 2} / ${Math.round(segs[j + 1]?.beat ?? BEATS_PER_BAR) + 2}`,
                  }}
                >
                  {pretty(s.chord)}
                </span>
              )) ?? (
                <span className="chart-cell-chord muted">{status === 'working' ? '…' : ''}</span>
              )}
            </button>
          )
        })}
        <button
          type="button"
          className="chart-page"
          aria-label="Later bars"
          disabled={first + STRIP >= count}
          onClick={() => go(first + STRIP)}
        >
          ›
        </button>
      </div>
      <div className="chart-edit">
        <label htmlFor="chart-bar-input">Bar {bar + 1}</label>
        {/* the cells are mouse targets, so the field says the bar's chord as it moves (← →) or
            changes, and on focus */}
        <span id="chart-bar-now" className="visually-hidden" aria-live="polite">
          {named(bar)}
        </span>
        <input
          ref={input}
          id="chart-bar-input"
          aria-describedby="chart-bar-now"
          type="text"
          spellCheck={false}
          autoComplete="off"
          value={typed}
          placeholder={
            written[bar] ? barsOf(text)[bar]!.trim() : segments ? barText(segments) : 'Fm7'
          }
          title="Enter writes the chord shown, or the one typed, and moves on; ← and → move between bars."
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              confirm()
            } else if (typed === '' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
              e.preventDefault()
              go(bar + (e.key === 'ArrowLeft' ? -1 : 1))
            }
          }}
        />
        {g?.alternates.length ? <span className="muted">or</span> : null}
        {g?.alternates.map((t) => (
          <button key={t} type="button" className="chart-alt" onClick={() => write(bar, t)}>
            {pretty(t)}
          </button>
        ))}
        <label className="field">
          Change on
          <select
            value={split ?? ''}
            disabled={split === null}
            onChange={(e) => {
              const beat = Number(e.target.value)
              const one = segments![0]!.chord
              const second = secondAt(beat) ?? one
              write(
                bar,
                barText(
                  beat
                    ? [
                        { beat: 0, chord: one },
                        { beat, chord: second },
                      ]
                    : [{ beat: 0, chord: one }],
                ),
              )
            }}
          >
            {split === null && <option value="">several beats</option>}
            <option value="0">no change</option>
            {[1, 2, 3].map((b) => (
              <option key={b} value={b} disabled={!secondAt(b)}>
                beat {b + 1}
              </option>
            ))}
          </select>
        </label>
        <button type="button" disabled={!heard} onClick={hearing ? library.stop : hear}>
          {hearing ? 'Stop' : 'Hear it'}
        </button>
        {offer?.after === text && (
          <button
            type="button"
            onClick={() => {
              let t = useSongChartStore.getState().text
              for (const b of offer.to) t = writeBar(t, b, offer.text)
              songChart.set(t)
              setOffer(null)
            }}
          >
            {`Apply bar ${offer.bar + 1} to similar ${offer.to.length === 1 ? 'bar' : 'bars'} ${barList(offer.to)}`}
          </button>
        )}
      </div>
    </>
  )
}

/** The chord model's news on the chart's line (P9-T9); 18 MB is the weights and ORT's wasm as Pages
 *  sends them, gzipped. */
const MODEL_LINE = {
  loading: 'The chord model is listening, about 10 s (an 18 MB download the first time).',
  done: 'The chord model’s guesses are in.',
  error: 'The chord model couldn’t run, so these guesses stay; Sharper guesses tries again.',
}

export function SongChart() {
  const ref = useRef<HTMLDetailsElement>(null)
  const [open, setOpen] = useState(false)
  // like Groove options, the panel closes on a press outside it, uncovering the key line; not on
  // the waveform (seek to hear a bar) or the controls row (play it). Escape closes it from anywhere,
  // as a click on its buttons lets go of focus (SongPanel)
  useEffect(() => {
    const d = ref.current!
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element
      if (d.open && !d.contains(t) && !t.closest('.song-wave, .song-controls')) d.open = false
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !d.open) return
      if (d.contains(document.activeElement)) d.querySelector('summary')!.focus()
      d.open = false
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])
  const text = useSongChartStore((s) => s.text)
  const key = useSongKeyStore((s) => s.confirmed)
  const grid = useSongTempoStore((s) => s.grid)
  const duration = useSongStore((s) => s.duration)
  const model = useSongChordModelStore((s) => s.status)
  // the model's news holds the line until the chart's text next changes; a status from before
  // this mount isn't news. shortcut: text typed and undone brings it back, harmless.
  const seen = useRef(model)
  const [modelAt, setModelAt] = useState<string | null>(null)
  useEffect(() => {
    if (seen.current === model) return
    seen.current = model
    setModelAt(useSongChartStore.getState().text)
  }, [model])
  useSongChordsStore((s) => s.frames) // the empty chart's line names the guesses once they're in
  const guesses = chordSuggestions()
  const guessed = guesses !== null
  const [used, setUsed] = useState<Used>(null)
  const written = writtenBars(text)
  const left = used?.after === text || guesses?.some((_, b) => !written[b])
  const news =
    model !== 'idle' && modelAt === text
      ? MODEL_LINE[model] + (model === 'done' && left ? ' Use all keeps the bars you wrote.' : '')
      : null
  const { bars, problems } = songChart.read()
  const bad = problems.findIndex((p) => p !== null)
  const songBars = grid ? Math.ceil(((duration - grid.offset) * grid.bpm) / 60 / BEATS_PER_BAR) : 0
  const counted = `${bars} ${bars === 1 ? 'bar' : 'bars'} from the grid’s first bar line`
  const line =
    bars === 0
      ? (news ??
        (guessed
          ? model === 'idle'
            ? 'Sharper guesses first, then Use all, or click a guess to write it.'
            : 'Use all writes every guess, or click one to write it.'
          : 'Type the chords bar by bar, a | between bars.'))
      : !key
        ? 'Close this and confirm the key first: the chords are read in it.'
        : bad >= 0
          ? `Bar ${bad + 1}: ${problems[bad]}`
          : !grid
            ? 'No beat was found in this song, so there are no bars to place these chords on.'
            : (news ?? (bars < songBars ? `${counted}, then again from the top.` : `${counted}.`))

  return (
    <details
      ref={ref}
      className="drawer song-chart"
      data-testid="song-chart"
      onToggle={(e) => {
        setOpen(e.currentTarget.open)
        if (!e.currentTarget.open) library.stop()
      }}
    >
      <summary>Chords</summary>
      <div className="song-chart-body">
        <ChartCells open={open} used={used} setUsed={setUsed} />
        <div className="chart-text">
          {/* the Chords pill under it names it */}
          <label className="visually-hidden" htmlFor="song-chart-text">
            Chords
          </label>
          <textarea
            id="song-chart-text"
            rows={1}
            wrap="off"
            spellCheck={false}
            autoComplete="off"
            placeholder="| Fm7 | Bb7 | Ebmaj7 | Cm7 |"
            value={text}
            aria-describedby="song-chart-line"
            onChange={(e) => songChart.set(e.target.value)}
          />
          <HelpTip about="Chords" text={ABOUT} />
          <p className="muted" id="song-chart-line" aria-live="polite">
            {line}
          </p>
          {/* the keys show the chart's chords over the key's pentatonic, as Jam's do (P5-T6) */}
          <div className="song-chart-help">
            <HelpOnKeys />
          </div>
        </div>
      </div>
    </details>
  )
}

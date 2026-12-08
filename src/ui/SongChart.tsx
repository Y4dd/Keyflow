import { useEffect, useRef } from 'react'
import { BEATS_PER_BAR, harmonyAt, nextChangeAt, PPQ } from '../grooves/groove.ts'
import { chordSymbol, noteNames, numeralText } from '../music/spelling.ts'
import { song, useSongStore } from '../state/song.ts'
import { chartTick, songChart, useSongChartStore } from '../state/songChart.ts'
import { useSongKeyStore } from '../state/songKey.ts'
import { useSongTempoStore } from '../state/songTempo.ts'
import { HelpOnKeys } from './GroovePanel.tsx'
import { HelpTip } from './HelpTip.tsx'

// The Song view's chord chart (P5-T5): the chords typed bar by bar, a | between bars, from the
// grid's first downbeat, in a panel the Chords pill in the controls row opens over the key and
// tempo lines (the view has no row to spare at 1280×720), so the waveform stays free to seek.
// One line says what's wrong or how the chart sits on the song; the bar and chord at the playhead
// show in the head row, written by an animation frame, never by React.

const ABOUT =
  'Type the chords bar by bar with a | between bars: | Fm7 | Bb7 | Ebmaj7 |. Up to four chords share a bar, % or an empty bar holds the last chord, and Roman numerals like ii7 V7 count from the confirmed key (a minor key writes ♭III, ♭VI, ♭VII). A slash puts a note in the bass: C/E, or I/3 with the bass as a number counted from the key. Bar 1 is the grid’s first bar line, and a chart shorter than the song plays again from its top.'

/** "Bar 5 · Fm7 iv7 → B♭7 ♭VII7" at the playhead, each numeral small and muted after its chord
 *  (P8-T5), or nothing before the first bar or without a chart. */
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
        parts = [`Bar ${bar} · `, `${chordSymbol(now, names)} `, numeralText(now.rn)]
        if (next.rn !== now.rn)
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
      chord!.replaceChildren(...parts.slice(1, 2), ...rn(parts[2]))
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

export function SongChart() {
  const ref = useRef<HTMLDetailsElement>(null)
  // like Groove options, the panel closes on a press outside it, uncovering the key line
  useEffect(() => {
    const d = ref.current!
    const onDown = (e: PointerEvent) => {
      if (d.open && !d.contains(e.target as Node)) d.open = false
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [])
  const text = useSongChartStore((s) => s.text)
  const key = useSongKeyStore((s) => s.confirmed)
  const grid = useSongTempoStore((s) => s.grid)
  const duration = useSongStore((s) => s.duration)
  const { bars, problems } = songChart.read()
  const bad = problems.findIndex((p) => p !== null)
  const songBars = grid ? Math.ceil(((duration - grid.offset) * grid.bpm) / 60 / BEATS_PER_BAR) : 0
  const counted = `${bars} ${bars === 1 ? 'bar' : 'bars'} from the grid’s first bar line`
  const line =
    bars === 0
      ? 'Type the chords bar by bar, a | between bars.'
      : !key
        ? 'Close this and confirm the key first: the chords are read in it.'
        : bad >= 0
          ? `Bar ${bad + 1}: ${problems[bad]}`
          : !grid
            ? 'No beat was found in this song, so there are no bars to place these chords on.'
            : bars < songBars
              ? `${counted}, then again from the top.`
              : `${counted}.`

  return (
    <details
      ref={ref}
      className="drawer song-chart"
      data-testid="song-chart"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !e.currentTarget.open) return
        e.currentTarget.open = false
        e.currentTarget.querySelector('summary')!.focus()
      }}
    >
      <summary>Chords</summary>
      <div className="song-chart-body">
        <label className="chips-label" htmlFor="song-chart-text">
          Chords
        </label>
        <textarea
          id="song-chart-text"
          rows={2}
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
    </details>
  )
}

import { CHART_ID, CHART_TEXT_MAX, pentatonicOf } from '../grooves/chart.ts'
import { addBar, JAZZ_CHORDS, tokenOf } from '../grooves/chartEdit.ts'
import { GROOVES } from '../grooves/library.ts'
import { CHORD_STYLES, type ChordStyleId } from '../grooves/styles.ts'
import { KEY_SEVENTHS, SECONDARY_DOMINANTS } from '../music/harmony.ts'
import { keyName, noteNames, numeralText, pretty } from '../music/spelling.ts'
import { groove, jamChart, useGrooveStore } from '../state/groove.ts'
import { HelpTip } from './HelpTip.tsx'
import { useLocked } from './useLocked.ts'

// Jam's chart (P7-T10): Jam's fourth panel. The chords typed bar by bar, or added a bar at a time
// from the key's own chords, its secondary dominants and P10's jazz chords, then how it plays: a
// chord style and the groove whose drums and bass play under it, or none. The key and tempo are the
// transport's, beside Play, as for any groove; "Your chart" under Groove plays it.

const ABOUT =
  'Type the chords bar by bar with a | between bars: | Dm7 | G7 | Cmaj7 |. Up to four chords share a bar, and % or an empty bar holds the last chord. Roman numerals like ii7 V7 count from the chart’s key, which the Key menu beside Play sets while Your chart is the groove. Each button adds a bar of one chord: the key’s own chords, then their own V7s, each the V7 of a chord in the key, then jazz chords on the key’s chords.'

export function JamChart() {
  const chart = useGrooveStore((s) => s.chart)
  const source = useGrooveStore((s) => s.grooveId === CHART_ID)
  const loop = useGrooveStore((s) => s.loop)
  const locked = useLocked()
  const { chart: read, problems } = jamChart()
  const key = { tonic: chart.tonic, mode: chart.mode }
  const names = noteNames(key, pentatonicOf(chart.mode))
  const bad = problems.findIndex((p) => p !== null)
  const bars = problems.length
  const inKey = `${bars} ${bars === 1 ? 'bar' : 'bars'} in ${keyName(key)} ${chart.mode}`
  const line =
    bars === 0
      ? 'Type the chords bar by bar, a | between bars, or add bars with the buttons below.'
      : bad >= 0
        ? `Bar ${bad + 1}: ${problems[bad]}`
        : source
          ? `${inKey}${loop ? ', then again from the top' : ''}.`
          : `${inKey}. Choose Your chart under Groove to play it.`
  // the key's chords, its secondary dominants and its jazz chords, each as a button adding a bar of it
  const row = (rns: readonly string[]) =>
    rns.map((rn) => {
      const token = tokenOf(rn, key, names)
      return (
        <button
          key={rn}
          type="button"
          className="chart-add"
          disabled={locked}
          aria-label={`Add a bar of ${pretty(token)}, ${numeralText(rn)}`}
          onClick={() => groove.setChartText(addBar(useGrooveStore.getState().chart.text, token))}
        >
          {pretty(token)} <span className="chart-rn">{numeralText(rn)}</span>
        </button>
      )
    })

  return (
    <section className="card jam-chart" aria-label="Your chart" data-testid="jam-chart">
      <div className="chart-text">
        <label className="visually-hidden" htmlFor="jam-chart-text">
          Your chart
        </label>
        <textarea
          id="jam-chart-text"
          // shortcut: one row so three button rows fit at 1280×720; a chart past one line scrolls
          // in the field, so grow it if long charts become common
          rows={1}
          maxLength={CHART_TEXT_MAX}
          spellCheck={false}
          autoComplete="off"
          placeholder="| Dm7 | G7 | Cmaj7 | A7 |"
          value={chart.text}
          disabled={locked}
          aria-describedby="jam-chart-line"
          onChange={(e) => groove.setChartText(e.target.value)}
        />
        <HelpTip about="Your chart" text={ABOUT} />
      </div>
      <p className="jam-chart-line">
        <span className="muted" id="jam-chart-line" aria-live="polite">
          {line}
        </span>
        {!source && read && (
          <button type="button" disabled={locked} onClick={() => groove.setGroove(CHART_ID)}>
            Jam over it
          </button>
        )}
      </p>
      <div className="jam-chart-add" role="group" aria-label="Add a bar">
        <span>In the key</span>
        <div className="chip-row">{row(KEY_SEVENTHS[chart.mode])}</div>
        {/* Learn's name for the same row (P8-T3, P7-T13) */}
        <span>Their own V7s</span>
        <div className="chip-row">{row(SECONDARY_DOMINANTS[chart.mode].map(([v]) => v))}</div>
        <span>Jazz chords</span>
        <div className="chip-row">{row(JAZZ_CHORDS[chart.mode])}</div>
      </div>
      <div className="jam-chart-play">
        <label className="field">
          Style
          <select
            value={chart.style}
            disabled={locked}
            onChange={(e) => groove.setChartStyle(e.target.value as ChordStyleId)}
          >
            {CHORD_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Drums and bass
          <select
            value={chart.backing ?? ''}
            disabled={locked}
            onChange={(e) => groove.setChartBacking(e.target.value || null)}
          >
            {GROOVES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
            <option value="">Off: the chords alone</option>
          </select>
        </label>
      </div>
    </section>
  )
}

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Item } from '../practice/items.ts'
import {
  dayStart,
  daysRunning,
  heatmap,
  KEYS,
  openRows,
  practiceDays,
  type Level,
} from '../practice/progress.ts'
import { watchProgress } from '../storage/db.ts'
import { HelpTip } from './HelpTip.tsx'

const DAYS = 14

const TRACKS: Record<string, string> = {
  scales: 'Scales',
  triads: 'Triads',
  sevenths: '7th chords',
  voicings: 'Voicings',
}

const LEVELS: { level: Level; word: string }[] = [
  { level: 'cold', word: 'Known cold' },
  { level: 'shaky', word: 'Shaky' },
  { level: 'new', word: 'New' },
  { level: 'locked', word: 'Not open yet' },
]
// UNLOCK: known cold is a stability of a week; a type opens at about half its prerequisite's keys.
const ABOUT_LEVELS =
  'A box fills as you remember it longer. Full means known cold: likely still yours in a week, and it helps open the next type.'
const WORD = Object.fromEntries(LEVELS.map((l) => [l.level, l.word])) as Record<Level, string>

const pretty = (k: string) => k.replace('b', '♭').replace('#', '♯')

const check = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
  </svg>
)

const Mark = ({ level, fill }: { level: Level; fill: number }) => (
  <span className="mark" data-level={level} style={{ '--fill': fill } as CSSProperties}>
    {level === 'cold' && check}
  </span>
)

/**
 * Progress (P2-T7, P2-T26): which recent days you practised, then which chords and scales you
 * know cold in which keys, a table per track with only the rows that have something open. It sits
 * in Practice's start card under the Drills row. Re-reads the database after each write
 * (watchProgress), never per note.
 */
export function ProgressPanel() {
  const [items, setItems] = useState<Item[]>([])
  const [times, setTimes] = useState<Date[]>([])
  const [loaded, setLoaded] = useState(false) // so a returning learner never sees the empty state flash
  // shortcut: the 14-day window is fixed at mount, so a tab left open past midnight shows
  // yesterday's window until a reload; recompute on visibility change if that's ever noticed.
  const [now] = useState(() => new Date())

  useEffect(
    () =>
      watchProgress(dayStart(now, DAYS - 1), (p) => {
        setItems(p.items)
        setTimes(p.times)
        setLoaded(true)
      }),
    [now],
  )

  const all = useMemo(() => heatmap(items), [items])
  const { groups, rest } = useMemo(() => openRows(all), [all])
  const days = useMemo(() => practiceDays(times, now, DAYS), [times, now])
  // over the whole grid, so the legend still counts what isn't open yet
  const counts = useMemo(() => {
    const c: Record<Level, number> = { cold: 0, shaky: 0, new: 0, locked: 0 }
    for (const g of all)
      for (const r of g.rows) for (const cell of r.cells) if (cell) c[cell.level]++
    return c
  }, [all])

  const opened = groups.length > 0
  // Four tracks across 1280px leave about 100px for the names: their short forms (P3-T10).
  const four = groups.length > 3
  const practised = days.filter(Boolean).length
  const run = daysRunning(days)
  // The tracks share one row, so the cells are sized to fit the tallest (index.css, .heatmaps).
  const fit = {
    '--rows': Math.max(0, ...groups.map((g) => g.rows.length)),
    '--tracks': groups.length,
    '--more': rest > 0 ? 1 : 0,
  } as CSSProperties

  return (
    <section className="progress" aria-labelledby="progress-tab" data-testid="progress">
      <h2 className="visually-hidden" id="progress-tab">
        Progress
      </h2>

      <div className="progress-head">
        <ol className="days" aria-label={`The last ${DAYS} days`}>
          {days.map((on, i) => {
            const d = dayStart(now, DAYS - 1 - i)
            const name = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })
            return (
              <li key={i} data-on={on} title={name}>
                <span className="visually-hidden">
                  {name}: {on ? 'practised' : 'no practice'}
                </span>
              </li>
            )
          })}
        </ol>
        <p data-testid="progress-days">
          {practised === 0
            ? 'Your practice days show here.'
            : `Practised on ${practised} of the last ${DAYS} days${run > 1 ? `, ${run} in a row` : ''}.`}
        </p>
        {opened && (
          <ul className="legend">
            {LEVELS.map(({ level, word }) => (
              <li key={level}>
                <Mark level={level} fill={level === 'shaky' ? 0.5 : level === 'cold' ? 1 : 0} />
                {word} <span className="count">{counts[level]}</span>
              </li>
            ))}
          </ul>
        )}
        {opened && <HelpTip about="the levels" text={ABOUT_LEVELS} />}
      </div>

      {loaded && !opened && (
        <p className="blurb progress-empty" data-testid="progress-empty">
          Sessions start with the note names. Once you know those, scales open, then triads and 7th
          chords, and they show here in all 12 keys, from new to known cold.
        </p>
      )}
      {opened && (
        <div className="heatmaps" style={fit}>
          <div className="heatmaps-row">
            {groups.map((g) => (
              <table key={g.track} className="heatmap" aria-label={TRACKS[g.track] ?? g.track}>
                <thead>
                  <tr>
                    <th scope="col" className="track">
                      {TRACKS[g.track] ?? g.track}
                    </th>
                    {KEYS.map((k) => (
                      <th key={k} scope="col">
                        {pretty(k)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((r) => (
                    <tr key={r.label}>
                      <th scope="row" title={r.label} aria-label={four ? r.label : undefined}>
                        {four ? r.short : r.label}
                      </th>
                      {r.cells.map((cell, k) => (
                        <td key={k} data-item={cell?.item}>
                          {cell && (
                            <>
                              <Mark level={cell.level} fill={cell.fill} />
                              <span className="visually-hidden">{WORD[cell.level]}</span>
                            </>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
          {rest > 0 && (
            <p className="heatmap-more" data-testid="progress-more">
              {rest === 1 ? '1 more type opens' : `${rest} more types open`} as you go.
            </p>
          )}
        </div>
      )}
    </section>
  )
}

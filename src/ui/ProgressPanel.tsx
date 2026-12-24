import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { TrackId } from '../practice/curriculum.ts'
import type { Item } from '../practice/items.ts'
import {
  dayStart,
  daysRunning,
  heatmap,
  KEYS,
  openRows,
  practiceDays,
  splitAt,
  todayTrack,
  type Group,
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
  jazz: 'Jazz shapes',
}

const LEVELS: { level: Level; word: string }[] = [
  { level: 'cold', word: 'Known cold' },
  { level: 'shaky', word: 'Shaky' },
  { level: 'new', word: 'New' },
  { level: 'locked', word: 'Not open yet' },
]
// UNLOCK: known cold is a stability of a week; half of a set's or type's items at it opens the next.
const ABOUT_LEVELS =
  'A box fills as you remember it longer. Full means known cold: likely still yours in a week, and it helps open what comes next.'
const WORD = Object.fromEntries(LEVELS.map((l) => [l.level, l.word])) as Record<Level, string>

/** Rows past this go to a second table beside the first, so one track keeps 30px cells at 1280×720. */
const TALL = 5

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
 * know cold in which keys, a table per track with only the rows that have something open. Once
 * those don't fit at full size, one track shows, today's first, with chips to pick another. It sits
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
  const [picked, setPicked] = useState<TrackId | null>(null)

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
  const today = useMemo(() => todayTrack(items, groups), [items, groups])
  // shortcut: "fits" is two tracks of at most TALL rows, what 30px cells hold at 1280×720; measure
  // the room instead if the start card's layout changes
  const whole = groups.length <= 2 && groups.every((g) => g.rows.length <= TALL)
  const track = groups.find((g) => g.track === picked)?.track ?? today
  // one track at a time: past TALL rows its rows split over two tables, the second untitled
  const tables: (Group & { more?: true })[] = whole
    ? groups
    : groups
        .filter((g) => g.track === track)
        .flatMap((g) => {
          if (g.rows.length <= TALL) return [g]
          const half = splitAt(g.rows)
          return [
            { ...g, rows: g.rows.slice(0, half) },
            { ...g, rows: g.rows.slice(half), more: true as const },
          ]
        })
  const counts = useMemo(() => {
    const c: Record<Level, number> = { cold: 0, shaky: 0, new: 0, locked: 0 }
    for (const g of all)
      for (const r of g.rows) for (const cell of r.cells) if (cell) c[cell.level]++
    return c
  }, [all])

  const opened = groups.length > 0
  const practised = days.filter(Boolean).length
  const run = daysRunning(days)
  // The tracks share one row, so the cells are sized to fit the tallest (index.css, .heatmaps).
  const fit = {
    '--rows': Math.max(0, ...tables.map((g) => g.rows.length)),
    '--tracks': tables.length,
    '--side': whole ? 0 : 1,
    '--chips': groups.length,
    '--chips-long': Math.min(3, groups.length),
    '--cols-long': Math.ceil(groups.length / 3),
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
                {/* what's learnt is counted; what's still to open is only shown (P3-T10 audit) */}
                {level === 'locked' ? word : `${word} `}
                {level !== 'locked' && <span className="count">{counts[level]}</span>}
              </li>
            ))}
          </ul>
        )}
        {opened && <HelpTip about="the levels" text={ABOUT_LEVELS} />}
      </div>

      {loaded && !opened && (
        <p className="blurb progress-empty" data-testid="progress-empty">
          The drills start with the note names. Then the scales and chords of one groove open, in D
          minor, then of a second, in E♭ major. After those come all 12 keys. They show here, from
          new to known cold.
        </p>
      )}
      {opened && (
        <div
          className="heatmaps"
          style={fit}
          data-tall={tables.some((g) => g.rows.length > TALL) || undefined}
        >
          <div className="heatmaps-row">
            {!whole && (
              <div className="chips heatmap-tracks" role="radiogroup" aria-label="Track">
                {groups.map((g) => (
                  <label key={g.track} className="chip">
                    <input
                      type="radio"
                      name="progress-track"
                      checked={g.track === track}
                      onChange={() => setPicked(g.track)}
                    />
                    {TRACKS[g.track] ?? g.track}
                  </label>
                ))}
              </div>
            )}
            {tables.map((g) => (
              <table
                key={g.track + (g.more ? ' more' : '')}
                className="heatmap"
                aria-label={(TRACKS[g.track] ?? g.track) + (g.more ? ', continued' : '')}
              >
                <thead>
                  <tr>
                    <th scope="col" className="track">
                      {g.more ? (
                        <span className="visually-hidden">
                          {TRACKS[g.track] ?? g.track}, continued
                        </span>
                      ) : (
                        (TRACKS[g.track] ?? g.track)
                      )}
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
                      <th scope="row" title={r.label}>
                        {r.label}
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

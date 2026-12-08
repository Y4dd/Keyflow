import type { ReactNode } from 'react'
import { today, useTodayStore } from '../state/today.ts'
import { useSays } from './useDayStep.ts'

/**
 * While a Today block is open in Jam or Comp, its place in the day, muted in the mode's own row
 * (P7-T8's backlog: the mode didn't say it was today's). Not in the top line, which the mode's
 * instruction fills at 1280.
 */
export function DayPlace({ route }: { route: 'jam' | 'comp' }) {
  const at = useTodayStore((s) =>
    s.status === 'on' && s.open === route
      ? `Today, block ${s.ends.length + 1} of ${s.blocks.length}`
      : null,
  )
  return (
    at && (
      <span className="day-place" data-testid="day-block">
        {at}
      </span>
    )
  )
}

/**
 * Jam's or Comp's top line once an unscored Today block counted there (P7-T12): where the day is,
 * and its next block as the one yellow step (Enter, as at the session's end), or that the day is
 * over. While the groove plays, records or replays, with sound off, and once you leave, the
 * mode's own line.
 */
export function DayNote({ route, children }: { route: 'jam' | 'comp'; children: ReactNode }) {
  const day = useTodayStore()
  if (!useSays(route)) return children
  const next = today.offer(route)
  const n = day.blocks.length
  return (
    <p className="jam-line day-note" data-testid="day-note">
      {next ? (
        <>
          <span className="day-note-at">
            Block {day.ends.length} of {n} done
          </span>
          <button type="button" className="primary" aria-keyshortcuts="Enter" onClick={today.run}>
            <span className="day-note-next">Next: {next.title}</span>
            <kbd aria-hidden="true">Enter</kbd>
          </button>
        </>
      ) : (
        <>
          Block {n} of {n} done: that’s today.
        </>
      )}
    </p>
  )
}

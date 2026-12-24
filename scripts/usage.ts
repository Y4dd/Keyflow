// `npm run usage [file]` (P13-T4): one screen about a backup export, so a phase is never planned
// without looking at real use. It reads only. The export is the learner's own practice data: it
// is printed, never committed.
//
// Rows are checked one by one, and a bad one is counted and left out. The app's parseBackup can't
// be used: it reaches analysis/take.ts, whose @tonejs/midi import plain Node can't load.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { CURRICULUM, setsOf, STAGES, stagesOf, UNLOCK } from '../src/practice/curriculum.ts'
import { RATING } from '../src/practice/grading.ts'
import {
  newItem,
  parseItem,
  parseReviewLog,
  review,
  type Item,
  type ReviewLog,
} from '../src/practice/items.ts'
import { parsePlay, type Play } from '../src/practice/plays.ts'
import { nameOf, planSession } from '../src/practice/session.ts'

/** A sitting ends after this long with no attempt, take or ungraded play. */
const SITTING_GAP_MS = 30 * 60_000
const DAYS_AHEAD = 10
const DAY_MS = 86_400_000

// shortcut: exercises.ts can't load here either (see above), so its names are copied; the test
// compares them, so a new exercise fails it until it's added.
export const SOLO_NAMES: Record<string, string> = {
  three: 'Three-note solo',
  rest: 'Play two, rest two',
  motif: 'Rhythm motif',
  third: 'Target the 3rd',
  slide: 'Slide into it',
  bend: 'Bend into it',
  space: 'Space',
  blue: 'Blue note',
  answer: 'Answer the groove',
}

// what leaves a trace when used: an item ID's start, or a table of the backup
const ITEM_FEATURES = [
  ['geo:', 'note names'],
  ['scale:', 'scales'],
  ['chord:', 'chords'],
  ['rn:', 'chords in a key'],
  ['prog:', 'Comp runs'],
  ['ear:degree:', 'hearing degrees'],
  ['ear:chord:', 'hearing chords'],
  ['ear:key:', 'finding home'],
  ['ear:phrase:', 'phrases by ear'],
  ['lick:', 'licks'],
  ['sound:', 'Match a sound'],
  ...Object.entries(SOLO_NAMES).map(([id, name]) => [`solo:${id}`, name]),
] as const
const TABLE_FEATURES = [
  ['takes', 'saved takes'],
  ['songs', 'songs'],
  ['sounds', 'saved sounds'],
  ['licks', 'your own licks'],
] as const

const typeOf = (id: string) => id.split(':')[0]!
/** A date in local time, "2026-12-09". */
const dayOf = (t: number | Date) => new Date(t).toLocaleDateString('sv')

function median(values: number[]): number | null {
  const s = values.sort((a, b) => a - b)
  const mid = s.length >> 1
  return !s.length ? null : s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

function age(exportedAt: unknown, now: Date): string {
  const at = new Date(typeof exportedAt === 'string' ? exportedAt : NaN)
  if (Number.isNaN(at.getTime())) return 'Export date unknown.'
  const days = Math.round((Date.parse(dayOf(now)) - Date.parse(dayOf(at))) / DAY_MS)
  const ago = days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} ago`
  return `Exported ${dayOf(at)}, ${ago}.`
}

/** Days and sittings from when each attempt, take or ungraded play began and ended, ms. */
function practice(spans: [from: number, to: number][]): string[] {
  if (!spans.length) return ['Practice: nothing logged.']
  spans.sort((a, b) => a[0] - b[0])
  const days = [...new Set(spans.map(([from]) => dayOf(from)))]
  let sittings = 0
  let end = -Infinity
  for (const [from, to] of spans) {
    if (from - end > SITTING_GAP_MS) sittings++
    end = Math.max(end, to)
  }
  return [
    `Practice: ${days.length} days, ${sittings} sittings (${days[0]} to ${days.at(-1)}).`,
    `Last days: ${days.slice(-10).join(', ')}`,
  ]
}

function byStage(items: readonly Item[]): string[] {
  const byId = new Map(items.map((i) => [i.id, i]))
  const stage = stagesOf()
  const ear = (track: string) => track === 'ear'
  // a groove's set is listed by its groove, ahead of the stages it opens before (P13-T2)
  const sets = setsOf(CURRICULUM)
  const staging = CURRICULUM.filter((u) => !u.set && !ear(u.track))
  const groups = [
    ...sets.map((set) => [set, CURRICULUM.filter((u) => u.set === set)]),
    ...STAGES.map((s, n) => [s, staging.filter((u) => stage.get(u.id) === n)]),
    ['ear (beside)', CURRICULUM.filter((u) => ear(u.track))],
  ] as [string, typeof CURRICULUM][]
  // the stages with nothing open share a line, so the report stays one screen
  const untouched: string[] = []
  const rows = groups.flatMap(([name, units]) => {
    const ids = units.flatMap((u) => u.items)
    if (!ids.length) return []
    const open = ids.flatMap((id) => (byId.get(id)?.unlocked ? [byId.get(id)!] : []))
    if (!open.length) {
      untouched.push(`${name} ${ids.length}`)
      return []
    }
    const stable = open.filter((i) => i.card.stability >= UNLOCK.stableDays)
    return [`  ${name.padEnd(19)}${open.length} open, ${stable.length} stable, of ${ids.length}`]
  })
  if (untouched.length) rows.push(`  nothing open in: ${untouched.join(', ')}`)
  const staged = new Set(CURRICULUM.flatMap((u) => u.items))
  const other = new Map<string, number>()
  for (const i of items)
    if (i.unlocked && !staged.has(i.id)) other.set(typeOf(i.id), (other.get(typeOf(i.id)) ?? 0) + 1)
  if (other.size)
    rows.push(`  outside the stages: ${[...other].map(([t, n]) => `${t} ${n}`).join(', ')}`)
  return ['Items by groove set, then stage:', ...rows]
}

function byType(logs: readonly ReviewLog[]): string[] {
  const types = [...new Set(logs.map((l) => typeOf(l.item)))].sort()
  const rows = types.map((type) => {
    const mine = logs.filter((l) => typeOf(l.item) === type)
    // a repeat is practice: it isn't rated
    const rated = mine.filter((l) => !l.repeat)
    const ratings = [1, 2, 3, 4].map((r) => rated.filter((l) => l.rating === r).length).join('/')
    const ms = median(rated.flatMap((l) => l.ms ?? []))
    // a Comp run's ms is its mean distance from the beat, not a time to the answer
    const time =
      ms === null ? '-' : type === 'prog' ? `${ms} ms off beat` : `${(ms / 1000).toFixed(1)} s`
    const levels = [...new Set(rated.map((l) => l.hintLevel))].sort((a, b) => a - b)
    const hints = levels.map((h) => `${h}:${rated.filter((l) => l.hintLevel === h).length}`)
    return `  ${type.padEnd(6)} ${rated.length} rated (${ratings}), median ${time}, hints ${hints.join(' ') || '-'}, repeats ${mine.length - rated.length}`
  })
  return ['Attempts by type (ratings Again/Hard/Good/Easy, hints level:tries):', ...rows]
}

/**
 * Each soloing exercise and Comp run: what Phase 13's "Done when" is read from.
 * shortcut: a `solo:` log holds no groove or key, so its days count any, and a rated run leaves no
 * play row (P13-T5) either; log the groove and key with the run if the count must be per groove.
 */
function soloAndComp(logs: readonly ReviewLog[]): string[] {
  // a Today block's later runs are repeats (P13-T6): not rated, but a goal met on one counts
  const runs = logs.filter((l) => (!l.repeat || l.run) && ['solo', 'prog'].includes(typeOf(l.item)))
  const rows = [...new Set(runs.map((l) => l.item))].sort().map((id) => {
    const mine = runs.filter((l) => l.item === id)
    const clean = mine.filter((l) => l.rating >= RATING.good && l.hintLevel === 0)
    const days = new Set(clean.map((l) => dayOf(l.at))).size
    const name = typeOf(id) === 'solo' ? ` (${SOLO_NAMES[id.slice(5)] ?? '?'})` : ''
    return `  ${id}${name}: ${mine.filter((l) => !l.repeat).length} rated, Good with no help on ${days} day${days === 1 ? '' : 's'}`
  })
  return rows.length
    ? ['Solo and comping (an exercise counts over any groove and key):', ...rows]
    : ['Solo and comping: nothing rated.']
}

/** The playing no attempt logs (src/practice/plays.ts); null from an export that predates it. */
function ungraded(plays: readonly Play[] | null): string[] {
  if (!plays) return ['Ungraded play: not counted yet when this was exported.']
  if (!plays.length) return ['Ungraded play: none.']
  const minutes = (rows: readonly Play[]) =>
    `${(rows.reduce((sum, p) => sum + p.seconds, 0) / 60).toFixed(1)} min`
  const rows = [...new Set(plays.map((p) => p.view))].sort().map((view) => {
    const mine = plays.filter((p) => p.view === view)
    const dark = mine.filter((p) => p.dark)
    return `  ${view.padEnd(6)} ${minutes(mine)} in ${mine.length} stretch${mine.length === 1 ? '' : 'es'}, ${minutes(dark)} with help off`
  })
  return ['Ungraded play by view (time with notes sounding):', ...rows]
}

function neverLogged(logs: readonly ReviewLog[], raw: Record<string, unknown>): string {
  const names = [
    ...ITEM_FEATURES.filter(([p]) => !logs.some((l) => l.item.startsWith(p!))).map(([, n]) => n),
    ...TABLE_FEATURES.filter(([t]) => !(raw[t] as unknown[] | undefined)?.length).map(([, n]) => n),
  ]
  return `Never logged: ${names.join(', ') || 'nothing'}.`
}

/** What the planner would open, a day at a time, if every drill went well. */
function ahead(items: readonly Item[], logs: readonly ReviewLog[], now: Date): string[] {
  const cards = new Map(items.map((i) => [i.id, i]))
  // as db.ts's loadRecentRatings: rated drill tries only
  const ratings = [...logs]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .filter((l) => !l.repeat && !/^(ear|solo|lick|sound):/.test(l.item))
    .map((l) => l.rating)
  const attempt = { ms: null, hintLevel: 0, wrongNotes: 0 }
  const days = Array.from({ length: DAYS_AHEAD }, (_, day) => {
    const at = new Date(now.getTime() + day * DAY_MS)
    const fresh: string[] = []
    for (const drill of planSession([...cards.values()], ratings, at).drills) {
      const item = cards.get(drill.item) ?? newItem(drill.item, at)
      if (!item.unlocked) fresh.push(nameOf(drill))
      const open = { ...item, unlocked: item.unlocked ?? at }
      cards.set(item.id, review(open, RATING.good, attempt, at).item)
      if (typeOf(item.id) !== 'ear') ratings.push(RATING.good)
    }
    return `  ${day + 1}: ${fresh.join(', ') || 'nothing new'}`
  })
  return [`New in the next ${DAYS_AHEAD} practice days (one a day, every drill Good):`, ...days]
}

/** The report for a parsed backup file, or null if it isn't one. */
export function summarize(raw: unknown, now: Date): string | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  // a sound file says `app: 'keyflow'` too, with a `kind`
  if (r.app !== 'keyflow' || r.kind !== undefined) return null
  if (!Array.isArray(r.items) || !Array.isArray(r.reviewLogs)) return null
  const items = r.items.flatMap((x) => parseItem(x) ?? [])
  const logs = r.reviewLogs.flatMap((x) => parseReviewLog(x) ?? [])
  const takes = (Array.isArray(r.takes) ? r.takes : []).flatMap((t) =>
    Number.isFinite(t?.createdAt) ? [t.createdAt as number] : [],
  )
  const plays = Array.isArray(r.plays) ? r.plays.flatMap((x) => parsePlay(x) ?? []) : null
  const bad =
    r.items.length -
    items.length +
    r.reviewLogs.length -
    logs.length +
    (plays ? (r.plays as unknown[]).length - plays.length : 0)
  return [
    age(r.exportedAt, now),
    ...(bad ? [`Damaged rows left out: ${bad}.`] : []),
    '',
    ...practice([
      ...[...logs.map((l) => l.at.getTime()), ...takes].map((t): [number, number] => [t, t]),
      // a play ran at least as long as its notes sounded
      ...(plays ?? []).map((p): [number, number] => [p.at, p.at + p.seconds * 1000]),
    ]),
    '',
    ...byStage(items),
    '',
    ...byType(logs),
    '',
    ...soloAndComp(logs),
    '',
    ...ungraded(plays),
    '',
    neverLogged(logs, r),
    '',
    ...ahead(items, logs, now),
  ].join('\n')
}

/**
 * The newest `keyflow-backup-*.json` in the first folder that holds one, or null.
 * shortcut: `local/` is this checkout's, so a worktree doesn't see the main one's: name the file.
 */
export function newestBackup(dirs: readonly string[]): string | null {
  for (const dir of dirs) {
    if (!existsSync(dir)) continue
    const [newest] = readdirSync(dir)
      .filter((f) => /^keyflow-backup-.*\.json$/.test(f))
      .map((f) => join(dir, f))
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    if (newest) return newest
  }
  return null
}

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

if (import.meta.main) {
  const file = process.argv[2] ?? newestBackup(['local', join(homedir(), 'Downloads')])
  if (!file)
    fail('No keyflow-backup-*.json in local/ or Downloads: export one (Setup → Your data).')
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    fail(`Can’t read ${file}.`)
  }
  let raw: unknown = null
  try {
    raw = JSON.parse(text)
  } catch {
    // not JSON: not a backup either
  }
  const report = summarize(raw, new Date())
  if (!report) fail(`${file} isn’t a Keyflow backup.`)
  console.log(`File: ${resolve(file)}\n${report}`)
}

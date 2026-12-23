// All user data as one JSON file (P2-T8): settings, takes, items, review logs, songs' memory
// (metadata only, never audio), your saved sounds (P6-T2), your licks (P6-T5) and the stretches of
// play nothing rates (P13-T5). Pure: db.ts reads and replaces the rows. An import is checked whole before anything is written, and one
// bad row rejects the file, so a damaged backup never replaces good data with part of itself.
// Exports go through the same checks (a row that wouldn't import is left out), so the app can
// always import its own export.

import { parseTake, type Take } from '../analysis/take.ts'
import { parseUserSound, SOUND_KIND, type UserSound } from '../audio/presets/user.ts'
import { BPM_RANGE } from '../analysis/tempo.ts'
import { parseItem, parseReviewLog, type Item, type ReviewLog } from '../practice/items.ts'
import { parsePlay, type Play } from '../practice/plays.ts'
import type { KeyMode } from '../music/harmony.ts'
import { parseMyLick, type MyLick } from '../grooves/mine.ts'
import type { SongMemory } from './db.ts'
import { parseSettings, toStored } from './settings.ts'

export const BACKUP_APP = 'keyflow'

/** The rows a backup holds, ready to write. Takes and logs get new ids on import. */
export interface BackupData {
  /** Setting → value, as stored: only the settings that differ from their defaults. */
  settings: Record<string, unknown>
  takes: Take[]
  items: Item[]
  reviewLogs: ReviewLog[]
  /** Songs' memory; null for a file from before backups held it, which leaves the stored songs be. */
  songs: SongMemory[] | null
  /** Your saved sounds; null for a file from before backups held them, which leaves them be. */
  sounds: UserSound[] | null
  /** Your licks; null for a file from before backups held them, which leaves them be. */
  licks: MyLick[] | null
  /** Ungraded play; null for a file from before backups held it, which leaves it be. */
  plays: Play[] | null
}

export interface Backup extends BackupData {
  app: typeof BACKUP_APP
  /** The database version it was exported from. */
  version: number
  exportedAt: string
}

/** Every table's rows, as stored and unchecked. */
export interface Dump {
  settings: Record<string, unknown>
  takes: unknown[]
  items: unknown[]
  reviewLogs: unknown[]
  songs: unknown[]
  sounds: unknown[]
  licks: unknown[]
  plays: unknown[]
}

export const NOT_A_BACKUP = 'That file isn’t a Keyflow backup, so nothing was imported.'
export const NEWER_BACKUP =
  'That backup comes from a newer Keyflow. Reload the page to update the app, then import it again.'
export const A_SOUND = 'That’s a sound file: import it in the Sound lab, under Your sounds.'
export const DAMAGED_BACKUP =
  'Part of that backup can’t be read, so nothing was imported and your data is as it was.'

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const settingsOf = (raw: unknown) =>
  Object.fromEntries(
    Object.entries(toStored(parseSettings(raw))).filter(([, v]) => v !== undefined),
  )

const keep = <T>(rows: unknown[], parse: (r: unknown) => T | null): T[] =>
  rows.flatMap((r) => parse(r) ?? [])

export function toBackup(dump: Dump, version: number, now: Date): Backup {
  return {
    app: BACKUP_APP,
    version,
    exportedAt: now.toISOString(),
    settings: settingsOf(dump.settings),
    takes: keep(dump.takes, parseTake),
    items: keep(dump.items, parseItem),
    reviewLogs: keep(dump.reviewLogs, parseReviewLog),
    songs: keep(dump.songs, parseSongMemory),
    sounds: keep(dump.sounds, parseUserSound),
    licks: keep(dump.licks, parseMyLick),
    plays: keep(dump.plays, parsePlay),
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** A song's memory as stored or in a file, checked, or null. */
export function parseSongMemory(raw: unknown): SongMemory | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || typeof raw.chart !== 'string') return null
  const { key, grid, loop } = raw
  const keyOk =
    key === null ||
    (isObj(key) &&
      Number.isInteger(key.tonic) &&
      (key.tonic as number) >= 0 &&
      (key.tonic as number) <= 11 &&
      (key.mode === 'major' || key.mode === 'minor'))
  const gridOk =
    grid === null ||
    (isObj(grid) &&
      isNum(grid.bpm) &&
      grid.bpm >= BPM_RANGE[0] &&
      grid.bpm <= BPM_RANGE[1] &&
      isNum(grid.offset))
  const loopOk =
    loop === null || (isObj(loop) && isNum(loop.start) && isNum(loop.end) && loop.start < loop.end)
  if (!keyOk || !gridOk || !loopOk) return null
  return {
    id: raw.id,
    key: key === null ? null : { tonic: key.tonic as number, mode: key.mode as KeyMode },
    grid: grid === null ? null : { bpm: grid.bpm as number, offset: grid.offset as number },
    loop: loop === null ? null : { start: loop.start as number, end: loop.end as number },
    chart: raw.chart,
  }
}

/** Every row checked, or a message saying why nothing can be imported. */
function all<T>(rows: unknown[], parse: (r: unknown) => T | null): T[] | null {
  const out = rows.map(parse)
  return out.includes(null) ? null : (out as T[])
}

/**
 * A parsed backup file, checked against the app's database `version`, or the message to show.
 * Settings are read like stored ones: one that's invalid falls back to its default.
 */
export function parseBackup(raw: unknown, version: number): BackupData | string {
  if (isObj(raw) && raw.app === BACKUP_APP && raw.kind === SOUND_KIND) return A_SOUND
  if (!isObj(raw) || raw.app !== BACKUP_APP || !Number.isInteger(raw.version)) return NOT_A_BACKUP
  if ((raw.version as number) > version) return NEWER_BACKUP
  // Versions 3 to 7 hold the same tables but songs (4), sounds (5), licks (6) and plays (7); a file
  // without one of those four imports as it is and leaves what is stored be. Convert here once a
  // version must be.
  const { settings, takes, items, reviewLogs, songs, sounds, licks, plays } = raw
  if (!isObj(settings) || !Array.isArray(takes) || !Array.isArray(items)) return NOT_A_BACKUP
  if (!Array.isArray(reviewLogs)) return NOT_A_BACKUP
  if (songs !== undefined && !Array.isArray(songs)) return NOT_A_BACKUP
  if (sounds !== undefined && !Array.isArray(sounds)) return NOT_A_BACKUP
  if (licks !== undefined && !Array.isArray(licks)) return NOT_A_BACKUP
  if (plays !== undefined && !Array.isArray(plays)) return NOT_A_BACKUP
  const data = {
    takes: all(takes, parseTake),
    items: all(items, parseItem),
    reviewLogs: all(reviewLogs, parseReviewLog),
    songs: songs === undefined ? [] : all(songs, parseSongMemory),
    sounds: sounds === undefined ? [] : all(sounds, parseUserSound),
    licks: licks === undefined ? [] : all(licks, parseMyLick),
    plays: plays === undefined ? [] : all(plays, parsePlay),
  }
  if (!data.takes || !data.items || !data.reviewLogs || !data.songs || !data.sounds || !data.licks)
    return DAMAGED_BACKUP
  if (!data.plays || new Set(data.plays.map((p) => p.at)).size !== data.plays.length)
    return DAMAGED_BACKUP
  if (new Set(data.licks.map((l) => l.id)).size !== data.licks.length) return DAMAGED_BACKUP
  if (new Set(data.sounds.map((s) => s.id)).size !== data.sounds.length) return DAMAGED_BACKUP
  if (new Set(data.songs.map((s) => s.id)).size !== data.songs.length) return DAMAGED_BACKUP
  if (new Set(data.items.map((i) => i.id)).size !== data.items.length) return DAMAGED_BACKUP
  return {
    settings: settingsOf(settings),
    takes: data.takes,
    items: data.items,
    reviewLogs: data.reviewLogs,
    songs: songs === undefined ? null : data.songs,
    sounds: sounds === undefined ? null : data.sounds,
    licks: licks === undefined ? null : data.licks,
    plays: plays === undefined ? null : data.plays,
  }
}

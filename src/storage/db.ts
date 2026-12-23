// The Dexie database. Schema changes only ever add a version with a migration (CLAUDE.md:
// never break user data). Settings are key → value rows, one per setting, so a new setting is
// just a new row and needs no migration. A setting left at its default has no row (toStored).
// Version 2 (P1-T7) adds the `takes` table and changes nothing else, so it needs no upgrade
// function: Dexie keeps version 1's settings as they are.
// Version 3 (P2-T1) adds `items` (one FSRS card per skill item, indexed by when it's due) and
// `reviewLogs` (every attempt, by item and time), the only Phase 2 schema change, and likewise
// keeps the settings and takes as they are.
// Version 4 (the backlog's song memory) adds `songs`, a song's key, beat grid, loop and chart by
// its file's name and length, and changes nothing else: no upgrade function, every row kept.
// Version 5 (P6-T2) adds `sounds`, the sounds you save from the Sound lab (a name and a Lab Synth
// patch), and likewise keeps every row as it is.
// Version 6 (P6-T5) adds `licks`, the licks you save from your takes, and likewise keeps every
// row as it is.
// Version 7 (P13-T5) adds `plays`, the stretches of play nothing rates, by when each began, and
// likewise keeps every row as it is.

import { Dexie, liveQuery, type EntityTable } from 'dexie'
import type { Grade } from 'ts-fsrs'
import type { Loop } from '../analysis/loop.ts'
import type { BeatGrid } from '../analysis/tempo.ts'
import { parseTake, type Take } from '../analysis/take.ts'
import type { Key } from '../music/harmony.ts'
import type { Item, ReviewLog } from '../practice/items.ts'
import type { UserSound } from '../audio/presets/user.ts'
import type { MyLick } from '../grooves/mine.ts'
import type { Play } from '../practice/plays.ts'
import type { BackupData, Dump } from './backup.ts'

interface SettingRow {
  key: string
  value: unknown
}

/**
 * What a song's view would lose on a reload, never its audio: stored under `songId`, so the same
 * file loaded again gets them back.
 */
export interface SongMemory {
  id: string
  /** The key the user confirmed, or null. */
  key: Key | null
  /** The beat grid in use, the user's corrections included. */
  grid: BeatGrid | null
  loop: Loop | null
  /** The chord chart as typed. */
  chart: string
}

/**
 * A song's memory key: its file's name and length in bytes.
 * shortcut: two files with one name and length (two WAV bounces of one length) share a memory;
 * add the file's lastModified if that bites.
 */
export const songId = (name: string, size: number) => `${name}:${size}`

/** A saved take with its key. */
export type StoredTake = Take & { id: number }

const db = new Dexie('keyflow') as Dexie & {
  settings: EntityTable<SettingRow, 'key'>
  takes: EntityTable<StoredTake, 'id'>
  items: EntityTable<Item, 'id'>
  reviewLogs: EntityTable<ReviewLog, 'id'>
  songs: EntityTable<SongMemory, 'id'>
  sounds: EntityTable<UserSound, 'id'>
  licks: EntityTable<MyLick, 'id'>
  plays: EntityTable<Play, 'at'>
}
db.version(1).stores({ settings: 'key' })
db.version(2).stores({ settings: 'key', takes: '++id' })
db.version(3).stores({
  settings: 'key',
  takes: '++id',
  items: 'id, card.dueAt',
  reviewLogs: '++id, item, at',
})
db.version(4).stores({
  settings: 'key',
  takes: '++id',
  items: 'id, card.dueAt',
  reviewLogs: '++id, item, at',
  songs: 'id',
})
db.version(5).stores({
  settings: 'key',
  takes: '++id',
  items: 'id, card.dueAt',
  reviewLogs: '++id, item, at',
  songs: 'id',
  sounds: 'id',
})
db.version(6).stores({
  settings: 'key',
  takes: '++id',
  items: 'id, card.dueAt',
  reviewLogs: '++id, item, at',
  songs: 'id',
  sounds: 'id',
  licks: 'id',
})
db.version(7).stores({
  settings: 'key',
  takes: '++id',
  items: 'id, card.dueAt',
  reviewLogs: '++id, item, at',
  songs: 'id',
  sounds: 'id',
  licks: 'id',
  plays: 'at',
})

/** Every stored setting as one object, unchecked: pass it to parseSettings. */
export async function loadSettings(): Promise<Record<string, unknown>> {
  const rows = await db.settings.toArray()
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

/** Writes the changed settings' rows and deletes the ones back at their default, together. */
export async function saveSettings(put: SettingRow[], remove: string[]): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    await db.settings.bulkPut(put)
    await db.settings.bulkDelete(remove)
  })
}

/** Saves a take; resolves to its id. */
export async function saveTake(take: Take): Promise<number> {
  return db.takes.add(take as StoredTake)
}

/** Deletes one take (P2-T31); an id that isn't stored is a no-op. */
export async function deleteTake(id: number): Promise<void> {
  await db.takes.delete(id)
}

/**
 * Every take, the newest first, checked by parseTake (one that can't be read is left out).
 * shortcut: each comes with its notes. 200 takes of 500 events read in about 60 ms and 1,000 in
 * 0.3 s (P13-T11, both browsers); read the notes as one is chosen once the start feels it.
 */
export async function loadTakes(): Promise<StoredTake[]> {
  const rows = await db.takes.reverse().toArray()
  return rows.flatMap((row) => {
    const take = parseTake(row)
    return take ? [{ ...take, id: row.id }] : []
  })
}

/**
 * Every item, as stored.
 * shortcut: rows aren't checked (only this app writes them, and the scheduler rejects a bad
 * card on review); check them here like parseTake if anything else ever writes items.
 */
export async function loadItems(): Promise<Item[]> {
  return db.items.toArray()
}

export async function loadItem(id: string): Promise<Item | undefined> {
  return db.items.get(id)
}

/** Adds or replaces items (new or newly unlocked ones). */
export async function putItems(items: Item[]): Promise<void> {
  await db.items.bulkPut(items)
}

/**
 * Reads an item, reviews it with `next` (synchronous, so the transaction stays open) and saves
 * the item and the attempt's log, all in one transaction, so two overlapping reviews of one item
 * can't lose one. Resolves to the saved item.
 */
export async function saveReview(
  id: string,
  next: (stored: Item | undefined) => { item: Item; log: ReviewLog },
): Promise<Item> {
  return db.transaction('rw', db.items, db.reviewLogs, async () => {
    const { item, log } = next(await db.items.get(id))
    await db.items.put(item)
    await db.reviewLogs.add(log)
    return item
  })
}

/** Adds one log with no card change: a repeat in the same session (P11-T2). */
export async function addReviewLog(log: ReviewLog): Promise<void> {
  await db.reviewLogs.add(log)
}

/** An item's logged attempts, oldest first. */
export async function loadReviewLogs(item: string): Promise<ReviewLog[]> {
  return db.reviewLogs.where('item').equals(item).sortBy('at')
}

/**
 * The logged attempts at every item whose ID starts with `prefix`, oldest first (P4-T3's phrase
 * lengths). shortcut: all of them, one a day for years is still small; cap it if it ever isn't.
 */
export async function loadReviewLogsFrom(prefix: string): Promise<ReviewLog[]> {
  // a repeat (P11-T2) is practice: a phrase's length moves on rated tries only
  return db.reviewLogs
    .where('item')
    .startsWith(prefix)
    .filter((l) => !l.repeat)
    .sortBy('at')
}

/** Every log of these items, however old, a Today block's repeats included (P13-T10). */
export const loadReviewLogsOf = (items: readonly string[]): Promise<ReviewLog[]> =>
  db.reviewLogs.where('item').anyOf(items).toArray()

/** Every rated attempt logged since `since`, any item (P7-T2's plan for today): no repeats. */
export async function loadReviewLogsSince(since: Date): Promise<ReviewLog[]> {
  return db.reviewLogs
    .where('at')
    .aboveOrEqual(since)
    .filter((l) => !l.repeat)
    .toArray()
}

/**
 * Calls `onChange` with every item and the time of each attempt since `since`, now and after
 * any write to either table (Dexie's liveQuery), until the returned function is called.
 */
export function watchProgress(
  since: Date,
  onChange: (p: { items: Item[]; times: Date[] }) => void,
): () => void {
  const sub = liveQuery(async () => ({
    items: await db.items.toArray(),
    times: (await db.reviewLogs.where('at').aboveOrEqual(since).keys()) as Date[],
  })).subscribe({ next: onChange, error: () => {} }) // a failed read leaves the view as it was
  return () => sub.unsubscribe()
}

/** The ratings of the latest `n` attempts at any item, oldest first (P2-T6's success rate). */
export async function loadRecentRatings(n: number): Promise<Grade[]> {
  // ear items (P4-T4), soloing exercises (P4-T2), licks (P6-T4) and sound matches (P6-T7) are
  // left out: they pace the drills' new items, the ear track opens its own and the rest are opt-in;
  // so are a session's repeats (P11-T2), which only the first try rates
  const logs = await db.reviewLogs
    .orderBy('at')
    .reverse()
    .filter((l) => !l.repeat && !/^(ear|solo|lick|sound):/.test(l.item))
    .limit(n)
    .toArray()
  return logs.reverse().map((l) => l.rating)
}

/**
 * A song's stored memory, or undefined.
 * Rows aren't checked here: the app writes them, and an import checks them (parseSongMemory).
 */
export async function loadSongMemory(id: string): Promise<SongMemory | undefined> {
  return db.songs.get(id)
}

/** Stores a song's memory, replacing what was stored under its id. */
export async function saveSongMemory(row: SongMemory): Promise<void> {
  await db.songs.put(row)
}

/**
 * Your saved sounds, oldest first.
 * Rows aren't checked here: the app writes them, and an import checks them (parseUserSound).
 */
export async function loadSounds(): Promise<UserSound[]> {
  return (await db.sounds.toArray()).sort((a, b) => +a.savedAt - +b.savedAt)
}

/** Saves a sound, replacing the one stored under its id. */
export async function saveSound(sound: UserSound): Promise<void> {
  await db.sounds.put(sound)
}

export async function deleteSound(id: string): Promise<void> {
  await db.sounds.delete(id)
}

/** Your licks, oldest first, as stored (the store checks each with parseMyLick). */
export async function loadLicks(): Promise<unknown[]> {
  return db.licks.toArray()
}

export async function saveLick(lick: MyLick): Promise<void> {
  await db.licks.put(lick)
}

/** A lick goes; its `lick:` items stay, as a deleted take's ratings do (never shown again). */
export async function deleteLick(id: string): Promise<void> {
  await db.licks.delete(id)
}

/** Saves a stretch of ungraded play, replacing what was saved of it so far. */
export async function savePlay(play: Play): Promise<void> {
  await db.plays.put(play)
}

/** The database version this app declares, which a backup file is checked against (P2-T8). */
export const DB_VERSION = db.verno

/** Every row of every table, as stored (backup.ts checks them). Takes are all of them. */
export async function dumpAll(): Promise<Dump> {
  return db.transaction(
    'r',
    [db.settings, db.takes, db.items, db.reviewLogs, db.songs, db.sounds, db.licks, db.plays],
    async () => {
      // all asked for at once: read one after another, the transaction once closed between two of
      // them (Firefox, under a full e2e run's load)
      const [settings, takes, items, reviewLogs, songs, sounds, licks, plays] = await Promise.all([
        loadSettings(),
        db.takes.toArray(),
        db.items.toArray(),
        db.reviewLogs.toArray(),
        db.songs.toArray(),
        db.sounds.toArray(),
        db.licks.toArray(),
        db.plays.toArray(),
      ])
      return { settings, takes, items, reviewLogs, songs, sounds, licks, plays }
    },
  )
}

/**
 * Replaces all user data with a checked backup, in one transaction: if any write fails, the
 * transaction aborts and the data is left as it was. A file without songs, sounds, licks or
 * plays leaves those be.
 */
export async function replaceAll(data: BackupData): Promise<void> {
  const tables = [
    db.settings,
    db.takes,
    db.items,
    db.reviewLogs,
    db.songs,
    db.sounds,
    db.licks,
    db.plays,
  ]
  const kept = new Set<string>([
    ...(data.songs ? [] : [db.songs.name]),
    ...(data.sounds ? [] : [db.sounds.name]),
    ...(data.licks ? [] : [db.licks.name]),
    ...(data.plays ? [] : [db.plays.name]),
  ])
  await db.transaction('rw', tables, async () => {
    for (const table of tables) if (!kept.has(table.name)) await table.clear()
    await db.settings.bulkAdd(Object.entries(data.settings).map(([key, value]) => ({ key, value })))
    await db.takes.bulkAdd(data.takes as StoredTake[])
    await db.items.bulkAdd(data.items)
    await db.reviewLogs.bulkAdd(data.reviewLogs)
    if (data.songs) await db.songs.bulkAdd(data.songs)
    if (data.sounds) await db.sounds.bulkAdd(data.sounds)
    if (data.licks) await db.licks.bulkAdd(data.licks)
    if (data.plays) await db.plays.bulkAdd(data.plays)
  })
}

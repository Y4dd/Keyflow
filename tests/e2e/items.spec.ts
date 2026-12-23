import { expect, test, type Page } from '@playwright/test'

// Items (P2-T1): a rated attempt schedules the item's FSRS card, and the card and its log are
// in IndexedDB after a reload; the upgrades to database versions 3 to 6 keep every row. The
// scheduling itself is unit-tested (src/practice/items.test.ts).

interface StoredItem {
  id: string
  card: { reps: number; dueAt: Date; stability: number }
  created: Date
  unlocked: Date | null
}
interface DevApi {
  items: {
    record(id: string, rating: number, attempt: object, now?: number): Promise<StoredItem>
    get(id: string): Promise<StoredItem | undefined>
    logs(id: string): Promise<Record<string, unknown>[]>
  }
}
type DevWindow = Window & { __keyflow?: DevApi }

async function open(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const NOW = Date.parse('2026-11-27T10:00:00Z')
const GOOD = 3 // ts-fsrs Rating.Good

test('a rated attempt schedules the item and survives a reload', async ({ page }) => {
  await open(page)
  const recorded = await page.evaluate(
    ([now, good]) =>
      (window as DevWindow).__keyflow!.items.record(
        'chord:E:min:root',
        good,
        { ms: 2100, hintLevel: 1, wrongNotes: 2 },
        now,
      ),
    [NOW, GOOD] as const,
  )
  expect(recorded.card.reps).toBe(1)
  expect(recorded.card.dueAt.getTime()).toBeGreaterThan(NOW)

  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const { item, logs } = await page.evaluate(async () => {
    const api = (window as DevWindow).__keyflow!.items
    return { item: await api.get('chord:E:min:root'), logs: await api.logs('chord:E:min:root') }
  })
  expect(item).toEqual(recorded)
  expect(item!.created.getTime()).toBe(NOW)
  expect(item!.unlocked!.getTime()).toBe(NOW)
  expect(logs).toHaveLength(1)
  expect(logs[0]).toMatchObject({
    item: 'chord:E:min:root',
    rating: GOOD,
    ms: 2100,
    hintLevel: 1,
    wrongNotes: 2,
  })

  // a second attempt reschedules from the stored card
  const again = await page.evaluate(
    ([now, good]) =>
      (window as DevWindow).__keyflow!.items.record(
        'chord:E:min:root',
        good,
        { ms: 1500, hintLevel: 0, wrongNotes: 0 },
        now,
      ),
    [recorded.card.dueAt.getTime() + 86_400_000, GOOD] as const,
  )
  expect(again.card.reps).toBe(2)
  expect(again.card.stability).toBeGreaterThan(recorded.card.stability)
})

test('the database upgrade to version 3 keeps settings and takes', async ({ page }) => {
  await open(page)
  // Replace the database with a version 2 one (Dexie's version 2 is IndexedDB version 20), as
  // a visit before P2-T1 left it, holding one setting and one take.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const del = indexedDB.deleteDatabase('keyflow') // Dexie closes on versionchange
        del.onerror = () => reject(del.error)
        del.onsuccess = () => {
          const req = indexedDB.open('keyflow', 20)
          req.onupgradeneeded = () => {
            req.result.createObjectStore('settings', { keyPath: 'key' })
            req.result.createObjectStore('takes', { keyPath: 'id', autoIncrement: true })
          }
          req.onerror = () => reject(req.error)
          req.onsuccess = () => {
            const tx = req.result.transaction(['settings', 'takes'], 'readwrite')
            tx.objectStore('settings').put({ key: 'keyLetters', value: false })
            tx.objectStore('takes').put({ events: [], lengthMs: 1000 })
            tx.oncomplete = () => {
              req.result.close()
              resolve()
            }
            tx.onerror = () => reject(tx.error)
          }
        }
      }),
  )
  await page.reload()
  await page.getByRole('link', { name: 'Setup', exact: true }).click()
  await expect(page.getByLabel('Computer-key letters without a keyboard')).not.toBeChecked()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  expect(
    await page.evaluate(() => (window as DevWindow).__keyflow!.items.get('geo:F#')),
  ).toBeUndefined()
  const stored = await page.evaluate(
    () =>
      new Promise<{ version: number; stores: string[]; takes: number }>((resolve, reject) => {
        const req = indexedDB.open('keyflow')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const db = req.result
          const count = db.transaction('takes').objectStore('takes').count()
          count.onsuccess = () => {
            resolve({
              version: db.version,
              stores: [...db.objectStoreNames],
              takes: count.result,
            })
            db.close()
          }
          count.onerror = () => reject(count.error)
        }
      }),
  )
  expect(stored).toEqual({
    version: 70,
    stores: ['items', 'licks', 'plays', 'reviewLogs', 'settings', 'songs', 'sounds', 'takes'],
    takes: 1,
  })
})

// Version 4 (the backlog's song memory) only adds `songs`, version 5 (P6-T2) only `sounds`,
// version 6 (P6-T5) only `licks` and version 7 (P13-T5) only `plays`: a database a version older
// (IndexedDB version 30 to 60), as a visit before it left one, holding a row in every table, comes
// through with every row as it was. The item and its log are the app's
// own, written through it first; the other rows are written by hand, as the version 3 test's are.
const V3_STORES = ['items', 'reviewLogs', 'settings', 'takes'] as const
const UPGRADES = [
  { to: 4, from: 30, stores: V3_STORES, added: 'songs' },
  { to: 5, from: 40, stores: [...V3_STORES, 'songs'], added: 'sounds' },
  { to: 6, from: 50, stores: [...V3_STORES, 'songs', 'sounds'], added: 'licks' },
  { to: 7, from: 60, stores: [...V3_STORES, 'songs', 'sounds', 'licks'], added: 'plays' },
] as const
type Rows = Record<string, unknown[]>

const readAll = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ version: number; stores: string[]; rows: Rows }>((resolve, reject) => {
        const req = indexedDB.open('keyflow')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const db = req.result
          const stores = [...db.objectStoreNames]
          const tx = db.transaction(stores)
          const rows: Rows = {}
          for (const name of stores) {
            const all = tx.objectStore(name).getAll()
            all.onsuccess = () => (rows[name] = all.result)
          }
          tx.oncomplete = () => {
            db.close()
            resolve({ version: db.version, stores, rows })
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
  )

for (const { to, from, stores, added } of UPGRADES)
  test(`the database upgrade to version ${to} keeps every row`, async ({ page }) => {
    await open(page)
    await page.evaluate(
      ([now, good]) =>
        (window as DevWindow).__keyflow!.items.record(
          'chord:E:min:root',
          good,
          { ms: 2100, hintLevel: 1, wrongNotes: 2 },
          now,
        ),
      [NOW, GOOD] as const,
    )
    const before = (await readAll(page)).rows
    expect(before.items).toHaveLength(1)
    expect(before.reviewLogs).toHaveLength(1)
    // a setting and a take beside them
    before.settings = [{ key: 'keyLetters', value: false }]
    before.takes = [{ id: 1, events: [], lengthMs: 1000 }]
    before.songs = [{ id: 'song-hash', key: { tonic: 0, mode: 'minor' } }]
    before.sounds = [{ id: 'snd-1', name: 'Night Drive', knobs: {} }]
    before.licks = [{ id: 'mine-1', name: 'Bar two climb', notes: [] }]

    // the same rows in the older database, with its tables and indexes
    await page.evaluate(
      ([rows, names, version]) =>
        new Promise<void>((resolve, reject) => {
          const del = indexedDB.deleteDatabase('keyflow') // Dexie closes on versionchange
          del.onerror = () => reject(del.error)
          del.onsuccess = () => {
            const req = indexedDB.open('keyflow', version)
            req.onupgradeneeded = () => {
              const db = req.result
              db.createObjectStore('settings', { keyPath: 'key' })
              db.createObjectStore('takes', { keyPath: 'id', autoIncrement: true })
              db.createObjectStore('items', { keyPath: 'id' }).createIndex(
                'card.dueAt',
                'card.dueAt',
              )
              const logs = db.createObjectStore('reviewLogs', {
                keyPath: 'id',
                autoIncrement: true,
              })
              logs.createIndex('item', 'item')
              logs.createIndex('at', 'at')
              if (names.includes('songs')) db.createObjectStore('songs', { keyPath: 'id' })
              if (names.includes('sounds')) db.createObjectStore('sounds', { keyPath: 'id' })
              if (names.includes('licks')) db.createObjectStore('licks', { keyPath: 'id' })
            }
            req.onerror = () => reject(req.error)
            req.onsuccess = () => {
              const tx = req.result.transaction([...names], 'readwrite')
              for (const name of names) for (const row of rows[name]!) tx.objectStore(name).put(row)
              tx.oncomplete = () => {
                req.result.close()
                resolve()
              }
              tx.onerror = () => reject(tx.error)
            }
          }
        }),
      [before, stores as readonly string[], from] as const,
    )
    await page.reload()
    await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
    // the app reads them back through the upgrade
    expect(
      (await page.evaluate(() => (window as DevWindow).__keyflow!.items.get('chord:E:min:root')))!
        .card.reps,
    ).toBe(1)
    const after = await readAll(page)
    expect(after.version).toBe(70)
    expect(after.stores).toEqual([
      'items',
      'licks',
      'plays',
      'reviewLogs',
      'settings',
      'songs',
      'sounds',
      'takes',
    ])
    for (const name of stores) expect(after.rows[name], name).toEqual(before[name])
    expect(after.rows[added]).toEqual([])
  })

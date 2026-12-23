import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

// Data export and import (P2-T8): export → wipe → import brings back every table, songs' memory
// saved sounds (P6-T2), licks (P6-T5) and ungraded play (P13-T5) included, and a file that can't be
// imported leaves the data as it was. The checks on each row are unit-tested
// (src/storage/backup.test.ts).

interface Dump {
  settings: Record<string, unknown>
  takes: Record<string, unknown>[]
  items: Record<string, unknown>[]
  reviewLogs: Record<string, unknown>[]
  songs: Record<string, unknown>[]
  sounds: Record<string, unknown>[]
  licks: Record<string, unknown>[]
  plays: Record<string, unknown>[]
}
interface DevApi {
  dump(): Promise<Dump>
  flushSettings(): Promise<void>
  items: {
    record(id: string, rating: number, attempt: object, now?: number): Promise<{ id: string }>
  }
}
type DevWindow = Window & { __keyflow?: DevApi }

const ready = (page: Page) =>
  page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
// audioStarted is left out: the app saves it whenever sound starts, which an Export click does,
// at a moment that varies (later than the export under load in Firefox).
const dump = async (page: Page): Promise<Dump> => {
  const d = await page.evaluate(() => (window as DevWindow).__keyflow!.dump())
  const { audioStarted: _, ...settings } = d.settings
  return { ...d, settings }
}
// Takes and logs get new ids on import; a saved sound's knobs come back whole (checked apart).
const withoutIds = (d: Dump) => ({
  ...d,
  sounds: d.sounds.map((s) => ({ ...s, knobs: undefined })),
  takes: d.takes.map((t) => ({ ...t, id: undefined })),
  reviewLogs: d.reviewLogs.map((l) => ({ ...l, id: undefined })),
})

const NOW = Date.parse('2026-11-27T10:00:00Z')
const SONG = {
  id: 'groove.wav:1234',
  key: { tonic: 5, mode: 'major' },
  grid: { bpm: 96, offset: 0.39 },
  loop: { start: 2, end: 6.5 },
  chart: '| F | ii7 V7 |',
}
const SOUND = {
  id: 'b7d1c3e0-0000-4000-8000-000000000001',
  name: 'Slow Lantern',
  knobs: { cutoff: 900, filterEnv: 0.6, wobble: 0.4, drive: 0.7, sub: 0.5, subPath: 1 },
  savedAt: new Date(NOW),
}
const LICK = {
  id: 'mine-mj4x2k0',
  name: 'Bar two climb',
  mode: 'minor',
  scale: 'minor pentatonic',
  over: [{ rn: 'i7', beats: 4 }],
  tags: [],
  notes: [
    { step: 0, length: 2, semis: 7 },
    { step: 4, length: 4, semis: 10 },
  ],
  createdAt: NOW,
}

const PLAY = {
  at: NOW,
  view: 'jam',
  groove: 'electro-funk-vamp',
  what: null,
  seconds: 1260,
  dark: true,
}

async function seed(page: Page) {
  await page.getByLabel('Computer-key letters without a keyboard').uncheck()
  await page.evaluate(
    async ([now, song, sound, lick, play]) => {
      const api = (window as DevWindow).__keyflow!
      await api.flushSettings()
      await api.items.record('chord:E:min:root', 3, { ms: 2100, hintLevel: 1, wrongNotes: 2 }, now)
      await api.items.record('geo:F#', 1, { ms: null, hintLevel: 3, wrongNotes: 4 }, now)
      // a take and a song's memory, written straight to their stores as the app would save them
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('keyflow')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const tx = req.result.transaction(
            ['takes', 'songs', 'sounds', 'licks', 'plays'],
            'readwrite',
          )
          tx.objectStore('songs').put(song)
          tx.objectStore('sounds').put(sound)
          tx.objectStore('licks').put(lick)
          tx.objectStore('plays').put(play)
          tx.objectStore('takes').add({
            format: 1,
            createdAt: now,
            grooveId: 'electro-funk-vamp',
            tonic: 9,
            bpm: 104,
            scale: 'minor pentatonic',
            countIn: true,
            lengthMs: 2000,
            exercise: 'space', // P13-T11
            events: [
              { kind: 'noteOn', note: 64, velocity: 0.6, at: 100 },
              { kind: 'noteOff', note: 64, at: 400 },
            ],
            offsetMs: null,
            offsetLeadMs: null,
            leadMs: null,
          })
          tx.oncomplete = () => {
            req.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      })
    },
    [NOW, SONG, SOUND, LICK, PLAY] as const,
  )
}

const wipe = async (page: Page) => {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const del = indexedDB.deleteDatabase('keyflow') // Dexie closes on versionchange
        del.onsuccess = () => resolve()
        del.onerror = () => reject(del.error)
      }),
  )
  await page.reload()
  await ready(page)
}

async function exportFile(page: Page): Promise<string> {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^keyflow-backup-\d{4}-\d{2}-\d{2}\.json$/)
  return readFile((await file.path())!, 'utf8')
}

async function importFile(page: Page, json: string) {
  await page
    .getByLabel('Backup file to import')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(json) })
}

test('export, wipe and import bring every table back', async ({ page }) => {
  await page.goto('/#/setup')
  await ready(page)
  await seed(page)
  const json = await exportFile(page)
  expect(JSON.parse(json)).toMatchObject({ app: 'keyflow', version: 7 })
  // after the export: its click starts sound, and the export saves that setting first
  const before = await dump(page)
  expect(before.items).toHaveLength(2)
  expect(before.reviewLogs).toHaveLength(2)
  expect(before.takes).toHaveLength(1)
  expect(before.settings).toMatchObject({ keyLetters: false })
  expect(before.songs).toEqual([SONG])
  expect(JSON.parse(json).songs).toEqual([SONG]) // metadata only, as stored
  expect(before.sounds).toEqual([SOUND])
  expect(before.licks).toEqual([LICK])
  expect(before.plays).toEqual([PLAY])

  // wipe: a fresh database, as in a new browser
  await wipe(page)
  await expect(page.getByLabel('Computer-key letters without a keyboard')).toBeChecked()
  expect(await dump(page)).toEqual({
    settings: {},
    takes: [],
    items: [],
    reviewLogs: [],
    songs: [],
    sounds: [],
    licks: [],
    plays: [],
  })

  page.once('dialog', (d) => void d.accept())
  const reloaded = page.waitForEvent('load')
  await page.setViewportSize({ width: 1093, height: 614 }) // 125% zoom: the card wraps below
  await importFile(page, json)
  await reloaded
  await ready(page)
  await expect(page.getByText('Backup imported')).toBeInViewport()
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(page.getByLabel('Computer-key letters without a keyboard')).not.toBeChecked()
  await expect(page.getByTestId('data').getByRole('status')).toHaveText('Backup imported')
  const after = await dump(page)
  expect(withoutIds(after)).toEqual(withoutIds(before))
  expect(after.sounds[0]!.knobs).toMatchObject(SOUND.knobs)
  await page.getByRole('link', { name: 'Jam', exact: true }).click() // the takes are in Jam
  await expect(
    page.getByRole('combobox', { name: 'Take', exact: true }).locator('option'),
  ).toHaveCount(1)
  // said once: not again on the next visit to Setup, nor after a reload there
  await page.getByRole('link', { name: 'Setup', exact: true }).click()
  await expect(page.getByTestId('data')).toBeVisible()
  await expect(page.getByText('Backup imported')).toHaveCount(0)
  await page.reload()
  await ready(page)
  await expect(page.getByTestId('data')).toBeVisible()
  await expect(page.getByText('Backup imported')).toHaveCount(0)

  // an imported card still schedules
  await page.evaluate(
    (now) =>
      (window as DevWindow).__keyflow!.items.record(
        'chord:E:min:root',
        3,
        { ms: 1500, hintLevel: 0, wrongNotes: 0 },
        now,
      ),
    NOW + 5 * 86_400_000,
  )
})

test('a file that can’t be imported leaves the data as it was', async ({ page }) => {
  await page.goto('/#/setup')
  await ready(page)
  await seed(page)
  const good = JSON.parse(await exportFile(page)) as Record<string, unknown>
  const before = await dump(page)
  const status = page.getByTestId('data').getByRole('status')

  await importFile(page, 'not json')
  await expect(status).toContainText('isn’t a Keyflow backup')
  await importFile(page, JSON.stringify({ ...good, version: 99 }))
  await expect(status).toContainText('newer Keyflow')
  const damaged = { ...good, takes: [], items: [...(good.items as object[]), { id: 'geo:F#' }] }
  await importFile(page, JSON.stringify(damaged))
  await expect(status).toContainText('nothing was imported')

  // declining the confirmation imports nothing either
  page.once('dialog', (d) => void d.dismiss())
  await importFile(page, JSON.stringify({ ...good, takes: [] }))
  await expect(status).toHaveCount(0)
  await expect(page.getByText('Backup imported')).toHaveCount(0)
  expect(await dump(page)).toEqual(before)
})

// A file from before backups held songs (version 3, or version 4's first exports) or saved sounds
// (before version 5) still imports, and leaves each song's stored key and chords, and the saved
// sounds, as they are.
// The same goes for licks (before version 6) and ungraded play (before version 7).
test('a file without songs or sounds keeps them here; one with them replaces them', async ({
  page,
}) => {
  await page.goto('/#/setup')
  await ready(page)
  await seed(page)
  const file = JSON.parse(await exportFile(page)) as Record<string, unknown>
  const before = await dump(page)
  for (const version of [3, 4]) {
    const old: Record<string, unknown> = { ...file, version, takes: [] }
    delete old.songs
    delete old.sounds
    delete old.licks
    delete old.plays
    page.once('dialog', (d) => {
      expect(d.message()).toContain('Each song’s key and chords stay as they are.')
      expect(d.message()).toContain('Your saved sounds stay as they are.')
      expect(d.message()).toContain('Your licks stay as they are.')
      void d.accept()
    })
    const reloaded = page.waitForEvent('load')
    await importFile(page, JSON.stringify(old))
    await reloaded
    await ready(page)
    const after = await dump(page)
    expect(after.takes).toEqual([])
    expect(after.songs).toEqual(before.songs)
    expect(after.sounds).toEqual(before.sounds)
    expect(after.licks).toEqual(before.licks)
    expect(after.plays).toEqual(before.plays)
  }
  // a file with them replaces the ones here, even with none
  page.once('dialog', (d) => void d.accept())
  const reloaded = page.waitForEvent('load')
  await importFile(page, JSON.stringify({ ...file, songs: [], sounds: [], licks: [], plays: [] }))
  await reloaded
  await ready(page)
  expect((await dump(page)).songs).toEqual([])
  expect((await dump(page)).sounds).toEqual([])
  expect((await dump(page)).licks).toEqual([])
  expect((await dump(page)).plays).toEqual([])
})

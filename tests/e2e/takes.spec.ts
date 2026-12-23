import { readFile } from 'node:fs/promises'
import tonejsMidi from '@tonejs/midi'
import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

// Takes (P1-T7): record over the groove through the simulated source, save to IndexedDB,
// replay (the replayed events must equal the recorded ones), export as .mid, and the database
// upgrade from version 1 keeps the settings. The take logic itself is unit-tested
// (src/analysis/take.test.ts). Browsers are muted.

const { Midi } = tonejsMidi // CommonJS: no named exports under Node

type SimEvent = Record<string, unknown> & { kind: string; at?: number }
type Heard = Record<string, unknown> & { kind: string; time: number }
interface DevApi {
  inject(events: SimEvent[]): Promise<void>
  subscribe(listener: (e: Heard) => void): () => void
  audio: {
    heldCount(): number
    expression(): { sustain: boolean; bend: number } | null
  }
  groove: { ticks(): number | null }
}
type DevWindow = Window & { __keyflow?: DevApi; __heard?: Heard[] }

// Opened without a pointer: a click on the page would start sound (attachAudioUnlock).
const openTakes = (page: Page) =>
  page
    .getByRole('radio', { name: 'Takes', exact: true })
    .evaluate((r) => (r as HTMLElement).click())
// Scale, Help on the keys, Loop and Count-in sit behind Groove options (P2-T17). Opened without a
// pointer: a click on the page would start sound (attachAudioUnlock); a later press elsewhere closes it.
const options = (page: Page) =>
  page.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))

// The take list is a select (P2-T18).
const takeOptions = (page: Page) =>
  page.getByRole('combobox', { name: 'Take', exact: true }).locator('option')

async function open(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await openTakes(page) // Jam's Takes panel (P2-T17)
}

async function startSound(page: Page) {
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
}

/** The takes table as stored, oldest first. */
const storedTakes = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<
        { events: (SimEvent & { at: number })[]; lengthMs: number; leadMs: number | null }[]
      >((resolve, reject) => {
        const req = indexedDB.open('keyflow')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const all = req.result.transaction('takes').objectStore('takes').getAll()
          all.onsuccess = () => {
            req.result.close()
            resolve(all.result)
          }
          all.onerror = () => reject(all.error)
        }
      }),
  )

const PLAYED: SimEvent[] = [
  { kind: 'noteOn', note: 62, velocity: 0.8, at: 0 },
  { kind: 'pedal', down: true, at: 120 },
  { kind: 'noteOn', note: 65, velocity: 0.45, at: 250 },
  { kind: 'noteOff', note: 62, at: 300 },
  { kind: 'bend', semitones: 2, at: 400 },
  { kind: 'bend', semitones: 0, at: 600 },
  { kind: 'noteOff', note: 65, at: 700 },
  { kind: 'pedal', down: false, at: 750 },
  { kind: 'noteOn', note: 69, velocity: 1, at: 800 },
  { kind: 'noteOff', note: 69, at: 1000 },
]

const strip = ({ at: _at, time: _time, source: _source, ...rest }: Record<string, unknown>) => rest

async function recordTake(page: Page, played = PLAYED, takes = 1) {
  const groove = page.getByTestId('groove')
  await options(page)
  await groove.getByLabel('Count-in', { exact: true }).uncheck() // one bar less to wait for
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  // A take keeps one groove, key and tempo.
  await expect(groove.getByRole('combobox', { name: 'Groove' })).toBeDisabled()
  await expect(groove.getByRole('combobox', { name: /^Key/ })).toBeDisabled()
  // A beat past the transport's start, so no press lands before the downbeat as heard (the
  // origin includes the output latency): those are clamped to 0.
  await page.waitForFunction(() => ((window as DevWindow).__keyflow!.groove.ticks() ?? -1) > 192)
  await page.evaluate((events) => (window as DevWindow).__keyflow!.inject(events), played)
  await groove.getByRole('button', { name: 'Save take' }).click()
  await expect(groove.getByRole('combobox', { name: 'Groove' })).toBeEnabled()
  await expect(takeOptions(page)).toHaveCount(takes)
}

test('a take is saved, and replays over its groove with identical events', async ({ page }) => {
  await open(page)
  await startSound(page)
  await expect(page.getByTestId('takes')).toContainText('No takes yet')
  // Recorded with the Mix panel showing, the saved take brings Takes back (P2-T17).
  await page
    .getByRole('radio', { name: 'Mix', exact: true })
    .evaluate((r) => (r as HTMLElement).click())
  await expect(page.getByTestId('mix')).toBeVisible()
  await recordTake(page)
  await expect(page.getByRole('radio', { name: 'Takes', exact: true })).toBeChecked()

  // P1-T8: its stats (D, F and A in D minor pentatonic) and one suggestion. The strong-beat
  // count depends on when the injection landed, so it's unit-tested (src/analysis/stats.test.ts).
  // Notes and Range left the stats (P2-T25): the roll shows them, and says them.
  const stats = page.getByTestId('take-stats')
  await expect(stats).not.toContainText('Notes')
  await expect(stats).not.toContainText('Range')
  await expect(page.getByTestId('takes').locator('.roll-canvas')).toHaveAccessibleName(
    /^Piano roll: 3 notes, D4 to A4 over /,
  )
  await expect(stats).toContainText('In the scale100%')
  await expect(page.getByTestId('takes').locator('.take-tip').first()).toHaveText(
    /^Play a little longer next time/,
  )

  const [take] = await storedTakes(page)
  expect(take!.events.map(strip)).toEqual(PLAYED.map(strip))
  const gaps = (times: number[]) => times.slice(1).map((t, i) => t - times[i]!)
  // Recorded on the 0.001 ms grid, so the spacing is the injected spacing to within it.
  gaps(take!.events.map((e) => e.at)).forEach((g, i) =>
    expect(g).toBeCloseTo(gaps(PLAYED.map((e) => e.at!))[i]!, 2),
  )

  // Replay: listen to the input bus and compare what it hears with the take.
  await page.evaluate(() => {
    const w = window as DevWindow
    w.__heard = []
    w.__keyflow!.subscribe((e) => w.__heard!.push({ ...e }))
  })
  const takes = page.getByTestId('takes')
  // Its note on replaying is Replay's description now (P2-T25).
  await expect(
    takes.getByRole('button', { name: 'Replay', exact: true }),
  ).toHaveAccessibleDescription(/^Replays over its groove/)
  await takes.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(takes.getByRole('button', { name: 'Stop replay' })).toBeVisible()
  await expect(page.getByTestId('groove').getByRole('combobox', { name: 'Groove' })).toBeDisabled()
  // It ends by itself at the take's length.
  await expect(takes.getByRole('button', { name: 'Replay', exact: true })).toBeVisible({
    timeout: 10_000,
  })
  await expect(page.getByTestId('groove').getByRole('button', { name: 'Play' })).toBeVisible()

  const heard = await page.evaluate(() => (window as DevWindow).__heard!)
  expect(heard.map(strip)).toEqual(take!.events.map(strip))
  expect(heard.every((e) => e.source === 'sim')).toBe(true)
  gaps(heard.map((e) => e.time)).forEach((g, i) =>
    expect(g).toBeCloseTo(gaps(take!.events.map((e) => e.at))[i]!, 6),
  )
  expect(await page.evaluate(() => (window as DevWindow).__keyflow!.audio.heldCount())).toBe(0)

  // Saved: it's still listed after a reload.
  await page.reload()
  await openTakes(page)
  await expect(takeOptions(page)).toHaveCount(1)
})

test('stopping a replay mid-take releases its notes, pedal and bend, and puts Loop back', async ({
  page,
}) => {
  await open(page)
  await startSound(page)
  const groove = page.getByTestId('groove')
  await options(page)
  await groove.getByLabel('Loop', { exact: true }).uncheck()
  // A note, the pedal and a full bend (one scale step), all held for 2 s.
  await recordTake(page, [
    { kind: 'noteOn', note: 64, velocity: 0.7, at: 0 },
    { kind: 'pedal', down: true, at: 50 },
    { kind: 'bend', semitones: 1, at: 100 },
    { kind: 'bend', semitones: 0, at: 2000 },
    { kind: 'pedal', down: false, at: 2000 },
    { kind: 'noteOff', note: 64, at: 2000 },
  ])
  const takes = page.getByTestId('takes')
  const dev = () =>
    page.evaluate(() => {
      const k = (window as DevWindow).__keyflow!
      return { held: k.audio.heldCount(), expression: k.audio.expression()! }
    })
  await takes.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(groove.getByLabel('Loop', { exact: true })).toBeChecked() // so the groove outlasts the take
  await expect
    .poll(dev, { timeout: 5000 })
    .toMatchObject({ expression: { sustain: true, bend: 1 } })
  expect((await dev()).held).toBeGreaterThan(0)

  await takes.getByRole('button', { name: 'Stop replay' }).click()
  await expect(groove.getByRole('combobox', { name: 'Groove' })).toBeEnabled()
  await expect(groove.getByLabel('Loop', { exact: true })).not.toBeChecked()
  expect((await dev()).expression).toMatchObject({ sustain: false, bend: 0 })
  // The groove's notes and yours release one look-ahead out.
  await expect.poll(async () => (await dev()).held).toBe(0)
})

test('notes land at their transport positions, in the count-in and after it', async ({ page }) => {
  await open(page)
  await startSound(page)
  const groove = page.getByTestId('groove')
  await expect(groove.getByLabel('Count-in', { exact: true })).toBeChecked()
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  /** Once the groove passes `ticks`, presses a key; returns the groove ticks as it does. */
  const pressAfter = async (ticks: number, note: number) => {
    await page.waitForFunction(
      (min) => ((window as DevWindow).__keyflow!.groove.ticks() ?? -Infinity) > min,
      ticks,
    )
    return page.evaluate(async (note) => {
      const k = (window as DevWindow).__keyflow!
      const now = k.groove.ticks()!
      await k.inject([
        { kind: 'noteOn', note, at: 0 },
        { kind: 'noteOff', note, at: 50 },
      ])
      return now
    }, note)
  }
  // Three presses in each bar: under load the audio clock's reading is off by a varying amount
  // (Firefox, 24 workers: -59 to 620 ms), so a bar's best gaps stand for it (below).
  const inCountIn = [
    await pressAfter(-500, 60),
    await pressAfter(-350, 60),
    await pressAfter(-200, 60),
  ]
  const inBar2 = [await pressAfter(900, 64), await pressAfter(1050, 64), await pressAfter(1200, 64)] // bar 2 runs 768–1536
  expect(inCountIn[2]).toBeLessThan(0)
  await groove.getByRole('button', { name: 'Save take' }).click()
  await expect(takeOptions(page)).toHaveCount(1)

  const [take] = await storedTakes(page)
  const ons = take!.events.filter((e) => e.kind === 'noteOn')
  // Groove ticks from `at` at 108 BPM, the count-in bar (768 ticks) first.
  const tick = (at: number) => (at / 60_000) * 108 * 192 - 768
  // The take counts from the downbeat as heard (the calibration mapping), which comes after the
  // audio clock's tick 0 by the output latency, so a note lands up to that much earlier than the
  // audio clock's tick: 43 to 66 ms one test at a time here, more under load (Chromium reports it
  // as the clock's lead; Firefox reports none but shows the same gap). An origin missing the
  // look-ahead (about −50 ms) lands under, an origin off by the count-in bar (2.2 s) over.
  const ms = (ticks: number) => (ticks / 192 / 108) * 60_000
  const gaps = (reads: number[], from: number) =>
    reads.map((read, i) => ms(read - tick(ons[from + i]!.at)))
  for (const early of [gaps(inCountIn, 0), gaps(inBar2, 3)]) {
    expect(Math.max(...early)).toBeGreaterThan(-10)
    expect(Math.min(...early)).toBeLessThan(1000) // half a count-in bar
  }
})

test('the roll marks each note under the category the stats count it in', async ({ page }) => {
  // P2-T11: D, F and A are in D minor pentatonic, E♭ isn't. Which notes land on 1 and 3
  // depends on when the injection lands, so the roll's count must equal the stat's, whatever it is.
  await open(page)
  await startSound(page)
  await recordTake(page, [
    ...PLAYED,
    { kind: 'noteOn', note: 63, velocity: 0.7, at: 1100 },
    { kind: 'noteOff', note: 63, at: 1300 },
  ])
  const roll = page.getByTestId('takes').locator('.roll-canvas')
  await expect(roll).toHaveAttribute('data-in-scale', '3')
  await expect(roll).toHaveAttribute('data-out', '1')
  const stats = page.getByTestId('take-stats')
  await expect(stats).toContainText('In the scale75%')
  const strong = await roll.getAttribute('data-strong')
  const chordTones = await roll.getAttribute('data-chord-tones')
  // Chord tones on 1 and 3 (P2-T18): a count, or no number below four notes there.
  await expect(stats.locator('.take-landed dt')).toHaveText('Chord tones on 1 and 3')
  await expect(stats.locator('.take-landed dd')).toHaveText(
    Number(strong) < 4 ? 'Too few notes yet' : `${chordTones} of ${strong} notes`,
  )
  // Pointing at it says what it counts in the tip's place, and redraws the roll with nothing thrown.
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const tip = page.getByTestId('takes').locator('.take-tip:not(.take-why)')
  const why = page.getByTestId('takes').locator('.take-why')
  await expect(why).toBeHidden()
  await stats.locator('.take-landed').focus()
  await expect(why).toBeVisible()
  await expect(tip).toBeHidden()
  await expect(stats.locator('.take-landed')).toHaveAccessibleDescription(
    /^A chord tone is a note of the chord/,
  )
  await stats.locator('div').filter({ hasText: 'In the scale' }).focus()
  await expect(tip).toBeVisible()
  expect(errors).toEqual([])
})

// P2-T25: a one-octave take and one across the whole keyboard (36–96).
const OCTAVE: SimEvent[] = [
  ...PLAYED,
  { kind: 'noteOn', note: 74, velocity: 0.7, at: 1100 },
  { kind: 'noteOff', note: 74, at: 1300 },
]
const WIDE: SimEvent[] = [36, 50, 61, 74, 86, 96].flatMap((note, i) => [
  { kind: 'noteOn', note, velocity: 0.7, at: i * 150 },
  { kind: 'noteOff', note, at: i * 150 + 120 },
])

test('any take fits Jam with nothing scrolled, three stats in a column beside the roll', async ({
  page,
}) => {
  // P2-T25 (P1, P5): the roll squeezes its scale rows to the room the panel leaves, at both sizes
  // and every keyboard height, with Chord tones on 1 and 3 pointed at (its line swaps in for the tip).
  await open(page)
  await startSound(page)
  for (const [i, played] of [OCTAVE, WIDE].entries()) {
    await recordTake(page, played, i + 1)
    await page.getByTestId('take-stats').locator('.take-landed').focus()
    await expect(page.getByTestId('takes').locator('.take-why')).toBeVisible()
    await expectViewFitsEverywhere(page, `with take ${i + 1}`)

    const box = (s: string) => page.locator(s).evaluate((e) => e.getBoundingClientRect().toJSON())
    const [view, stats, roll, line, dock] = await Promise.all(
      ['main.view', '[data-testid=take-stats]', '.roll', '.take-why', '.dock'].map(box),
    )
    expect(roll.top).toBeGreaterThanOrEqual(view.top)
    expect(roll.height).toBeGreaterThan(100)
    expect(stats.left).toBeGreaterThanOrEqual(roll.right)
    expect(line.top).toBeGreaterThanOrEqual(roll.bottom)
    expect(line.bottom).toBeLessThanOrEqual(dock.top)
    // One column of three: In the scale, Chord tones on 1 and 3, Longest rest.
    const lefts = await page
      .getByTestId('take-stats')
      .locator('dt')
      .evaluateAll((dts) => dts.map((d) => d.getBoundingClientRect().left))
    expect(lefts).toHaveLength(3)
    expect(new Set(lefts).size).toBe(1)
  }
})

test('a take is deleted only once confirmed, then the next one shows, and it stays gone', async ({
  page,
}) => {
  // P2-T31 (polish D12).
  await open(page)
  await startSound(page)
  await recordTake(page, PLAYED, 1) // 3 notes
  await recordTake(page, OCTAVE, 2) // 4 notes, newest, so it shows
  const takes = page.getByTestId('takes')
  const roll = takes.locator('.roll-canvas')
  const ask = takes.getByRole('group', { name: 'Delete this take for good?' })
  const del = takes.getByRole('button', { name: 'Delete this take', exact: true })
  await expect(roll).toHaveAccessibleName(/^Piano roll: 4 notes/)

  // Keep keeps it, in the list and in storage.
  await del.click()
  await expect(ask).toBeVisible()
  await expect(takes.getByRole('button', { name: 'Replay', exact: true })).toBeHidden()
  // Keep first, the safe side, then Delete take (D4)
  await expect(ask.getByRole('button')).toHaveText(['Keep', 'Delete take'])
  await expectViewFitsEverywhere(page, 'with the delete question')
  await ask.getByRole('button', { name: 'Keep' }).click()
  await expect(ask).toBeHidden()
  await expect(takeOptions(page)).toHaveCount(2)
  expect(await storedTakes(page)).toHaveLength(2)

  // Storage refusing the delete leaves the take listed, and says so.
  await page.evaluate(() => {
    const w = window as DevWindow & { __idbDelete?: unknown }
    w.__idbDelete = IDBObjectStore.prototype.delete
    IDBObjectStore.prototype.delete = () => {
      throw new DOMException('refused', 'UnknownError')
    }
  })
  await del.click()
  await ask.getByRole('button', { name: 'Delete take', exact: true }).click()
  await expect(takes).toContainText('couldn’t be deleted')
  await expect(takeOptions(page)).toHaveCount(2)
  await page.evaluate(() => {
    const w = window as DevWindow & { __idbDelete?: IDBObjectStore['delete'] }
    IDBObjectStore.prototype.delete = w.__idbDelete!
  })
  expect(await storedTakes(page)).toHaveLength(2)

  // Delete takes the newest one only; the other shows.
  await del.click()
  await ask.getByRole('button', { name: 'Delete take', exact: true }).click()
  await expect(takeOptions(page)).toHaveCount(1)
  await expect(roll).toHaveAccessibleName(/^Piano roll: 3 notes/)
  await expect(takes).not.toContainText('couldn’t be deleted') // the retry's success cleared it
  const left = await storedTakes(page)
  expect(left).toHaveLength(1)
  expect(left[0]!.events.map(strip)).toEqual(PLAYED.map(strip))

  await page.reload()
  await openTakes(page)
  await expect(takeOptions(page)).toHaveCount(1)
  await expect(roll).toHaveAccessibleName(/^Piano roll: 3 notes/)

  // From the keyboard: Enter asks with Keep focused, Escape answers Keep, focus back on Delete.
  await del.focus()
  await page.keyboard.press('Enter')
  await expect(ask.getByRole('button', { name: 'Keep' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(ask).toBeHidden()
  await expect(del).toBeFocused()
  // Enter held through Keep doesn't ask again once focus is back on Delete.
  await page.keyboard.press('Enter')
  await expect(ask.getByRole('button', { name: 'Keep' })).toBeFocused()
  await page.keyboard.down('Enter')
  await expect(del).toBeFocused()
  await page.keyboard.down('Enter') // a repeat
  await page.keyboard.up('Enter')
  await expect(ask).toBeHidden()
  // The last take deleted, the empty state shows, and storage is empty.
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab') // Keep, then Delete take
  await page.keyboard.press('Enter')
  await expect(takes).toContainText('No takes yet')
  expect(await storedTakes(page)).toEqual([])
})

test('a take exports as a MIDI file of the notes played', async ({ page }) => {
  await open(page)
  await startSound(page)
  await recordTake(page)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('takes').getByRole('button', { name: 'Export .mid' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^keyflow-electro-funk-vamp-[\d-]+\.mid$/)
  const midi = new Midi(await readFile((await download.path())!))
  expect(midi.header.tempos[0]?.bpm).toBeCloseTo(108)
  expect(midi.tracks[0]!.notes.map((n) => n.midi)).toEqual([62, 65, 69])
})

test('the database upgrade to version 2 keeps version 1 settings', async ({ page }) => {
  await open(page)
  // Replace the database with a version 1 one (Dexie's version 1 is IndexedDB version 10), as
  // a visit before P1-T7 left it, holding one setting.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const del = indexedDB.deleteDatabase('keyflow') // Dexie closes on versionchange
        del.onerror = () => reject(del.error)
        del.onsuccess = () => {
          const req = indexedDB.open('keyflow', 10)
          req.onupgradeneeded = () => req.result.createObjectStore('settings', { keyPath: 'key' })
          req.onerror = () => reject(req.error)
          req.onsuccess = () => {
            const tx = req.result.transaction('settings', 'readwrite')
            tx.objectStore('settings').put({ key: 'keyLetters', value: false })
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
  await openTakes(page)
  await expect(page.getByTestId('takes')).toContainText('No takes yet')
  expect(await storedTakes(page)).toEqual([])
  await page.getByRole('link', { name: 'Setup', exact: true }).click()
  await expect(page.getByLabel('Computer-key letters without a keyboard')).not.toBeChecked()
})

// Before the first take (the P3-T10 audit: the card was about 70% empty), a dashed frame fills
// the room the roll will take, its one line centred in it.
test('the empty Takes card frames the room the first take will fill', async ({ page }) => {
  await open(page)
  const empty = page.locator('.takes-empty')
  await expect(empty).toContainText('No takes yet.')
  const [frame, card] = await Promise.all([
    empty.boundingBox(),
    page.getByTestId('takes').boundingBox(),
  ])
  expect(frame!.height / card!.height, 'the frame fills most of the card').toBeGreaterThan(0.6)
  expect(await empty.evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe('dashed')
  await expectViewFitsEverywhere(page, 'with no takes')
})

// P13-T11: a take from day 1 is still there on day 10.

/** Writes takes straight to the store, oldest first, as the app saves them. */
const seedTakes = (page: Page, takes: Record<string, unknown>[]) =>
  page.evaluate(
    (rows) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('keyflow')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const tx = req.result.transaction('takes', 'readwrite')
          for (const t of rows) tx.objectStore('takes').add(t)
          tx.oncomplete = () => (req.result.close(), resolve())
          tx.onerror = () => reject(tx.error)
        }
      }),
    takes,
  )

const DAY_1 = new Date(2026, 11, 14, 18, 4) // a Monday
const later = (days: number, min = 0) => DAY_1.getTime() + days * 86_400_000 + min * 60_000
const saved = (createdAt: number, more: Record<string, unknown> = {}) => ({
  format: 1,
  createdAt,
  grooveId: 'electro-funk-vamp',
  tonic: 2,
  bpm: 108,
  scale: 'minor pentatonic',
  countIn: false,
  lengthMs: 20_000,
  events: [
    { kind: 'noteOn', note: 62, velocity: 0.6, at: 100 },
    { kind: 'noteOff', note: 62, at: 300 },
  ],
  offsetMs: null,
  offsetLeadMs: null,
  leadMs: null,
  ...more,
})
const DAY_1_TAKE = saved(DAY_1.getTime(), {
  lengthMs: 1500,
  events: [
    { kind: 'noteOn', note: 64, velocity: 0.6, at: 100 },
    { kind: 'noteOff', note: 64, at: 300 },
    { kind: 'noteOn', note: 67, velocity: 0.6, at: 500 },
    { kind: 'noteOff', note: 67, at: 900 },
  ],
})

for (const [say, day1, runs] of [
  ['which exercise they ran', { exercise: null }, { exercise: 'space' }],
  ['nothing of it, from before P13-T11', {}, {}],
] as const)
  test(`a free take followed by 21 runs that say ${say} is listed, dated, and replays`, async ({
    page,
  }) => {
    await open(page)
    await seedTakes(page, [
      { ...DAY_1_TAKE, ...day1 },
      // the oldest with a time no date holds, as a damaged backup's could be: listed all the same
      ...Array.from({ length: 21 }, (_, i) => saved(i === 0 ? 1e17 : later(7, i), runs)),
    ])
    await page.reload()
    await openTakes(page)
    const takes = page.getByTestId('takes')
    await expect(takeOptions(page)).toHaveCount(22)
    // found by its length; its day and month, in the browser's own words, tell two Mondays apart
    const first = takeOptions(page).filter({ hasText: ' · 0:02 · ' })
    await expect(first).toHaveCount(1)
    const parts = await page.evaluate((t) => {
      const f = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
      return f.formatToParts(t).flatMap((p) => (p.type === 'literal' ? [] : [p.value]))
    }, DAY_1.getTime())
    for (const p of parts) await expect(first).toContainText(p)
    await expect(first).not.toContainText('Space')

    const picker = page.getByRole('combobox', { name: 'Take', exact: true })
    const groups = picker.locator('optgroup')
    if ('exercise' in day1) {
      // the free take leads the list and shows, though 21 runs came after it
      await expect(groups.first()).toHaveAttribute('label', 'Free takes')
      await expect(groups.first().locator('option')).toHaveCount(1)
      await expect(groups.last().locator('option').first()).toContainText(' · 0:20 · Space · ')
      await expect(takes.locator('.roll-canvas')).toHaveAccessibleName(/^Piano roll: 2 notes/)
    } else {
      await expect(groups).toHaveCount(1)
      await expect(groups).toHaveAttribute('label', 'Earlier takes, free or an exercise')
      await picker.selectOption(await first.getAttribute('value'))
    }
    await expect(takes.locator('.roll-canvas')).toHaveAccessibleName(/^Piano roll: 2 notes/)

    await startSound(page)
    await page.evaluate(() => {
      const w = window as DevWindow
      w.__heard = []
      w.__keyflow!.subscribe((e) => w.__heard!.push({ ...e }))
    })
    await takes.getByRole('button', { name: 'Replay', exact: true }).click()
    const heard = () =>
      page.evaluate(() => (window as DevWindow).__heard!.map((e) => `${e.kind} ${e.note}`))
    await expect.poll(heard).toEqual(['noteOn 64', 'noteOff 64', 'noteOn 67', 'noteOff 67'])
    await expect(takes.getByRole('button', { name: 'Replay', exact: true })).toBeVisible()
    await expectViewFitsEverywhere(page, 'with a long take list')
  })

test('the time passes while a take records, the first one too, and is the length it’s listed with', async ({
  page,
}) => {
  await open(page)
  await startSound(page)
  const takes = page.getByTestId('takes')
  const groove = page.getByTestId('groove')
  const time = takes.getByTestId('take-time')
  const seconds = async () => {
    const [m, s] = (await time.textContent())!.split(':').map(Number) as [number, number]
    return m * 60 + s
  }
  for (const n of [1, 2]) {
    await groove.getByRole('button', { name: 'Record', exact: true }).click()
    await expect(takes).not.toContainText('No takes yet')
    const first = await seconds()
    await expect.poll(seconds).toBeGreaterThan(first)
    const then = await seconds()
    await expect.poll(seconds).toBeGreaterThan(then)
    if (n === 1) await expectViewFitsEverywhere(page, 'recording')
    await page.evaluate(() =>
      (window as DevWindow).__keyflow!.inject([
        { kind: 'noteOn', note: 62, velocity: 0.8, at: 0 },
        { kind: 'noteOff', note: 62, at: 50 },
      ]),
    )
    const shown = await seconds()
    await groove.getByRole('button', { name: 'Save take' }).click()
    await expect(time).toHaveCount(0)
    await expect(takeOptions(page)).toHaveCount(n)
    const { lengthMs } = (await storedTakes(page)).at(-1)!
    const s = Math.round(lengthMs / 1000)
    expect(s).toBeGreaterThanOrEqual(shown)
    expect(await takeOptions(page).first().textContent()).toContain(
      ` · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · `,
    )
  }
})

for (const how of ['stops', 'ends', 'plays on into another view'] as const)
  test(`Jam has its groove, key, tempo, scale, count-in and loop back once a replay ${how}`, async ({
    page,
  }) => {
    await open(page)
    // long enough to be playing still when it's stopped, under load too
    const lengthMs = how === 'ends' ? 8000 : 60_000
    await seedTakes(page, [{ ...DAY_1_TAKE, countIn: true, lengthMs, exercise: null }])
    await page.reload()
    await openTakes(page)
    await startSound(page)
    const groove = page.getByTestId('groove')
    await groove.getByRole('combobox', { name: 'Groove' }).selectOption({ label: 'Neo-soul drift' })
    await groove.getByRole('combobox', { name: /^Key/ }).selectOption({ label: 'E minor' })
    await groove.getByRole('slider').fill('70')
    await options(page)
    await groove.getByRole('combobox', { name: 'Scale' }).selectOption({ label: 'Dorian' })
    await groove.getByLabel('Count-in', { exact: true }).uncheck()
    await groove.getByLabel('Loop', { exact: true }).uncheck()
    const settings = async () => ({
      groove: await groove.getByRole('combobox', { name: 'Groove' }).inputValue(),
      key: await groove.getByRole('combobox', { name: /^Key/ }).inputValue(),
      tempo: await groove.locator('.tempo output').textContent(),
      scale: await groove.getByRole('combobox', { name: 'Scale' }).inputValue(),
      countIn: await groove.getByLabel('Count-in', { exact: true }).isChecked(),
      loop: await groove.getByLabel('Loop', { exact: true }).isChecked(),
    })
    const jam = await settings()
    expect(jam).toEqual({
      groove: 'neo-soul-drift',
      key: '4',
      tempo: '70 BPM',
      scale: 'dorian',
      countIn: false,
      loop: false,
    })

    const takes = page.getByTestId('takes')
    await takes.getByRole('button', { name: 'Replay', exact: true }).click()
    await expect(groove.locator('.tempo output')).toHaveText('108 BPM')
    await options(page)
    expect(await settings()).toMatchObject({ groove: 'electro-funk-vamp', key: '2', loop: true })
    if (how === 'stops') await takes.getByRole('button', { name: 'Stop replay' }).click()
    if (how === 'plays on into another view') {
      // Comp's Chords pick stops it, and runs over Jam's groove, not the take's
      await page.evaluate(() => (location.hash = '#/comp'))
      await expect(groove.getByRole('button', { name: 'Stop' })).toBeVisible()
      await page
        .getByRole('combobox', { name: 'Chords', exact: true })
        .selectOption({ label: 'Minor ii–V–i in shells' }) // over a jazz groove, in Jam's key
      await expect(groove.getByRole('button', { name: 'Play' })).toBeVisible()
      await expect(groove.getByRole('combobox', { name: /^Key/ })).toHaveValue('4')
      return
    }
    await expect(takes.getByRole('button', { name: 'Replay', exact: true })).toBeVisible({
      timeout: 15_000,
    })
    await options(page)
    expect(await settings()).toEqual(jam)
  })

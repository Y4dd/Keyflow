import { expect, test, type Page } from '@playwright/test'
import { wavOf } from './wav.ts'

// The playing nothing rates (P13-T5): a stretch over 20 s with notes sounding leaves one row in
// `plays`, and what is rated, replayed or silent leaves none. How plays join into stretches is
// unit-tested (src/practice/plays.test.ts). These run in real time: the groove's clock is the
// audio clock. Browsers are muted.

interface Play {
  at: number
  view: string
  groove: string
  what: string | null
  seconds: number
  dark: boolean
}
interface DevApi {
  inject(events: unknown[], start?: number): Promise<void>
  dump(): Promise<{ plays: Play[] }>
  apply(opens: unknown): Promise<string>
  groove: { runOrigin(): number | null }
  items: { logs(id: string): Promise<unknown[]> }
}
type DevWindow = Window & { __keyflow?: DevApi }

const VAMP = 'electro-funk-vamp'

const plays = (page: Page) =>
  page.evaluate(async () => (await (window as DevWindow).__keyflow!.dump()).plays)

async function open(page: Page, route: string) {
  await page.goto(`/#/${route}`)
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

async function startSound(page: Page) {
  await page.locator('.view').click({ position: { x: 5, y: 5 } }) // any press starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
}

/** Presses the groove's Play or Stop, and waits for it. */
async function press(page: Page, on: boolean) {
  const play = page.getByTestId('groove').locator('.transport-play')
  await play.click()
  await expect(play).toHaveAttribute('data-on', String(on))
}

/** A one-second note every two seconds, `n` times: resolves as the last one ends. */
const notes = (page: Page, n: number) =>
  page.evaluate(
    (n) =>
      (window as DevWindow).__keyflow!.inject(
        Array.from({ length: n }, (_, i) => [
          { kind: 'noteOn', note: 62 + (i % 3), velocity: 0.6, at: i * 2000 },
          { kind: 'noteOff', note: 62 + (i % 3), at: i * 2000 + 1000 },
        ]).flat(),
      ),
    n,
  )

test('a 30-second jam leaves one row; a groove left playing with no notes leaves none', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await open(page, 'comp')
  await startSound(page)
  await press(page, true)
  await page.waitForTimeout(22_000)
  await press(page, false)

  await page.locator('.topbar').getByRole('link', { name: 'Jam', exact: true }).click()
  const from = await page.evaluate(() => Date.now())
  await press(page, true)
  await notes(page, 15)
  await page.waitForTimeout(1000)
  await press(page, false)
  // the last save is the whole jam's: 15 notes of a second each
  await expect.poll(async () => (await plays(page))[0]?.seconds).toBeGreaterThanOrEqual(14)
  const rows = await plays(page)
  expect(rows).toEqual([
    { at: expect.any(Number), view: 'jam', groove: VAMP, what: null, seconds: 15, dark: false },
  ])
  expect(rows[0]!.at).toBeGreaterThanOrEqual(from)
})

test('a jam still playing when the tab goes is kept', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page, 'jam')
  await startSound(page)
  await press(page, true)
  await notes(page, 11)
  await expect.poll(async () => (await plays(page)).length).toBe(1)
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  expect(await plays(page)).toEqual([expect.objectContaining({ view: 'jam', groove: VAMP })])
})

test('a take leaves one row, and its replay adds nothing', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page, 'jam')
  await startSound(page)
  const groove = page.getByTestId('groove')
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await notes(page, 12)
  await groove.getByRole('button', { name: 'Save take' }).click()
  await expect.poll(async () => (await plays(page)).length).toBe(1)
  const before = await plays(page)
  await page.getByTestId('takes').getByRole('button', { name: 'Replay' }).click()
  const play = groove.locator('.transport-play')
  await expect(play).toHaveAttribute('data-on', 'true')
  await expect(play).toHaveAttribute('data-on', 'false', { timeout: 40_000 }) // to its end
  await page.waitForTimeout(500)
  expect(await plays(page)).toEqual(before)
})

test('runs left early join into one row, and a run played to its rated end adds nothing', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await open(page, 'practice')
  // as Today opens it: the keys dark
  await page.evaluate(
    (grooveId) =>
      void (window as DevWindow).__keyflow!.apply({
        route: 'comp',
        grooveId,
        tonic: 4,
        prog: 'dorian-vamp',
      }),
    VAMP,
  )
  await expect(page).toHaveURL(/#\/comp$/)
  await page.getByRole('radio', { name: 'In time', exact: true }).check()
  await startSound(page)
  for (let i = 0; i < 2; i++) {
    await press(page, true)
    await notes(page, 6)
    await press(page, false)
  }
  await expect.poll(async () => (await plays(page)).length).toBe(1)
  const left = await plays(page)
  expect(left).toEqual([
    {
      at: expect.any(Number),
      view: 'comp',
      groove: VAMP,
      what: 'prog:dorian-vamp:E',
      seconds: 12,
      dark: true,
    },
  ])
  await page.getByTestId('groove').getByLabel('Tempo').fill('140')
  await press(page, true)
  await notes(page, 6)
  await expect
    .poll(
      () =>
        page.evaluate(
          async () =>
            (await (window as DevWindow).__keyflow!.items.logs('prog:dorian-vamp:E')).length,
        ),
      { timeout: 30_000 },
    )
    .toBe(1)
  expect(await plays(page)).toEqual(left)
})

// Record starts the run over the playing groove, with no stop between them
test('a rated exercise recorded over a playing groove adds nothing', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page, 'jam')
  await startSound(page)
  const groove = page.getByTestId('groove')
  await page
    .getByTestId('takes')
    .getByRole('combobox', { name: 'Exercise' })
    .selectOption({ label: 'Target the 3rd' })
  await groove.getByLabel('Tempo').fill('140')
  await press(page, true)
  await page.waitForTimeout(8000)
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await notes(page, 7)
  await expect
    .poll(
      () =>
        page.evaluate(
          async () => (await (window as DevWindow).__keyflow!.items.logs('solo:third')).length,
        ),
      { timeout: 30_000 },
    )
    .toBe(1)
  expect(await plays(page)).toEqual([])
})

test('a lick’s Listen passes leave none: the app plays those notes', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page, 'jam')
  await startSound(page)
  await page.getByRole('radio', { name: 'Licks', exact: true }).check()
  const panel = page.getByTestId('licks')
  const from = Date.now()
  while (Date.now() - from < 24_000) {
    await panel.getByRole('radio', { name: 'Listen' }).check()
    await panel.getByRole('button', { name: /^Listen/ }).click()
    // the pass over, the ladder moves on to the next step
    await expect(panel.getByRole('radio', { name: 'Listen' })).not.toBeChecked({ timeout: 20_000 })
  }
  expect(await plays(page)).toEqual([])
})

test('playing over a song leaves a row that never names it', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page, 'song')
  await startSound(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'Made-up tune.wav',
    mimeType: 'audio/wav',
    buffer: wavOf(new Float32Array(8000 * 40), 8000),
  })
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await notes(page, 12)
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect.poll(async () => (await plays(page))[0]?.seconds).toBeGreaterThanOrEqual(11)
  // no chart: nothing lit the keys, whatever Help on the keys says
  expect(await plays(page)).toEqual([
    { at: expect.any(Number), view: 'song', groove: 'song', what: null, seconds: 12, dark: true },
  ])
})

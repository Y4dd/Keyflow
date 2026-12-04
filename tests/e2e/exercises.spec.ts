import { expect, test, type Page } from '@playwright/test'

// Soloing exercises (P4-T2): Jam's Exercise picker makes Record a run of the groove's chords to 8
// bars after a count-in; a run that plays to its end is checked, its verdict shown as the take's
// one suggestion and rated on its `solo:` item. The checks themselves are unit-tested
// (src/practice/exercises.test.ts). Browsers are muted.

interface DevApi {
  inject(events: unknown[], start?: number): Promise<void>
  groove: { runOrigin(): number | null }
  items: {
    record(id: string, rating: number, attempt: unknown, now?: number): Promise<unknown>
    logs(id: string): Promise<{ rating: number; wrongNotes: number }[]>
  }
}
type DevWindow = Window & { __keyflow?: DevApi }

const BPM = 140 // the electro-funk vamp's fastest, so a run takes about 15 s
const BAR = (4 * 60_000) / BPM

async function open(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const logs = (page: Page, id: string) =>
  page.evaluate((id) => (window as DevWindow).__keyflow!.items.logs(id), id)

/**
 * Starts the run and plays `perBar` notes in each of its 8 bars, timed from its origin; with
 * `left`, as many again with the left hand, under the split (G3 by default).
 */
async function playRun(page: Page, perBar: number, left = false) {
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const events = Array.from({ length: 8 }, (_, bar) =>
    Array.from({ length: perBar }, (_, i) => {
      const at = (bar + 1) * BAR + (i * BAR) / perBar + 20 // the count-in is the first bar
      return [[62, 65, 69, 72][i % 4]!, ...(left ? [43] : [])].flatMap((note) => [
        { kind: 'noteOn', note, velocity: 0.6, at },
        { kind: 'noteOff', note, at: at + 150 },
      ])
    }),
  ).flat(2)
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )
}

test('an exercise run is checked at its end, shown and rated; one stopped early is not', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  // Space reviewed a month ago is due now, and the picker says so.
  await page.evaluate(
    (now) =>
      (window as DevWindow).__keyflow!.items.record(
        'solo:space',
        3,
        { ms: null, hintLevel: 0, wrongNotes: 0 },
        now,
      ),
    Date.now() - 30 * 86_400_000,
  )
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const takes = page.getByTestId('takes')
  const picker = takes.getByRole('combobox', { name: 'Exercise' })
  await expect(picker.locator('option', { hasText: 'Space (due)' })).toHaveCount(1)

  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const groove = page.getByTestId('groove')
  await groove.getByLabel('Tempo').fill(String(BPM))
  await picker.selectOption({ label: 'Space (due)' })
  await expect(takes.getByRole('button', { name: 'About Exercise' })).toHaveAccessibleDescription(
    /^Space: At most 4 notes in any bar/,
  )
  await expect(page.getByTestId('jam-line')).toHaveText(/^Press Record for Space: 8 bars/)

  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(picker).toBeDisabled()
  await expect(page.getByTestId('jam-line')).toHaveText(/^Space: 8 bars after the count-in/)
  await playRun(page, 3, true) // the left hand's notes don't count
  // It stops by itself after its 8 bars, Loop on or not.
  await expect(groove.getByRole('button', { name: 'Record', exact: true })).toBeVisible({
    timeout: 30_000,
  })
  const result = takes.getByTestId('exercise-result')
  await expect(result).toHaveAttribute('data-met', 'true')
  await expect(result).toHaveText(/^Space: met\. No bar over 4 notes/)
  await expect.poll(() => logs(page, 'solo:space').then((l) => l.length)).toBe(2)
  expect((await logs(page, 'solo:space')).at(-1)).toMatchObject({ rating: 3, wrongNotes: 0 })
  await expect(picker.locator('option', { hasText: 'Space (due)' })).toHaveCount(0)

  // Too busy: not yet, rated Again, the busiest bar named.
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await playRun(page, 6)
  await expect(result).toHaveAttribute('data-met', 'false', { timeout: 30_000 })
  await expect(result).toHaveText(/^Space: not yet\. Bar \d had 6 notes/)
  await expect.poll(() => logs(page, 'solo:space').then((l) => l.length)).toBe(3)
  expect((await logs(page, 'solo:space')).at(-1)).toMatchObject({ rating: 1, wrongNotes: 16 })

  // Stopped early: the take is kept, with no verdict and nothing logged.
  await picker.selectOption({ label: 'Three-note solo' })
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
  await page.evaluate(
    (at) =>
      (window as DevWindow).__keyflow!.inject([
        { kind: 'noteOn', note: 62, velocity: 0.6, at },
        { kind: 'noteOff', note: 62, at: at + 150 },
      ]),
    0,
  )
  await groove.getByRole('button', { name: 'Save take' }).click()
  await expect(picker).toBeEnabled()
  await expect(takes.getByRole('combobox', { name: 'Take' }).locator('option')).toHaveCount(3)
  await expect(result).toHaveCount(0)
  expect(await logs(page, 'solo:three')).toEqual([])

  // Comp's Record is a free take, whatever exercise Jam has chosen.
  await page.evaluate(() => (location.hash = '#/comp'))
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(page.getByTestId('jam-line')).toHaveText(/^Recording: play over the groove/)
  expect(await page.evaluate(() => (window as DevWindow).__keyflow!.groove.runOrigin())).toBeNull()
  await groove.getByRole('button', { name: 'Save take' }).click()
})

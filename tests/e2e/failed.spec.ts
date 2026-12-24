import { expect, test, type Page } from '@playwright/test'

// A screen that throws as it draws (src/ui/Failed.tsx): a line and Reload in its place, and
// nothing left sounding. Browsers are muted.

interface DevApi {
  breakDraw(at: string): void
  inject(events: Record<string, unknown>[]): Promise<void>
  audio: { heldCount(): number }
  groove: { ticks(): number | null; heldCount(): number }
}
type DevWindow = Window & { __keyflow?: DevApi }

const LINE = 'Something went wrong on this screen. Reload the page.'
const sounding = (page: Page) =>
  page.evaluate(() => {
    const k = (window as DevWindow).__keyflow!
    return {
      held: k.audio.heldCount(),
      groove: k.groove.heldCount(),
      playing: k.groove.ticks() !== null,
    }
  })
const breakDraw = (page: Page, at: string) =>
  page.evaluate((at) => (window as DevWindow).__keyflow!.breakDraw(at), at)

/** Jam with its groove playing and a key held down; returns the console's errors. */
async function playing(page: Page) {
  const errors: string[] = []
  // the logged object, not the message's text, which Firefox gives as just "Error"
  page.on('console', async (m) => {
    if (m.type() !== 'error') return
    for (const arg of m.args()) errors.push(await arg.evaluate((v) => String(v)).catch(() => ''))
  })
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.getByTestId('groove').getByRole('button', { name: 'Play' }).click()
  await page.evaluate(() => (window as DevWindow).__keyflow!.inject([{ kind: 'noteOn', note: 60 }]))
  // past the count-in, the groove's own notes sound too
  await expect.poll(async () => (await sounding(page)).groove).toBeGreaterThan(0)
  expect(await sounding(page)).toMatchObject({ held: 1, playing: true })
  return errors
}

const quiet = { held: 0, groove: 0, playing: false }
/** Quiet, and nothing left running that would start a note again. */
async function staysQuiet(page: Page) {
  await expect.poll(() => sounding(page)).toEqual(quiet)
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(250)
    expect(await sounding(page)).toEqual(quiet)
  }
}

test('a view that throws leaves the other tabs working, stops the sound, and reloads', async ({
  page,
}) => {
  const errors = await playing(page)
  const line = page.getByTestId('load-failed')
  const tab = (name: string) => page.locator('.topbar').getByRole('link', { name, exact: true })

  await breakDraw(page, 'jam')
  await expect(line).toContainText(LINE)
  await staysQuiet(page)
  await expect(page.getByRole('button', { name: 'Stop groove' })).toHaveCount(0)
  await expect.poll(() => errors.join('\n')).toContain('jam threw as it drew')

  await tab('Practice').click()
  await expect(page.getByRole('button', { name: 'Start today’s practice' })).toBeVisible()
  await expect(line).toHaveCount(0)
  await tab('Jam').click()
  await expect(line).toBeVisible()

  await line.getByRole('button', { name: 'Reload' }).click()
  await expect(page.getByRole('radiogroup', { name: 'Panel' })).toBeVisible()
  await expect(line).toHaveCount(0)
})

test('the shell that throws still shows the line, stops the sound, and reloads', async ({
  page,
}) => {
  const errors = await playing(page)
  const line = page.getByTestId('load-failed')

  await breakDraw(page, 'shell')
  await expect(line).toContainText(LINE)
  await expect(page.locator('.topbar')).toHaveCount(0)
  await staysQuiet(page)
  await expect.poll(() => errors.join('\n')).toContain('shell threw as it drew')

  await line.getByRole('button', { name: 'Reload' }).click()
  await expect(page.locator('.topbar')).toBeVisible()
  await expect(line).toHaveCount(0)
})

test('a groove already on its way when the view throws is stopped too', async ({ page }) => {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.getByRole('radio', { name: 'Licks' }).check()
  await page.getByRole('radiogroup', { name: 'Step' }).getByRole('radio', { name: 'Jam' }).check()
  // the step starts the groove a moment after the press: the view throws in between. At Jam, as
  // a pass would be stopped by the panel closing anyway
  await page.getByRole('button', { name: 'Jam with it' }).evaluate((button) => {
    ;(button as HTMLButtonElement).click()
    ;(window as DevWindow).__keyflow!.breakDraw('jam')
  })
  await expect(page.getByTestId('load-failed')).toBeVisible()
  await staysQuiet(page)
})

test('a find-the-key loop stops when Practice throws', async ({ page }) => {
  await page.goto('/#try=ear:key:minor')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.locator('.wordmark').click() // any press starts sound
  // it plays on the groove player, with the dock's groove stopped
  await expect.poll(async () => (await sounding(page)).groove).toBeGreaterThan(0)
  await breakDraw(page, 'practice')
  await expect(page.getByTestId('load-failed')).toBeVisible()
  await staysQuiet(page)
})

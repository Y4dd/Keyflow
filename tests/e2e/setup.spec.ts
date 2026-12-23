import { expect, test, type Page } from '@playwright/test'
import { expectTextFont, expectViewFitsEverywhere } from './fit.ts'

// Setup and the first visit (P2-T21, audit task F).
type DevWindow = Window & { __keyflow?: { flushSettings(): Promise<void> } }

/**
 * Headless browsers refuse Web MIDI, so this stands in for it before the app's scripts run:
 * granted with one keyboard, or a refusal with the browser's own error.
 */
async function fakeMidi(page: Page, outcome: 'keyboard' | 'refused') {
  await page.addInitScript((outcome) => {
    const input = {
      id: 'fake-1',
      name: 'Digital Keyboard-1',
      manufacturer: null,
      state: 'connected',
      onmidimessage: null,
      open: () => Promise.resolve(),
    }
    const access = { inputs: new Map([[input.id, input]]), onstatechange: null }
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: () =>
        outcome === 'keyboard'
          ? Promise.resolve(access)
          : Promise.reject(new DOMException('Permission denied by the fake.', 'NotAllowedError')),
    })
    const query = navigator.permissions.query.bind(navigator.permissions)
    navigator.permissions.query = ((d: PermissionDescriptor) =>
      d.name === ('midi' as PermissionName)
        ? Promise.resolve({ state: outcome === 'keyboard' ? 'granted' : 'prompt' })
        : query(d)) as typeof navigator.permissions.query
  }, outcome)
}

const ready = (page: Page) =>
  page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)

/** Writes a saved calibration straight into the settings table, as a past tap test would. */
async function saveCalibration(page: Page) {
  await page.evaluate(() => (window as DevWindow).__keyflow!.flushSettings())
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('keyflow')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const tx = req.result.transaction('settings', 'readwrite')
          tx.objectStore('settings').put({
            key: 'calibration',
            value: { offsetMs: 40, outputTimestampLeadMs: null },
          })
          tx.oncomplete = () => {
            req.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
  )
  await page.reload()
  await ready(page)
}

async function startAudio(page: Page) {
  await page.getByRole('button', { name: 'Start audio' }).first().click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
}

/** How many things wear the next-step yellow, as a fill (buttons, links) or a ring. Polled: fills fade in. */
const yellow = (page: Page) =>
  page.evaluate(() => {
    const now = getComputedStyle(document.documentElement).getPropertyValue('--now').trim()
    const probe = document.createElement('i')
    probe.style.color = now
    document.body.append(probe)
    const rgb = getComputedStyle(probe).color
    probe.remove()
    const shown = [...document.querySelectorAll<HTMLElement>('.shell *')].filter(
      (e) => e.checkVisibility() && !e.closest('[inert]'),
    )
    return {
      fills: shown.filter(
        (e) => e.matches('button, a') && getComputedStyle(e).backgroundColor === rgb,
      ).length,
      rings: shown.filter((e) => getComputedStyle(e).boxShadow.includes(rgb)).length,
    }
  })

// Setup keeps only setup (P2-T38, review D2): four cards with their actions inline and no folds,
// in one row that fits the view. The split and the pedal moved to drawers over the keys.
test('a settled Setup has no folds and fits the view', async ({ page }) => {
  await fakeMidi(page, 'keyboard')
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/#/setup')
  await ready(page)
  await saveCalibration(page)
  await startAudio(page)
  const keyboard = page.getByRole('region', { name: 'Keyboard' })
  await expect(keyboard.getByRole('heading')).toHaveText('Keyboard connected')
  // The fake sends nothing, so the card also shows its tallest state: the "nothing yet" hint.
  await expect(keyboard.getByText(/Nothing has arrived from the keyboard yet/)).toBeVisible()
  await expect(keyboard.getByLabel(/^Computer-key letters/)).toBeChecked()
  await expect(keyboard.getByLabel(/^Name the chord/)).toBeChecked()
  await expect(keyboard.getByTestId('computer-range')).toHaveCount(0) // a keyboard is connected

  const timing = page.getByRole('region', { name: 'Timing' })
  await expect(timing.getByText('Calibrated, +40 ms')).toBeVisible()
  await expect(timing.getByRole('button', { name: 'Calibrate again' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Export backup' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Import backup' })).toBeVisible()
  await expect(page.locator('main.view details')).toHaveCount(0)
  for (const gone of ['Split', 'Computer keys', 'Pedal & bend'])
    await expect(page.getByRole('region', { name: gone, exact: true })).toHaveCount(0)

  // Nothing scrolls at both sizes, the dev Inspector left out (it's in the e2e build only), and
  // the four cards share one row.
  await page.locator('.panel.dev').evaluate((d) => ((d as HTMLElement).style.display = 'none'))
  await expectViewFitsEverywhere(page, 'on a settled Setup')
  await expect(page.getByText('More below')).toHaveCount(0)
  const tops = await page
    .locator('.setup > .card')
    .evaluateAll((cards) => cards.map((c) => Math.round(c.getBoundingClientRect().top)))
  expect(new Set(tops).size, `card tops ${tops.join(', ')}`).toBe(1)
})

// Laptop heights (critique round 3): the dock left Calibrate cut off, or hidden, with no sign of it.
for (const [width, height] of [
  [1366, 768],
  [1536, 730],
  [1366, 650],
  [1366, 500], // zoomed: the whole page scrolls, not the view
] as const) {
  test(`Setup at ${width}×${height} shows Calibrate and says there is more below`, async ({
    page,
  }) => {
    await fakeMidi(page, 'refused')
    await page.setViewportSize({ width, height })
    await page.goto('/#/setup')
    await ready(page)
    await page.locator('.panel.dev').evaluate((d) => ((d as HTMLElement).style.display = 'none'))
    await expectTextFont(page)
    const calibrate = page
      .getByRole('region', { name: 'Timing' })
      .getByRole('button', { name: 'Calibrate' })
    await expect(calibrate).toBeInViewport({ ratio: 1 })
    await expect(page.getByText('More below')).toBeInViewport()
    await page.locator('.view-end').evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await expect(page.getByText('More below')).toHaveCount(0)
  })
}

test('one yellow action at a time on Setup while the keyboard is next', async ({ page }) => {
  // Keyboard next: the card's ring and button; the top bar's sticker drops its ring.
  await fakeMidi(page, 'refused')
  await page.goto('/#/setup')
  await ready(page)
  await expect(page.locator('#keyboard')).toHaveAttribute('data-state', 'now')
  await expect(page.locator('.step-link')).toHaveAttribute('aria-current', 'page')
  await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 1 })
  // Elsewhere the sticker is the next step, ringed.
  await page.locator('.topbar').getByRole('link', { name: 'Learn', exact: true }).click()
  await expect(page.locator('.step-link .step')).toHaveCSS('box-shadow', /rgb/)
})

// In Jam with sound off the dock's Start audio is the yellow step, so the top bar's sticker hides,
// whichever step it names (P2-T29, D4). Once sound runs, Play is the yellow step, so the sticker
// shows without its ring (P2-T29, D1); while the groove plays, the ring comes back.
for (const outcome of ['keyboard', 'refused'] as const) {
  test(`one yellow in Jam with sound off (MIDI: ${outcome})`, async ({ page }) => {
    await fakeMidi(page, outcome)
    await page.goto('/#/jam')
    await ready(page)
    await expect(page.locator('.dock-sound .primary')).toHaveText('Start audio')
    await expect(page.locator('.step-link')).toBeHidden()
    await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 0 })
    await startAudio(page)
    await expect(page.locator('.transport-play.primary')).toBeVisible()
    if (outcome === 'keyboard') {
      await expect(page.locator('.step-link')).toHaveCount(0) // both steps done
      await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 0 })
      return
    }
    await expect(page.locator('.step-link')).toHaveAccessibleName('Setup: Connect keyboard')
    await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 0 })
    await page.keyboard.press('Enter')
    await expect(page.locator('.transport-play')).toHaveAttribute('data-on', 'true')
    await expect(page.locator('.step-link .step')).toHaveCSS('box-shadow', /rgb/)
    await expect.poll(() => yellow(page)).toEqual({ fills: 0, rings: 1 })
    await page.keyboard.press('Enter')
  })
}

// On Setup the Sound card's Start audio is the step the sticker would name, so it hides (D4).
test('the setup sticker hides on Setup while sound is the step', async ({ page }) => {
  await fakeMidi(page, 'keyboard')
  await page.goto('/#/setup')
  await ready(page)
  await expect(page.locator('#sound')).toHaveAttribute('data-state', 'now')
  await expect(page.locator('.step-link')).toHaveCount(0)
})

test('one yellow action at a time when sound or timing is next', async ({ page }) => {
  await fakeMidi(page, 'keyboard')
  await page.goto('/#/setup')
  await ready(page)
  await expect(page.locator('#sound')).toHaveAttribute('data-state', 'now')
  await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 1 })
  await startAudio(page)
  await expect(page.locator('#timing')).toHaveAttribute('data-state', 'now')
  await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 1 })
})

test('the walk-through: the job in one line, the browser error on request, then Practice', async ({
  page,
}) => {
  await fakeMidi(page, 'refused')
  await page.goto('/')
  const welcome = page.getByRole('dialog', { name: 'Keyflow' })
  await expect(welcome.getByText(/^Solo and comp over funk and soul grooves/)).toBeVisible()
  await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 1 })
  await expect(welcome.getByText(/computer’s keys and the on-screen piano can play/)).toBeVisible()
  await expect(welcome.getByText(/Import your backup in Setup/)).toBeVisible()

  await welcome.getByRole('button', { name: 'Connect' }).click()
  await expect(welcome.getByRole('heading', { name: 'MIDI access was refused' })).toBeVisible()
  const raw = welcome.getByText(/NotAllowedError/)
  await expect(raw).toBeHidden()
  await welcome.getByText('Details', { exact: true }).click()
  await expect(raw).toBeVisible()
  await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 1 })

  await welcome.getByRole('button', { name: 'Next' }).click()
  await expect.poll(async () => (await yellow(page)).fills).toBe(1)
  await welcome.getByRole('button', { name: 'Go to Practice' }).click()
  await expect(page).toHaveURL(/#\/practice$/)
})

test('with a keyboard connected the welcome drops the line, and Skip setup opens Practice', async ({
  page,
}) => {
  await fakeMidi(page, 'keyboard')
  await page.goto('/')
  const welcome = page.getByRole('dialog', { name: 'Keyflow' })
  await expect(welcome.getByRole('heading', { name: 'Keyboard connected' })).toBeVisible()
  await expect(welcome.getByText(/computer’s keys/)).toHaveCount(0)
  await welcome.getByRole('button', { name: 'Skip setup' }).click()
  await expect(page).toHaveURL(/#\/practice$/)
})

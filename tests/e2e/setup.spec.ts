import { expect, test, type Page } from '@playwright/test'
import { expectViewFits, expectViewFitsEverywhere, setKeysHeight } from './fit.ts'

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

test('a finished Setup folds its set-once cards and fits the view', async ({ page }) => {
  await fakeMidi(page, 'keyboard')
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/#/setup')
  await ready(page)
  await saveCalibration(page)
  // A wide text font, as Linux CI's fallback is (it has no Segoe UI), so a Windows run catches it.
  await page.evaluate(() => document.documentElement.style.setProperty('--text', 'Verdana'))
  await startAudio(page)
  await expect(page.getByRole('region', { name: 'Keyboard' }).getByRole('heading')).toHaveText(
    'Keyboard connected',
  )

  const timing = page.getByRole('region', { name: 'Timing' })
  await expect(timing.getByText('Calibrated, +40 ms')).toBeVisible()
  await expect(page.getByText('Split at G3')).toBeVisible()
  await expect(page.getByText('Letters and chord names on', { exact: true })).toBeVisible()
  await expect(page.getByText('Only in this browser', { exact: true })).toBeVisible()
  await expect(page.getByText('Sustain · Space bends a scale step')).toBeVisible()
  for (const hidden of [
    'Split point',
    'Show the computer-key letters on the keys',
    'Bend amount',
  ]) {
    await expect(page.getByLabel(hidden)).toBeHidden()
  }
  await expect(page.getByRole('button', { name: 'Export backup' })).toBeHidden()
  await expect(timing.getByRole('button', { name: 'Calibrate' })).toBeHidden()

  // No sound crate (P2-T27): the sounds are in the drawer, from the dock's pills here too.
  await expect(page.getByRole('group', { name: /^Main sound/ })).toHaveCount(0)
  // Nothing scrolls at both sizes and every keyboard height, the dev Inspector left out (it's in
  // the e2e build only).
  await page.locator('.panel.dev').evaluate((d) => ((d as HTMLElement).style.display = 'none'))
  await expectViewFitsEverywhere(page, 'on a settled Setup')
  await page.locator('.zone-button').filter({ hasText: 'Main:' }).click()
  await expect(page.getByRole('region', { name: 'Main sound' }).getByLabel(/EP Keys/)).toBeVisible()
  await page.keyboard.press('Escape')

  // Change opens the same controls, and they still work.
  const split = page.getByRole('region', { name: 'Split' })
  await split.getByText('Change').click()
  await page.getByLabel('Split point').selectOption({ label: 'C3' })
  await expect(split.getByText('Split at C3')).toBeVisible()
  await expect(page.getByLabel('Split point')).toBeVisible() // still open while you work in it
  await split.getByText('Change').click()

  // Pedal & bend's longest state line still fits, its controls closed again (P2-T27).
  const pedal = page.getByRole('region', { name: 'Pedal & bend' })
  await pedal.getByText('Change').click()
  await pedal.getByLabel('Glide-hold').check()
  await pedal.getByLabel(/Invert pedal/).check()
  await pedal.getByLabel('Bend amount').selectOption('2')
  await pedal.getByLabel('Bend key').selectOption({ label: 'Off' })
  await pedal.getByText('Change').click()
  await expect(pedal.getByText('Glide-hold · bend 2 semitones, no key')).toBeVisible()
  await setKeysHeight(page, 240)
  await expectViewFits(page, 'with the longest pedal state line')
})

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
    await expect(page.locator('.transport-play')).toHaveAttribute('aria-pressed', 'true')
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

test('the walk-through: the job in one line, the browser error on request, then Jam', async ({
  page,
}) => {
  await fakeMidi(page, 'refused')
  await page.goto('/')
  const welcome = page.getByRole('dialog', { name: 'Keyflow' })
  await expect(welcome.getByText(/^Solo and comp over funk and soul grooves/)).toBeVisible()
  await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 1 })

  await welcome.getByRole('button', { name: 'Connect' }).click()
  await expect(welcome.getByRole('heading', { name: 'MIDI access was refused' })).toBeVisible()
  const raw = welcome.getByText(/NotAllowedError/)
  await expect(raw).toBeHidden()
  await welcome.getByText('Details', { exact: true }).click()
  await expect(raw).toBeVisible()
  await expect.poll(() => yellow(page)).toEqual({ fills: 1, rings: 1 })

  await welcome.getByRole('button', { name: 'Next' }).click()
  await expect.poll(async () => (await yellow(page)).fills).toBe(1)
  await welcome.getByRole('button', { name: 'Start playing' }).click()
  await expect(page).toHaveURL(/#\/jam$/)
})

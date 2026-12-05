import { expect, test, type Page } from '@playwright/test'

// The Grand Piano for ear prompts (P4-T10; Salamander, P4-T15's pick): its samples load on first
// use; a prompt asked for before they're in plays whole on EP Keys, and a failed load stays on
// EP Keys. The sample map is unit-tested in src/audio/presets/.

type Sound = 'ep-keys' | 'grand-piano'
const PIANO = 'grand-piano'
interface DevApi {
  drill(item: string, opts?: { tonic?: number }): void
  audio: { cueHeld(sound?: Sound): number }
}
type DevWindow = Window & { __keyflow?: DevApi }

const held = (page: Page, sound: Sound) =>
  page.evaluate((s) => (window as DevWindow).__keyflow!.audio.cueHeld(s), sound)

/** Sound on (Enter in Jam), then a degree drill in Practice. */
async function earDrill(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.goto('/#/practice')
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('ear:degree:5', { tonic: 2 }))
}

test('the piano loads on first use, plays the prompt and credits its samples', async ({ page }) => {
  const files: string[] = []
  page.on('response', (r) => {
    if (r.url().includes('/samples/piano/') && r.ok()) files.push(r.url())
  })
  await earDrill(page)
  await expect(page.getByTestId('piano-credit')).toContainText('Alexander Holm')
  await expect(page.getByLabel('Prompt sound')).toHaveCount(0) // P4-T15's audition is gone
  await expect.poll(() => files.length, { timeout: 15_000 }).toBe(42) // 21 notes, two layers
  await expect(page.getByTestId('piano-state')).toHaveCount(0, { timeout: 15_000 }) // decoded
  // A slow load (a busy CI machine) has the first prompt on EP keys, so hear it again.
  await page.getByRole('button', { name: 'Hear it again' }).click()
  await expect.poll(() => held(page, PIANO)).toBeGreaterThan(0)
  expect(await held(page, 'ep-keys')).toBe(0)
  await page.keyboard.press('Escape')
  await expect.poll(() => held(page, PIANO)).toBe(0)
})

test('a prompt before the piano is in plays whole on EP keys', async ({ page }) => {
  let release = () => {}
  const gate = new Promise<void>((r) => (release = r))
  await page.route('**/samples/piano/**', async (route) => {
    await gate
    await route.continue()
  })
  await earDrill(page)
  await expect(page.getByTestId('piano-state')).toHaveText('Loading the piano…')
  // after the wait (3 s), on EP keys, and the piano never joins in mid-prompt
  await expect.poll(() => held(page, 'ep-keys'), { timeout: 6000 }).toBeGreaterThan(0)
  release()
  await expect(page.getByTestId('piano-state')).toHaveCount(0)
  expect(await held(page, PIANO)).toBe(0)
  // the next play is the piano's
  await page.getByRole('button', { name: 'Hear it again' }).click()
  await expect.poll(() => held(page, PIANO)).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect.poll(() => held(page, 'ep-keys')).toBe(0)
  await expect.poll(() => held(page, PIANO)).toBe(0)
})

test('a piano that fails to load leaves the prompts on EP keys', async ({ page }) => {
  await page.route('**/samples/piano/**', (route) => route.abort())
  await earDrill(page)
  await expect(page.getByTestId('piano-state')).toHaveText(
    'The piano didn’t load, so EP keys plays.',
  )
  await expect.poll(() => held(page, 'ep-keys')).toBeGreaterThan(0)
  expect(await held(page, PIANO)).toBe(0)
  await page.keyboard.press('Escape')
  await expect.poll(() => held(page, 'ep-keys')).toBe(0)
})

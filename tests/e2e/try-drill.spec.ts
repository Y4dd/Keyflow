import { expect, test, type Page } from '@playwright/test'

// A manual check's way in (the backlog's "Reach any drill"): `#try=<item>` opens any drill on
// Practice, whatever the curriculum has opened, and records nothing. No sound is needed.

interface DevApi {
  inject(events: Record<string, unknown>[]): Promise<void>
  drill(item: string): void
  items: { logs(id: string): Promise<unknown[]> }
}
type DevWindow = Window & { __keyflow?: DevApi }

const prompt = (page: Page) => page.getByTestId('drill-prompt')
const result = (page: Page) => page.getByTestId('drill-result')
const play = (page: Page, note: number) =>
  page.evaluate(
    (note) =>
      (window as DevWindow).__keyflow!.inject([
        { kind: 'noteOn', note, velocity: 0.8 },
        { kind: 'noteOff', note, at: 100 },
      ]),
    note,
  )
const logs = (page: Page, id: string) =>
  page.evaluate((id) => (window as DevWindow).__keyflow!.items.logs(id), id)

test('a #try= link opens a late ear drill on a fresh visit', async ({ page }) => {
  await page.goto('/#try=ear:key:minor')
  await expect(page).toHaveURL(/#\/practice$/)
  await expect(prompt(page)).toHaveText('Find home in this groove')

  await page.evaluate(() => (location.hash = '#try=ear:chord:min'))
  await expect(prompt(page)).toHaveText('Play a chord of the kind you hear')
  await expect(page).toHaveURL(/#\/practice$/)
})

test('a tried drill is graded on screen but recorded nowhere', async ({ page }) => {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.evaluate(() => (location.hash = `#try=${encodeURIComponent('geo:F#')}`))
  await expect(prompt(page)).toHaveText('The note F♯')
  await play(page, 66)
  await expect(result(page)).toContainText('Right')

  // the same drill opened the usual way records its answer; the tried one's would have been
  // written first, so once this one is in, only it is
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('geo:F#'))
  await play(page, 66)
  await expect(result(page)).toContainText('Right')
  await expect.poll(async () => (await logs(page, 'geo:F#')).length).toBeGreaterThan(0)
  expect(await logs(page, 'geo:F#')).toHaveLength(1)
})

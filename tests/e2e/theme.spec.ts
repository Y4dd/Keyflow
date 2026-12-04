import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

type DevWindow = Window & {
  __keyflow?: {
    items: { record(id: string, rating: number, attempt: object): Promise<unknown> }
    drill(item: string): void
  }
}

// P3-T10, P3-T15: the canvases draw from the theme's tokens; the ground audition's select (Setup →
// Your data) switches the ground, kept across a reload. shortcut: the select goes with the pick; the
// token and fit checks stay.

/** The canvas keyboard's colour at a white key's middle (C4's area), as drawn. */
const ivory = (page: Page) =>
  page.locator('canvas.piano-canvas').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(Math.round(c.width * 0.45), c.height - 60, 1, 1).data
    return [d[0], d[1], d[2]]
  })

/** Comp's lane at a chord block's middle that isn't sounding (stopped: the second chord's). */
const block = (page: Page) =>
  page.locator('.along-lane canvas').evaluate((c: HTMLCanvasElement) => {
    const d = c
      .getContext('2d')!
      .getImageData(Math.round(c.width * 0.9), Math.round(c.height * 0.4), 1, 1).data
    return [d[0], d[1], d[2]]
  })

test('the keys and the lane follow the tokens, and a ground stays after a reload', async ({
  page,
}) => {
  await page.goto('/#/setup')
  const ground = page.getByRole('combobox', { name: 'Ground' })
  await expect(ground).toHaveValue('espresso')
  await expect(page.locator('html')).not.toHaveAttribute('data-ground')
  await expect.poll(() => ivory(page)).toEqual([228, 218, 203]) // --key-white

  // the "?" tip's sentence has an edge, so it reads over the lane's blocks (P3-T15)
  await page.goto('/#/comp')
  await expect.poll(() => block(page)).toEqual([34, 26, 21]) // --card
  const tip = page.locator('.help-tip > [role="tooltip"]').first()
  await expect(tip).toHaveCSS('border-top-width', '1px')
  await expect(tip).toHaveCSS('border-top-color', 'rgb(138, 116, 98)') // --line

  await page.goto('/#/setup')
  await ground.selectOption({ label: 'Midnight' })
  await expect(page.locator('html')).toHaveAttribute('data-ground', 'midnight')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-ground', 'midnight')
  await page.goto('/#/comp')
  await expect.poll(() => block(page)).toEqual([26, 28, 36]) // its --card
  await expect.poll(() => ivory(page)).toEqual([228, 218, 203])

  // The theme keeps the views fitting, with their largest type: every heatmap track open and a
  // drill's prompt on the stage. (A ground changes colours only, so one pass covers all three.)
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const scales = ['major', 'minor', 'minPent', 'blues', 'dorian', 'majPent', 'mixolydian']
  const triads = ['min:root', 'maj:root', 'dim:root', 'sus2:root', 'sus4:root']
  const sevenths = ['m7', '7', 'maj7']
  for (const id of [
    ...scales.map((q) => `scale:C:${q}:asc1`),
    ...triads.map((q) => `chord:C:${q}`),
    ...['maj', 'min'].flatMap((q) => [`chord:C:${q}:inv1`, `chord:C:${q}:inv2`]),
    ...sevenths.flatMap((q) => [`chord:C:${q}:any`, `chord:C:${q}:inv2`, `chord:C:${q}:guide`]),
    ...['m9', '9', 'maj9'].map((q) => `chord:C:${q}:rootless`),
    'chord:C:7sus4:any',
  ])
    await page.evaluate(
      (id) =>
        (window as DevWindow).__keyflow!.items.record(id, 3, {
          ms: 1500,
          hintLevel: 0,
          wrongNotes: 0,
        }),
      id,
    )
  for (const view of ['jam', 'comp', 'practice', 'learn']) {
    await page.goto(`/#/${view}`)
    await expectViewFitsEverywhere(page, `in ${view}`)
  }
  await page.goto('/#/practice')
  await expect(page.locator('table.heatmap')).toHaveCount(4)
  const across = await page
    .locator('.heatmaps-row')
    .evaluate((row) => row.scrollWidth - row.clientWidth)
  expect(across, 'the heatmap spills sideways').toBeLessThanOrEqual(0)
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('chord:C:maj7:guide'))
  await expect(page.getByTestId('drills')).toContainText('Cmaj7 guide tones')
  await expectViewFitsEverywhere(page, 'on the drill stage')
})

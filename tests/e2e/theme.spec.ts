import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

type DevWindow = Window & {
  __keyflow?: {
    items: { record(id: string, rating: number, attempt: object): Promise<unknown> }
    drill(item: string): void
  }
}

// P3-T10: the canvases draw from the theme's tokens, and the taste round's Look picker (Setup →
// Your data) switches the theme, kept across a reload. shortcut: the picker goes with the pick;
// the token test stays.

/** The canvas keyboard's colour at a white key's middle (C4's area), as drawn. */
const ivory = (page: Page) =>
  page.locator('canvas.piano-canvas').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(Math.round(c.width * 0.45), c.height - 60, 1, 1).data
    return [d[0], d[1], d[2]]
  })

test('Look switches the theme, the keys follow its tokens, and it stays after a reload', async ({
  page,
}) => {
  await page.goto('/#/setup')
  const look = page.getByRole('combobox', { name: /^Look/ })
  await expect(look).toHaveValue('crate')
  await expect(page.locator('html')).not.toHaveAttribute('data-theme')
  await expect.poll(() => ivory(page)).toEqual([239, 230, 214]) // --key-white

  await look.selectOption({ label: 'After hours' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'after-hours')
  await expect.poll(() => ivory(page)).toEqual([228, 218, 203]) // its --key-white

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'after-hours')
  await expect.poll(() => ivory(page)).toEqual([228, 218, 203])

  // Every direction keeps the views fitting, with their largest type: every heatmap track open
  // and a drill's prompt on the stage.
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
  for (const theme of ['Crate Dig pushed', 'After hours', 'Liner notes']) {
    await page.goto('/#/setup')
    await page.getByRole('combobox', { name: /^Look/ }).selectOption({ label: theme })
    for (const view of ['jam', 'comp', 'practice', 'learn']) {
      await page.goto(`/#/${view}`)
      await expectViewFitsEverywhere(page, `in ${view}, ${theme}`)
    }
    await expect(page.locator('table.heatmap')).toHaveCount(0) // on Learn now
    await page.goto('/#/practice')
    await expect(page.locator('table.heatmap')).toHaveCount(4)
    const across = await page
      .locator('.heatmaps-row')
      .evaluate((row) => row.scrollWidth - row.clientWidth)
    expect(across, `the heatmap spills sideways, ${theme}`).toBeLessThanOrEqual(0)
    await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
    await page.evaluate(() => (window as DevWindow).__keyflow!.drill('chord:C:maj7:guide'))
    await expect(page.getByTestId('drills')).toContainText('Cmaj7 guide tones')
    await expectViewFitsEverywhere(page, `on the drill stage, ${theme}`)
  }
})

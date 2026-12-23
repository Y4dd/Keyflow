import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

// Learn opens on the groove being practised (P13-T12): its chords and solo scale, the rest one
// button away. Which groove that is, is unit-tested (blockSet, src/practice/today.test.ts); the
// unfolded library has its own spec (learn.spec.ts). The mid-day trip is in today.spec.ts.

interface DevApi {
  inject(events: unknown[]): Promise<void>
  apply(opens: Record<string, unknown>): Promise<string>
  items: {
    record(id: string, rating: number, attempt: unknown, now?: number): Promise<unknown>
  }
}
type DevWindow = Window & { __keyflow?: DevApi }

/** Half of the first groove set and more: settled once each is played four times over some days. */
const SET_1 = [
  'scale:D:minPent:asc1',
  'chord:D:min:root',
  'chord:G:maj:root',
  'chord:D:m7:any',
  'chord:G:7:any',
]

const card = (page: Page) => page.getByTestId('learn')
const title = (page: Page) => page.getByTestId('learn-title')
const name = (page: Page) => page.getByTestId('learn-groove')
const unfold = (page: Page) => card(page).getByRole('button', { name: 'All keys and voicings' })
const fold = (page: Page) => card(page).getByRole('button', { name: 'Just this groove' })
const keys = (page: Page) => page.locator('canvas.piano-canvas')

test.beforeEach(async ({ page }) => {
  await page.goto('/#/learn')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await expect(card(page)).toBeVisible()
})

test('a fresh open has the vamp’s chords and solo scale, each one click away, and no more', async ({
  page,
}) => {
  const c = card(page)
  await expect(name(page)).toHaveText('Electro-funk vamp in D minor')
  await expect(c.getByRole('radiogroup').locator('label')).toHaveText([
    'i7 Dm7',
    'IV7 G7',
    'D minor pentatonic',
  ])
  await expect(title(page)).toHaveText('Dm7, the i7 chord in D minor')
  await expect(c.getByRole('radio', { name: 'i7 Dm7' })).toBeChecked()
  await expect(keys(page)).toHaveAttribute('data-marked', '62:R 65:♭3 69:5 72:♭7')
  await expect(c.getByRole('combobox')).toHaveCount(0)
  await expect(c.getByRole('button')).toHaveText(['All keys and voicings', 'Hear it', 'Drill this'])
  await expectViewFitsEverywhere(page, 'with Dm7')

  await c.getByRole('radio', { name: 'IV7 G7' }).check()
  await expect(title(page)).toHaveText('G7, the IV7 chord in D minor')
  // the vamp's own chord: not the V7 of a chord the vamp doesn't play
  await expect(page.getByTestId('learn-explain')).toHaveText(/^Dominant 7th: /)
  await expectViewFitsEverywhere(page, 'with G7')

  await c.getByRole('radio', { name: 'D minor pentatonic' }).check()
  await expect(title(page)).toHaveText('D minor pentatonic')
  await expect(keys(page)).toHaveAttribute('data-marked', '62:R 65:♭3 67:4 69:5 72:♭7 74:R')
  await expectViewFitsEverywhere(page, 'with the solo scale')
  await c.getByRole('button', { name: 'Drill this scale' }).click()
  await expect(page.locator('[data-item]')).toHaveAttribute('data-item', 'scale:D:minPent:asc1')
  await page.getByRole('button', { name: 'Back to Learn' }).click()
  await expect(title(page)).toHaveText('D minor pentatonic')
  await expect(unfold(page)).toBeVisible() // still folded
})

test('one click unfolds every key, chord, scale and groove, and folding goes back', async ({
  page,
}) => {
  const c = card(page)
  await unfold(page).click()
  await expect(fold(page)).toBeFocused()
  await expect(c.getByRole('radiogroup', { name: 'Key root' }).getByRole('radio')).toHaveCount(12)
  for (const mode of ['Major', 'Minor'])
    await expect(c.getByRole('radio', { name: mode, exact: true })).toBeVisible()
  await expect(c.getByLabel('Chord or scale').locator('option')).toHaveText([
    'Minor triad',
    'Major triad',
    'Diminished triad',
    'Sus2 triad',
    'Sus4 triad',
    'Minor 7th',
    'Dominant 7th',
    'Major 7th',
    'Major',
    'Minor',
    'Minor pentatonic',
    'Blues',
    'Dorian',
    'Major pentatonic',
    'Mixolydian',
  ])
  await expect(c.getByRole('radiogroup', { name: 'In D minor', exact: true })).toBeVisible()
  await expect(c.getByRole('radiogroup', { name: 'Their own V7s' }).locator('label')).toHaveText([
    'I7 D7',
    'II7 E7',
    '♭III7 F7',
    'IV7 G7',
  ])
  await expect(c.getByRole('combobox', { name: 'This groove' }).locator('option')).toHaveText([
    'Electro-funk vamp',
    'Soul groove',
    'Slow jam',
    'Neo-soul drift',
    'Brushes ballad',
    'Medium swing',
    'Minor walk',
    'Your chart',
  ])
  await expect(c.getByRole('radiogroup', { name: 'Inversion' }).getByRole('radio')).toHaveCount(4)
  await expect(c.getByRole('button', { name: 'In 2 progressions' })).toBeVisible()
  await expect(c.getByRole('button', { name: 'Voicings', exact: true })).toBeVisible()
  await expectViewFitsEverywhere(page, 'unfolded')
  // from here the vamp's G7 is a V7 too, and says where it leads in the key
  await c.getByRole('radiogroup', { name: 'Their own V7s' }).getByLabel('IV7 G7').check()
  await expect(page.getByTestId('learn-explain')).toHaveText(/^It leads to C7 /)

  // folding keeps a chord of the groove, in root position, and drops anything else
  await c.getByRole('radio', { name: '3rd' }).check()
  await fold(page).click()
  await expect(title(page)).toHaveText('G7, the IV7 chord in D minor')
  await unfold(page).click()
  await c.getByRole('radio', { name: 'A♭', exact: true }).check()
  await c.getByRole('button', { name: 'Voicings', exact: true }).click()
  await fold(page).click()
  await expect(name(page)).toHaveText('Electro-funk vamp in D minor')
  await expect(title(page)).toHaveText('Dm7, the i7 chord in D minor')
  await expect(page.getByTestId('learn-explain')).toBeVisible()
})

test('a chord from outside the groove is still there after drilling it, unfolded', async ({
  page,
}) => {
  const c = card(page)
  await unfold(page).click()
  await c.getByRole('radio', { name: 'E♭', exact: true }).check()
  await c.getByLabel('Chord or scale').selectOption({ label: 'Major triad' })
  await c.getByRole('button', { name: 'Drill this chord' }).click()
  await expect(page.locator('[data-item]')).toHaveAttribute('data-item', 'chord:Eb:maj:root')
  await page.getByRole('button', { name: 'Back to Learn' }).click()
  await expect(title(page)).toHaveText('E♭ major')
  await expect(c.getByRole('radio', { name: 'E♭', exact: true })).toBeChecked()
})

test('Jam on another groove leaves Learn on the vamp, and Learn leaves Jam alone', async ({
  page,
}) => {
  const jam = page.getByTestId('groove')
  const groove = jam.getByRole('combobox', { name: 'Groove' })
  const key = jam.getByRole('combobox', { name: /^Key/ })
  await page.evaluate(() => (location.hash = '#/jam'))
  await groove.selectOption({ label: 'Neo-soul drift' })
  await key.selectOption('4')
  await jam.getByLabel('Tempo').fill('75')
  await page.evaluate(() => (location.hash = '#/learn'))
  const c = card(page)
  await expect(title(page)).toHaveText('Dm7, the i7 chord in D minor')
  // spelled by the key shown, not Jam's E minor
  const press = (kind: 'noteOn' | 'noteOff') =>
    page.evaluate(
      (k) => (window as DevWindow).__keyflow!.inject([{ kind: k, note: 70, velocity: 0.8 }]),
      kind,
    )
  await press('noteOn')
  await expect(page.getByTestId('held-notes')).toHaveText('B♭4')
  await press('noteOff')

  // the groove as Jam has it is on the list, and any pick here is Learn's own
  await unfold(page).click()
  const own = c.getByRole('combobox', { name: 'This groove' })
  await own.selectOption({ label: 'Neo-soul drift in E minor' })
  await expect(title(page)).toHaveText('Em9')
  await expectViewFitsEverywhere(page, 'on Jam’s transposed groove')
  await own.selectOption({ label: 'Soul groove' })
  await fold(page).click()
  await expect(name(page)).toHaveText('Soul groove in E♭ major')
  await expect(c.getByRole('radiogroup').locator('label')).toHaveText([
    'Imaj7 E♭maj7',
    'vi7 Cm7',
    'ii7 Fm7',
    'V7 B♭7',
    'E♭ major pentatonic',
  ])
  await expectViewFitsEverywhere(page, 'on the soul groove')
  await page.evaluate(() => (location.hash = '#/jam'))
  await expect(groove).toHaveValue('neo-soul-drift')
  await expect(key).toHaveValue('4')
  await expect(jam.locator('.tempo output')).toHaveText('75 BPM')
  await press('noteOn')
  await expect(page.getByTestId('held-notes')).toHaveText('A♯4') // Jam's own spelling again
})

test('a chord picked over one groove gives way when Learn moves to another', async ({ page }) => {
  const c = card(page)
  await c.getByRole('radio', { name: 'D minor pentatonic' }).check()
  // the first set settled and both goals met, the tab still open
  await page.evaluate(
    async (ids) => {
      const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
      const { record } = (window as DevWindow).__keyflow!.items
      for (const id of ids)
        for (const d of [9, 7, 5, 3]) await record(id, 3, good, Date.now() - d * 86_400_000)
    },
    [...SET_1, 'solo:third', 'prog:dorian-vamp:D'],
  )
  await page.evaluate(() => (location.hash = '#/practice'))
  await expect(c).toHaveCount(0)
  await page.evaluate(() => (location.hash = '#/learn'))
  await expect(name(page)).toHaveText('Soul groove in E♭ major') // still folded
  await expect(title(page)).toHaveText('E♭maj7, the Imaj7 chord in E♭ major')
  // unfolded, a chip of the groove keeps it unfolded
  await unfold(page).click()
  await c.getByLabel('Chord or scale').selectOption({ label: 'Major triad' })
  await c.getByRole('radio', { name: 'vi Cm' }).check()
  await c.getByLabel('Chord or scale').selectOption({ label: 'Minor 7th' })
  await expect(fold(page)).toBeVisible()
  await expect(title(page)).toHaveText('Cm7, the vi7 chord in E♭ major')
})

test('Your chart keeps to its key as Jam changes it, and to a chord or scale it has', async ({
  page,
}) => {
  const c = card(page)
  await unfold(page).click()
  await c.getByRole('combobox', { name: 'This groove' }).selectOption({ label: 'Your chart' })
  await fold(page).click()
  const chart = c.getByRole('radiogroup').locator('label')
  const was = await chart.allTextContents()
  await page.evaluate(() => (location.hash = '#/jam'))
  const jam = page.getByTestId('groove')
  await jam.getByRole('combobox', { name: 'Groove' }).selectOption({ label: 'Your chart' })
  await jam.getByRole('combobox', { name: /^Key/ }).selectOption('5 major')
  await page.evaluate(() => (location.hash = '#/learn'))
  await expect(name(page)).toHaveText(/^Your chart in F /)
  // the same chords, read in the new key
  const symbols = (texts: string[]) => texts.slice(0, -1).map((t) => t.trim().split(' ')[1])
  expect(symbols(await chart.allTextContents())).toEqual(symbols(was))

  await page.evaluate(() => (location.hash = '#/jam'))
  await page.getByRole('radio', { name: 'Chart', exact: true }).check()
  await page.locator('#jam-chart-text').fill('| Dm6 | G13 |')
  await page.evaluate(() => (location.hash = '#/learn'))
  await expect(chart).toHaveCount(1) // neither chord is in the library: its scale
  await expect(c.getByRole('radio')).toBeChecked()
})

test('every groove fits folded, with each of its chords and its scale shown', async ({ page }) => {
  test.setTimeout(60_000)
  const c = card(page)
  for (const groove of [
    'Slow jam',
    'Neo-soul drift',
    'Brushes ballad',
    'Medium swing',
    'Minor walk',
  ]) {
    await unfold(page).click()
    await c.getByRole('combobox', { name: 'This groove' }).selectOption({ label: groove })
    await fold(page).click()
    await expect(name(page)).toContainText(groove)
    const chips = c.getByRole('radio')
    for (let i = 0; i < (await chips.count()); i++) {
      await chips.nth(i).check()
      await expectViewFitsEverywhere(page, `with ${await title(page).textContent()}`)
    }
  }
})

test('once Today moves to the second groove, so does Learn', async ({ page }) => {
  await page.evaluate(async (ids) => {
    const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
    const { record } = (window as DevWindow).__keyflow!.items
    const ago = (d: number) => Date.now() - d * 86_400_000
    // the first set settled: half its items, four times over more than two days
    for (const id of ids) for (const d of [9, 7, 5, 3]) await record(id, 3, good, ago(d))
  }, SET_1)
  await page.reload()
  await expect(name(page)).toHaveText('Electro-funk vamp in D minor') // the drills moved, not the blocks
  await page.evaluate(async () => {
    const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
    const { record } = (window as DevWindow).__keyflow!.items
    for (const id of ['solo:third', 'prog:dorian-vamp:D']) await record(id, 3, good)
  })
  await page.reload()
  await expect(name(page)).toHaveText('Soul groove in E♭ major')
  await expect(title(page)).toHaveText('E♭maj7, the Imaj7 chord in E♭ major')
})

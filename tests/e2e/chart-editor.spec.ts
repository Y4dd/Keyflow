import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere, FIT_SIZES } from './fit.ts'
import { wavOf } from './wav.ts'

// The chart editor (P9-T2): bar cells under the waveform show the suggester's guess per bar, and
// accepting, replacing, splitting and applying to similar bars write the chart text the typed field
// holds. The song is synthetic: a click on each beat at 120 bpm from the start, and one triad a bar
// through the real worker, so its guesses come from the same analysis a real song's do.

type DevWindow = Window & { __keyflow?: unknown }

const BPM = 120
const FIRST = 0
const C = [60, 64, 67]
const AM = [57, 60, 64]
const F = [53, 57, 60]
const G = [55, 59, 62]
const BARS = [C, AM, F, G, C, AM, F, G]

function songWav(rate = 22050, bars = BARS): Buffer {
  const beat = 60 / BPM
  const seconds = FIRST + bars.length * 4 * beat + 0.5
  const samples = new Float32Array(Math.round(seconds * rate))
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    const bar = Math.floor((t - FIRST) / (4 * beat))
    const notes = bars[bar]
    if (!notes) continue
    let v = 0
    for (const m of notes) v += Math.sin(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * t)
    samples[i] = (0.12 * v) / notes.length
  }
  for (let b = 0; FIRST + b * beat < seconds; b++) {
    const start = Math.round((FIRST + b * beat) * rate)
    for (let i = 0; i < 0.02 * rate && start + i < samples.length; i++)
      samples[start + i]! +=
        (b % 4 ? 0.4 : 0.9) *
        Math.exp(-i / (0.004 * rate)) *
        Math.sin((2 * Math.PI * 1000 * i) / rate)
  }
  return wavOf(samples, rate)
}

async function openChart(page: Page, bars = BARS) {
  await page.goto('/#/song')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.getByTestId('song-file').setInputFiles({
    name: 'changes.wav',
    mimeType: 'audio/wav',
    buffer: songWav(22050, bars),
  })
  await expect(page.getByTestId('song-tempo').getByRole('spinbutton')).toHaveValue('120.0')
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'C major' })
  const chart = page.getByTestId('song-chart')
  await chart.locator('summary').click()
  await expect(page.getByTestId('chart-cells')).toHaveAttribute('data-status', 'done')
  return chart
}

const cell = (page: Page, bar: number) => page.locator(`.chart-cell[data-bar="${bar}"]`)

// P9-T7: twelve bars of the same song put its placed downbeat 4 ms short of the second bar line;
// the bar line just before 0:00 is still the song's first bar
test('a song that starts on its downbeat keeps its first bar as bar 1', async ({ page }) => {
  await openChart(page, [...BARS, ...BARS.slice(0, 4)])
  await expect(cell(page, 1).locator('.chart-cell-chord')).toHaveText('C')
  // its repeats are named, bar 9 off the strip too
  await page.getByRole('textbox', { name: /^Bar \d+$/ }).press('Enter')
  await expect(
    page.getByRole('button', { name: 'Apply bar 1 to similar bars 5 and 9' }),
  ).toBeVisible()
  type Grid = { __keyflow: { song(): { grid: { offset: number } } } }
  const offset = await page.evaluate(() => (window as unknown as Grid).__keyflow.song().grid.offset)
  expect(Math.abs(offset)).toBeLessThan(0.03)
})

// P13-T5: Hear it plays through the input bus, and only your own playing is counted
test('Hear it over a playing song isn’t counted as your playing', async ({ page }) => {
  test.setTimeout(90_000)
  const chart = await openChart(page, [...BARS, ...BARS])
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  for (let i = 0; i < 6; i++) {
    await chart.getByRole('button', { name: 'Hear it' }).click()
    await page.waitForTimeout(4000)
  }
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.waitForTimeout(500)
  type Dev = { __keyflow: { dump(): Promise<{ plays: unknown[] }> } }
  expect(
    await page.evaluate(async () => (await (window as unknown as Dev).__keyflow.dump()).plays),
  ).toEqual([])
})

// a repeat beyond two is counted, and the bar's edits stay one line with the longest offer
test('Apply to similar names the bars it writes', async ({ page }) => {
  await openChart(page, [...BARS, ...BARS, ...BARS.slice(0, 4)])
  await page.getByRole('textbox', { name: /^Bar \d+$/ }).press('Enter')
  await expect(
    page.getByRole('button', { name: 'Apply bar 1 to similar bars 5, 9 and 2 more' }),
  ).toBeVisible()
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    expect((await page.locator('.chart-edit').boundingBox())!.height).toBeLessThan(44)
  }
})

test('the cells write the chart: accept, replace, split and apply to similar bars', async ({
  page,
}) => {
  const chart = await openChart(page)
  const field = chart.getByRole('textbox', { name: 'Chords' })
  const bar = chart.getByRole('textbox', { name: /^Bar \d+$/ })

  // every bar a guess, nothing written; the guesses are the song's chords
  await expect(page.locator('.chart-cell')).toHaveCount(8)
  await expect(page.locator('.chart-cell[data-written="true"]')).toHaveCount(0)
  for (const [i, name] of ['C', 'Am', 'F', 'G'].entries())
    await expect(cell(page, i + 1).locator('.chart-cell-chord')).toHaveText(name)
  await expect(field).toHaveValue('')
  // the empty chart's one line names the quicker path, the guesses
  await expect(chart.locator('#song-chart-line')).toHaveText(
    'Sharper guesses first, then Use all, or click a guess to write it.',
  )
  expect((await page.locator('.chart-text').boundingBox())!.height).toBeLessThan(44)

  // the field says the bar's chord, a guess or written, as the cells' names do
  await expect(bar).toHaveAccessibleDescription('Bar 1: C, a guess')

  // Enter accepts bar 1's guess and moves on; its repeat, bar 5, is offered
  await bar.press('Enter')
  await expect(bar).toHaveAccessibleDescription('Bar 2: Am, a guess')
  await expect(field).toHaveValue('| C |')
  await expect(cell(page, 1)).toHaveAttribute('data-written', 'true')
  await expect(bar).toHaveAccessibleName('Bar 2')
  await chart.getByRole('button', { name: 'Apply bar 1 to similar bar 5' }).click()
  await expect(field).toHaveValue('| C |  |  |  | C |')
  await expect(cell(page, 5)).toHaveAttribute('data-written', 'true')

  // a guess differs from a written bar by more than colour (P9-T8): its edge, fill and weight,
  // and its confidence is a length along its foot
  const look = (bar: number) =>
    cell(page, bar).evaluate((el) => {
      const s = getComputedStyle(el)
      const meter = getComputedStyle(el, '::after')
      return {
        edge: s.borderTopStyle,
        fill: s.backgroundColor,
        weight: s.fontWeight,
        meter: meter.content === 'none' ? 0 : parseFloat(meter.width),
        room: el.clientWidth - 8,
        conf: Number(el.style.getPropertyValue('--conf') || 1),
      }
    })
  const written = await look(1)
  const guess = await look(3)
  expect(written).toMatchObject({ edge: 'solid', weight: '600', meter: 0 })
  expect(written.fill).not.toBe('rgba(0, 0, 0, 0)')
  expect(guess).toMatchObject({ edge: 'dashed', fill: 'rgba(0, 0, 0, 0)', weight: '400' })
  expect(guess.conf).toBeGreaterThan(0)
  expect(guess.meter).toBeCloseTo(guess.room * guess.conf, 0)

  // a click accepts a guess too
  await cell(page, 2).click()
  await expect(field).toHaveValue('| C | Am |  |  | C |')
  await expect(bar).toBeFocused()
  await expect(bar).toHaveAccessibleDescription('Bar 2: Am') // written now

  // typing replaces it; ← and → move between bars while nothing is typed
  await bar.press('ArrowRight')
  await expect(bar).toHaveAccessibleName('Bar 3')
  await bar.fill('Fmaj7')
  await bar.press('Enter')
  await expect(field).toHaveValue('| C | Am | Fmaj7 |  | C |')
  await expect(cell(page, 3).locator('.chart-cell-chord')).toHaveText('Fmaj7')

  // the two runners-up are a press away
  await expect(bar).toHaveAccessibleName('Bar 4')
  const alternates = chart.locator('.chart-alt')
  await expect(alternates).toHaveCount(2)
  const alternate = (await alternates.first().textContent())!
  await alternates.first().click()
  await expect(field).toHaveValue(`| C | Am | Fmaj7 | ${alternate} | C |`)

  // a bar splits at a beat for two chords; the second is retyped like any
  await bar.press('ArrowLeft')
  await bar.press('ArrowLeft')
  await expect(bar).toHaveAccessibleName('Bar 2')
  await chart.getByLabel('Change on').selectOption({ label: 'beat 3' })
  const split = (await field.inputValue()).split('|')[2]!.trim().split(' ')
  expect(split).toHaveLength(2)
  expect(split[0]).toBe('Am')
  await expect(cell(page, 2).locator('.chart-cell-chord')).toHaveCount(2)
  await bar.fill('Am D7')
  await bar.press('Enter')
  await expect(field).toHaveValue(`| C | Am D7 | Fmaj7 | ${alternate} | C |`)
  // on beat 2 and back to one chord
  await bar.press('ArrowLeft')
  await chart.getByLabel('Change on').selectOption({ label: 'beat 2' })
  await expect(field).toHaveValue(`| C | Am D7 % % | Fmaj7 | ${alternate} | C |`)
  await chart.getByLabel('Change on').selectOption({ label: 'no change' })
  await expect(field).toHaveValue(`| C | Am | Fmaj7 | ${alternate} | C |`)

  // the typed field and the cells stay in step
  await field.fill('| Dm7 | G7 |')
  await expect(cell(page, 1).locator('.chart-cell-chord')).toHaveText('Dm7')
  await expect(cell(page, 2).locator('.chart-cell-chord')).toHaveText('G7')
  await expect(cell(page, 3)).toHaveAttribute('data-written', 'false')
  await expect(chart).toContainText(
    '2 bars from the grid’s first bar line, then again from the top.',
  )
})

// P14-T9: every guess at once, in one press, and back in one
test('Use all writes every guess around the bars you wrote, and Undo takes them back', async ({
  page,
}) => {
  const chart = await openChart(page)
  const field = chart.getByRole('textbox', { name: 'Chords' })
  const bar = chart.getByRole('textbox', { name: /^Bar \d+$/ })
  const all = chart.locator('.chart-all')
  // the steps in order: sharper guesses with their size, then Use all, then the bars
  expect(
    await page
      .locator('.chart-cells > button')
      .evaluateAll((b) => b.slice(0, 2).map((x) => x.textContent)),
  ).toEqual(['Sharper guesses (18 MB)', 'Use all'])
  const left = () => cell(page, 1).evaluate((c) => c.getBoundingClientRect().left)
  const before = await left()

  await field.fill('| | Dm7 |')
  await all.click()
  await expect(field).toHaveValue('| C | Dm7 | F | G | C | Am | F | G |')
  await expect(page.locator('.chart-cell[data-written="true"]')).toHaveCount(8)
  await expect(chart).toContainText('8 bars from the grid’s first bar line')
  await expect(all).toHaveText('Undo')
  expect(await left()).toBe(before) // nothing moves
  await all.click()
  await expect(field).toHaveValue('| | Dm7 |')
  await expect(all).toHaveText('Use all')

  // an edit after it is the learner's: no Undo to lose it with, and nothing left to use
  await all.click()
  await bar.fill('Cmaj7')
  await bar.press('Enter')
  await expect(field).toHaveValue('| Cmaj7 | Dm7 | F | G | C | Am | F | G |')
  await expect(all).toHaveText('Use all')
  await expect(all).toBeDisabled()
})

test('the editor sits between the waveform and the controls, and keeps the waveform', async ({
  page,
}) => {
  const chart = await openChart(page)
  // the waveform seeks with the panel open, and marks the strip's bars
  const wave = page.getByTestId('song-wave')
  await wave.click({ position: { x: 20, y: 40 } })
  await expect(chart).toHaveAttribute('open', '')
  // the offer at its longest, so the row is measured as wide as it gets
  await chart.getByRole('textbox', { name: /^Bar \d+$/ }).press('Enter')
  await expect(chart.getByRole('button', { name: /^Apply bar 1/ })).toBeVisible()
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    const waveBox = (await wave.boundingBox())!
    const body = (await page.locator('.song-chart-body').boundingBox())!
    expect(body.y, `${size.width}×${size.height}`).toBeGreaterThanOrEqual(
      waveBox.y + waveBox.height,
    )
    // one line per row: the cells, the bar's edits, the typed field
    for (const row of ['.chart-cells', '.chart-edit', '.chart-text']) {
      expect((await page.locator(row).boundingBox())!.height, row).toBeLessThan(44)
      expect(
        await page.locator(row).evaluate((e) => e.scrollWidth <= e.clientWidth),
        `${row} overflows`,
      ).toBe(true)
    }
  }
  await expectViewFitsEverywhere(page, 'with the chart editor open')

  // the offer goes once the text changes under it, so it can't overwrite a typed bar
  const field = chart.getByRole('textbox', { name: 'Chords' })
  await field.fill('| C |  |  |  | Bb7 |')
  await expect(chart.getByRole('button', { name: /^Apply bar 1/ })).toBeHidden()
  // a | typed in a bar's field stays in that bar
  const bar = chart.getByRole('textbox', { name: /^Bar \d+$/ })
  await bar.fill('Dm | G7')
  await bar.press('Enter')
  await expect(field).toHaveValue('| C | Dm G7 |  |  | Bb7 |')

  // Hear it plays the bar; Record stops it, so its notes stay out of the take
  await bar.press('ArrowLeft')
  await chart.getByRole('button', { name: 'Hear it' }).click()
  await expect(chart.getByRole('button', { name: 'Stop' })).toBeVisible()
  await page.getByRole('button', { name: 'Record' }).click()
  await expect(chart.getByRole('button', { name: 'Hear it' })).toBeDisabled()
  await page.getByRole('button', { name: 'Save take' }).click()
})

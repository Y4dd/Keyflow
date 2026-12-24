import { expect, test, type Page } from '@playwright/test'
import { wavOf } from './wav.ts'

// P9-T4: the chord model loads only when asked, from Keyflow's own site, runs in its worker on a
// song, and leaves the in-house suggestions standing when it can't load. A synthetic song of
// harmonic tones (A minor, Dm, E, A minor at 100 BPM, a bar each, twice) over a bass root.

interface Bar {
  start: number
  segments: { beat: number; chords: { root: number; quality: string; confidence: number }[] }[]
}
type DevWindow = Window & {
  __keyflow?: {
    chords(): Bar[] | null
    chordModel: { status(): string }
  }
}

function synthetic(): Buffer {
  const rate = 44100
  const [bpm, bars] = [100, 8]
  const bar = (4 * 60) / bpm
  const chords = [
    [57, 60, 64],
    [62, 65, 69],
    [64, 68, 71],
    [57, 60, 64],
  ]
  const samples = new Float32Array(Math.ceil(bars * bar * rate))
  const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    const notes = chords[Math.floor(t / bar) % 4]!
    let v = 0
    // a few harmonics, softer up the series, and the root two octaves down
    for (const m of [...notes, notes[0]! - 24])
      for (let h = 1; h <= 4; h++) v += Math.sin(2 * Math.PI * hz(m) * h * t) / (h * h)
    samples[i] = 0.12 * v
  }
  return wavOf(samples, rate)
}

const dev = (page: Page) =>
  page.evaluate(() => (window as DevWindow).__keyflow!.chordModel.status())

async function loadSong(page: Page) {
  await page.goto('/#/song')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page
    .getByTestId('song-file')
    .setInputFiles({ name: 'model.wav', mimeType: 'audio/wav', buffer: synthetic() })
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.chords() !== null)
}

const MODEL = /\/models\/chordmini-8ab85fc\/chordnet\.onnx$/

test('the editor asks for the chord model, loaded then from our own site, and shows its guesses', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const fetched: string[] = []
  page.on('request', (r) => fetched.push(new URL(r.url()).pathname))
  await loadSong(page)
  // nothing of the model before the ask: not its worker, ORT's wasm or the weights
  expect(fetched.filter((p) => /songChordModel|\.wasm$|\.onnx$/.test(p))).toEqual([])
  expect(await dev(page)).toBe('idle')
  const inHouse = await page.evaluate(() =>
    JSON.stringify((window as DevWindow).__keyflow!.chords()),
  )

  // the ask, in the Chords editor
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'A minor' })
  await page.getByTestId('song-chart').locator('summary').click()
  const ask = page.getByRole('button', { name: 'Sharper guesses' })
  // its cost as Pages sends it, gzipped (P9-T9)
  await expect(ask).toHaveText('Sharper guesses (18 MB)')
  await expect(ask).toHaveAttribute('title', /an 18 MB download the first time/)
  // the cells keep their width through every state of the ask
  const width = () =>
    page
      .locator('.chart-cell')
      .first()
      .evaluate((c) => c.getBoundingClientRect().width)
  const wide = await width()
  // Use all before the model has answered, around a bar the user wrote (P14-T9)
  const field = page.getByRole('textbox', { name: 'Chords' })
  const all = page.locator('.chart-all')
  await field.fill('| | G7 |')
  await all.click()
  const used = await field.inputValue()
  await expect(all).toHaveText('Undo')
  await ask.click()
  await expect(page.getByRole('button', { name: 'Listening…' })).toBeDisabled()
  expect(await width()).toBe(wide)
  // the chart's line says what the model is doing, then that it answered, until the chart changes
  const line = page.locator('#song-chart-line')
  await expect(line).toHaveText(
    'The chord model is listening, about 10 s (an 18 MB download the first time).',
  )
  // the longest of its lines keeps the typed field's row one line at 1280×720
  expect((await page.locator('.chart-text').boundingBox())!.height).toBeLessThan(44)
  await expect.poll(() => dev(page), { timeout: 90_000 }).toBe('done')
  await expect(ask).toBeHidden()
  await expect(line).toHaveText(
    'The chord model’s guesses are in. Use all keeps the bars you wrote.',
  )
  // its guesses take the place of the ones Use all wrote, not of the user's bar; and back
  await all.click()
  await expect(field).not.toHaveValue(used)
  await expect(field).toHaveValue(/^\| [^|]+ \| G7 \| [^|]+ \|/)
  await all.click()
  await expect(field).toHaveValue('| | G7 |')
  await expect(page.locator('.chart-model')).toHaveText('The model’s guesses')
  expect(await width()).toBe(wide)
  await field.fill('| Am |')
  await expect(line).not.toContainText('chord model')
  await field.fill('')
  // the cells now show the model's bars: a guess in every bar
  expect(
    await page.evaluate(() => JSON.stringify((window as DevWindow).__keyflow!.chords())),
  ).not.toBe(inHouse)
  for (const label of await page
    .locator('.chart-cell')
    .evaluateAll((cells) => cells.map((c) => c.getAttribute('aria-label'))))
    expect(label).toMatch(/, a guess$/)
  // the weights from this site, kept for next time
  const cached = await page.evaluate(async () =>
    (await (await caches.open('keyflow-models')).keys()).map((r) => new URL(r.url).pathname),
  )
  expect(cached.some((p) => MODEL.test(p))).toBe(true)
  expect(cached.every((p) => p.startsWith('/models/'))).toBe(true)

  // another song starts without the model's answer: the in-house guesses, and the ask again
  await page.getByTestId('song-chart').locator('summary').click() // closed, as a song is loaded
  await page
    .getByTestId('song-file')
    .setInputFiles({ name: 'again.wav', mimeType: 'audio/wav', buffer: synthetic() })
  await expect.poll(() => dev(page)).toBe('idle')
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.chords() !== null)
  expect(await page.evaluate(() => JSON.stringify((window as DevWindow).__keyflow!.chords()))).toBe(
    inHouse,
  )
})

// P14-T9: bar 3 is an E to both, so its sharper guess changes nothing
test('with nothing for the sharper guesses to change, Use all still undoes and isn’t offered', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await loadSong(page)
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'A minor' })
  await page.getByTestId('song-chart').locator('summary').click()
  const field = page.getByRole('textbox', { name: 'Chords' })
  const all = page.locator('.chart-all')
  const line = page.locator('#song-chart-line')
  const mine = '| Am | G7 |  | C | C | C | C | C | C |'
  await field.fill(mine)
  await all.click()
  await page.getByRole('button', { name: 'Sharper guesses' }).click()
  await expect.poll(() => dev(page), { timeout: 90_000 }).toBe('done')
  await expect(field).toHaveValue(mine.replace('|  |', '| E |'))
  await expect(all).toHaveText('Undo')
  await all.click()
  await expect(field).toHaveValue(mine)

  // every bar written by hand: the line doesn't send the learner to a button that's off
  await page.getByTestId('song-chart').locator('summary').click()
  await page
    .getByTestId('song-file')
    .setInputFiles({ name: 'again.wav', mimeType: 'audio/wav', buffer: synthetic() })
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.chords() !== null)
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'A minor' })
  await page.getByTestId('song-chart').locator('summary').click()
  await field.fill(mine.replace('|  |', '| C |'))
  await page.getByRole('button', { name: 'Sharper guesses' }).click()
  await expect.poll(() => dev(page), { timeout: 90_000 }).toBe('done')
  await expect(line).toHaveText('The chord model’s guesses are in.')
  await expect(all).toBeDisabled()
})

test('without the model, the in-house suggestions stand', async ({ page }) => {
  test.setTimeout(60_000)
  await page.route(MODEL, (r) => r.abort())
  await loadSong(page)
  const before = await page.evaluate(() =>
    JSON.stringify((window as DevWindow).__keyflow!.chords()),
  )
  await page.getByTestId('song-chart').locator('summary').click()
  const width = () =>
    page
      .locator('.chart-cell')
      .first()
      .evaluate((c) => c.getBoundingClientRect().width)
  const wide = await width()
  await page.getByRole('button', { name: 'Sharper guesses' }).click()
  await expect.poll(() => dev(page), { timeout: 30_000 }).toBe('error')
  await expect(page.getByRole('button', { name: 'Sharper guesses again' })).toBeEnabled()
  expect(await width()).toBe(wide) // the longest label fits the ask's width
  await expect(page.locator('#song-chart-line')).toHaveText(
    'The chord model couldn’t run, so these guesses stay; Sharper guesses tries again.',
  )
  expect((await page.locator('.chart-text').boundingBox())!.height).toBeLessThan(44)
  expect(await page.evaluate(() => JSON.stringify((window as DevWindow).__keyflow!.chords()))).toBe(
    before,
  )
})

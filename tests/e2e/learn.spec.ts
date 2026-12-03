import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

// The chord and scale library (P2-T10): the marked notes, each inversion, a key's chords, Hear it
// through the input bus, and Drill this opening the item shown in Practice. Which notes, degrees
// and names an entry has is unit-tested against tonal (src/practice/library.test.ts).

interface BusEvent {
  kind: string
  note?: number
}
interface DevApi {
  subscribe(listener: (e: BusEvent) => void): () => void
  audio: { heldCount(): number }
}
type DevWindow = Window & { __keyflow?: DevApi; __heard?: number[]; __held?: Set<number> }

const card = (page: Page) => page.getByTestId('learn')
const marked = (page: Page) =>
  card(page)
    .locator('[data-note]')
    .evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-note'))))

test.beforeEach(async ({ page }) => {
  await page.goto('/#/learn')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await expect(card(page)).toBeVisible()
})

test('a chord, its inversions and its key’s chords, with the keys in view', async ({ page }) => {
  const c = card(page)
  // the groove's key until one is picked here, showing its home chord
  await expect(page.getByTestId('learn-title')).toHaveText('Dm, the i chord in D minor')
  await c.getByRole('radio', { name: 'E', exact: true }).check()
  // its bass would be E3, under the default split: lifted an octave to the main sound
  expect(await marked(page)).toEqual([64, 67, 71])
  await c.getByRole('radio', { name: 'E♭' }).check()
  await expect(page.getByTestId('learn-title')).toHaveText('E♭m, the i chord in E♭ minor')
  expect(await marked(page)).toEqual([63, 66, 70])
  await c.getByRole('radio', { name: '1st' }).check()
  await expect(page.getByTestId('learn-title')).toHaveText(
    'E♭m, 1st inversion, the i chord in E♭ minor',
  )
  expect((await marked(page)).map((n) => n % 12)).toEqual([6, 10, 3]) // G♭ in the bass
  await c.getByRole('radio', { name: '2nd' }).press('ArrowLeft') // native radios step with arrows
  await expect(c.getByRole('radio', { name: '1st' })).toBeChecked()
  await expect(c.getByRole('radio', { name: '3rd' })).toHaveCount(0) // a triad has three
  await c.getByLabel('Chord or scale').selectOption({ label: 'Major triad' })
  await expect(page.getByTestId('learn-title')).toHaveText('E♭ major') // not in E♭ minor

  await expect(c.getByRole('button', { name: 'Drill this' })).toBeInViewport({ ratio: 1 })
  await expect(page.locator('canvas.piano-canvas')).toBeInViewport({ ratio: 1 })
})

test('the key stays while you walk its chords', async ({ page }) => {
  const c = card(page)
  const title = page.getByTestId('learn-title')
  // toHaveText, not allTextContents(): that read, then the row unmounting for a scale, crashed
  // the Firefox page under Playwright every run (not the app's CSS; the clicks alone pass)
  const chords = c.getByRole('radiogroup', { name: 'In C minor' }).locator('label')
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await expect(title).toHaveText('Cm, the i chord in C minor')
  const seven = ['i Cm', 'ii° D°', '♭III E♭', 'iv Fm', 'v Gm', '♭VI A♭', '♭VII B♭']
  await expect(chords).toHaveText(seven)

  await c.getByRole('radio', { name: /^iv / }).check()
  await expect(title).toHaveText('Fm, the iv chord in C minor')
  expect((await marked(page)).map((n) => n % 12)).toEqual([5, 8, 0])
  await expect(c.getByRole('radio', { name: 'C', exact: true })).toBeChecked()
  await expect(c.getByRole('radio', { name: 'Minor' })).toBeChecked()
  await expect(chords).toHaveText(seven)

  await c.getByRole('radio', { name: /^iv / }).press('ArrowRight')
  await expect(title).toHaveText('Gm, the v chord in C minor')
  await c.getByRole('radio', { name: /^v / }).press('7')
  await expect(title).toHaveText('B♭, the ♭VII chord in C minor')
  await expect(c.getByRole('radio', { name: /^♭VII / })).toBeFocused()
  await c.getByRole('radio', { name: /^♭VII / }).press('1')
  await expect(title).toHaveText('Cm, the i chord in C minor')

  // a new key keeps the degree shown; a scale sits on the key's tonic and shows no key chords
  await c.getByRole('radio', { name: /^iv / }).check()
  await c.getByRole('radio', { name: 'Major' }).check()
  await expect(title).toHaveText('F, the IV chord in C major')
  await c.getByRole('radio', { name: 'D', exact: true }).check()
  await expect(title).toHaveText('G, the IV chord in D major')
  await c.getByLabel('Chord or scale').selectOption({ label: 'Major pentatonic' })
  await expect(title).toHaveText('D major pentatonic')
  await expect(c.getByText('In D major')).toHaveCount(0)

  // Drill this still opens the curriculum's item for what's shown
  await c.getByLabel('Chord or scale').selectOption({ label: 'Minor triad' })
  await expect(title).toHaveText('D minor') // not one of D major's chords
  await c.getByRole('radio', { name: /^vi / }).check()
  await expect(title).toHaveText('Bm, the vi chord in D major')
  await c.getByRole('button', { name: 'Drill this' }).click()
  await expect(page.locator('[data-item]')).toHaveAttribute('data-item', 'chord:B:min:root')
})

test('Hear it plays the chord block then broken, and leaving stops it', async ({ page }) => {
  await page.evaluate(() => {
    const w = window as DevWindow
    w.__heard = []
    w.__held = new Set()
    w.__keyflow!.subscribe((e) => {
      if (e.kind === 'noteOn') {
        w.__heard!.push(e.note!)
        w.__held!.add(e.note!)
      } else if (e.kind === 'noteOff') w.__held!.delete(e.note!)
    })
  })
  const c = card(page)
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await c.getByLabel('Chord or scale').selectOption({ label: 'Major triad' })
  const notes = await marked(page)
  await c.getByRole('button', { name: 'Hear it' }).click()
  await expect(c.getByRole('button', { name: 'Stop' })).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => (window as DevWindow).__heard), { timeout: 8000 })
    .toEqual([...notes, ...notes])
  await expect(c.getByRole('button', { name: 'Hear it' })).toBeVisible()

  // a scale, left halfway: nothing stays held
  await c.getByLabel('Chord or scale').selectOption({ label: 'Minor pentatonic' })
  await c.getByRole('button', { name: 'Hear it' }).click()
  await expect
    .poll(() => page.evaluate(() => (window as DevWindow).__heard!.length))
    .toBeGreaterThan(8)
  await page.getByRole('link', { name: 'Jam', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as DevWindow).__held!.size)).toBe(0)
  await expect(page.locator('[data-view="jam"]')).toBeVisible()
})

test('Drill this opens the item shown in Practice; Back to Learn comes back', async ({ page }) => {
  const c = card(page)
  await c.getByRole('radio', { name: 'G', exact: true }).check()
  await c.getByLabel('Chord or scale').selectOption({ label: 'Dominant 7th' })
  await c.getByRole('radio', { name: '3rd' }).check()
  await c.getByRole('button', { name: 'Drill this' }).click()
  await expect(page).toHaveURL(/#\/practice$/)
  await expect(page.getByTestId('drill-prompt')).toHaveText('G7, 3rd inversion')
  await expect(page.locator('[data-item]')).toHaveAttribute('data-item', 'chord:G:7:inv3')
  await page.getByRole('button', { name: 'Back to Learn' }).click()
  await expect(page).toHaveURL(/#\/learn$/)
  await expect(page.getByTestId('learn-title')).toHaveText('G7, 3rd inversion') // still there
})

test('a drill from Learn has one exit, and Escape goes back to Learn', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Drill this chord' }).click()
  await expect(page).toHaveURL(/#\/practice$/)
  await expect(page.locator('.stage-bar').getByRole('button')).toHaveText([/^Back to Learn/])
  await expect(page.getByRole('button', { name: /End session/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#\/learn$/)
  await expect(page.getByTestId('drill-prompt')).toHaveCount(0)
})

test('Drill this over a paused session drills that item alone, and the session ends', async ({
  page,
}) => {
  await page.evaluate(() => (location.hash = '#/practice'))
  await page.getByRole('button', { name: 'Start today’s session' }).click()
  await expect(page.getByTestId('session-count')).toHaveText(/^Session: 1 of/)
  await page.evaluate(() => (location.hash = '#/learn')) // the session pauses
  await card(page).getByRole('button', { name: 'Drill this' }).click()
  await expect(page).toHaveURL(/#\/practice$/)
  await expect(page.locator('[data-item]')).toHaveAttribute('data-item', /^chord:D:min:/)
  await expect(page.getByTestId('session-count')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Back to Learn' })).toBeVisible()
})

// P2-T24: one card and no tab, so Learn fits the view with a triad and with a 7th (four
// inversions), at both sizes and every keyboard height of the taste round.
test('Learn fits the view with a triad and a 7th, its card named but untabbed', async ({
  page,
}) => {
  const c = card(page)
  await expect(c).toHaveAccessibleName('Learn')
  await expect(c.locator('.tab')).toHaveCount(0)
  await expectViewFitsEverywhere(page, 'with a triad')
  await c.getByLabel('Chord or scale').selectOption({ label: 'Minor 7th' })
  await c.getByRole('radio', { name: '3rd' }).check()
  await expectViewFitsEverywhere(page, 'with a 7th')
})

// The readout spells by Learn's key while Learn shows (P2-T28): G♭ in E♭ minor, where the groove's
// D minor would say F♯, and the numeral is in Learn's key.
test('the readout spells by Learn’s key', async ({ page }) => {
  await card(page).getByRole('radio', { name: 'E♭' }).check()
  await page.evaluate(() =>
    (
      window as Window & { __keyflow?: { inject(e: Record<string, unknown>[]): Promise<void> } }
    ).__keyflow!.inject([
      { kind: 'noteOn', note: 63, velocity: 0.8 },
      { kind: 'noteOn', note: 66, velocity: 0.8 },
      { kind: 'noteOn', note: 70, velocity: 0.8 },
    ]),
  )
  await expect(page.getByTestId('held-notes')).toHaveText('E♭4 G♭4 B♭4')
  await expect(page.getByTestId('chord-name')).toHaveText('E♭m · i')
})

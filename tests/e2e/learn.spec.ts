import { expect, test, type Page } from '@playwright/test'
import { expectTextFont, expectViewFitsEverywhere, FIT_SIZES } from './fit.ts'

// The chord and scale library (P2-T10): the marked notes, each inversion, a key's chords, Hear it
// through the input bus, and Drill this opening the item shown in Practice. Which notes, degrees
// and names an entry has is unit-tested against tonal (src/practice/library.test.ts). Each test starts
// unfolded, on the key's own triad; how Learn opens is learn-groove.spec.ts (P13-T12).

interface BusEvent {
  kind: string
  note?: number
}
interface DevApi {
  subscribe(listener: (e: BusEvent) => void): () => void
  audio: { heldCount(): number }
  inject(events: unknown[]): Promise<void>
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
  await card(page).getByRole('button', { name: 'All keys and voicings' }).click()
  await card(page).getByLabel('Chord or scale').selectOption({ label: 'Minor triad' })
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
  await expect(c.getByRole('radio', { name: 'Minor', exact: true })).toBeChecked()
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
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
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
  await expect(page.getByTestId('learn-title')).toHaveText(
    'G7, 3rd inversion, the I7 chord in G minor', // still there, and I7 in G minor (P8-T3)
  )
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
  // P4-T11's worst cases: a two-line title over the longest in-key explanation, and a scale
  // whose seven tones wrap (a groove's 9th has its own fit test below)
  await c.getByRole('radio', { name: 'iiø7' }).check()
  await c.getByRole('radio', { name: '3rd' }).check()
  await expect(page.getByTestId('learn-explain')).toContainText('the 7th, D, is lowest.')
  await expectViewFitsEverywhere(page, 'with a half-diminished 7th in 3rd inversion')
  // the longest title over it: E♯m7♭5 in F♯ major
  await c.getByRole('radio', { name: 'F♯', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c.getByRole('radio', { name: 'viiø7' }).check()
  await c.getByRole('radio', { name: '3rd' }).check()
  await expect(page.getByTestId('learn-title')).toHaveText(
    'E♯m7♭5, 3rd inversion, the viiø7 chord in F♯ major',
  )
  await expectViewFitsEverywhere(page, 'with E♯m7♭5 in 3rd inversion')
  await c.getByLabel('Chord or scale').selectOption({ label: 'Blues' })
  await expectViewFitsEverywhere(page, 'with the blues scale')
})

// P4-T11: how the chord or scale is built, under its notes, with each degree in its tag's colour
// and the keys counted up from the root (P4-T20). The words themselves are unit-tested (library.test.ts).
test('Learn explains how the chord or scale is built', async ({ page }) => {
  const c = card(page)
  await expect(page.getByTestId('learn-explain')).toHaveText(
    'Minor: 3 and 7 keys up from the root, the 1st, 3rd and 5th of D major, with the 3rd one key down (F, not F♯). Root position: the root, D, is lowest. On the white keys alone, D, E and A are minor.',
  )
  await expect(c.locator('.learn-tones [data-degree]')).toHaveText(['R', '♭3', '5'])
  // the sticker is the tag's own colour token
  const fill = await c
    .locator('.learn-tones [data-degree="3"]')
    .evaluate((el) => getComputedStyle(el).backgroundColor)
  const token = await page.evaluate(() => {
    const probe = document.createElement('i')
    probe.style.color = 'var(--deg-3)'
    document.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  })
  expect(fill).toBe(token)
  await c.getByRole('radio', { name: '1st' }).check()
  await expect(page.getByTestId('learn-explain')).toContainText(
    '1st inversion: the 3rd, F, is lowest.',
  )
  await c.getByLabel('Chord or scale').selectOption({ label: 'Minor' })
  await expect(page.getByTestId('learn-explain')).toContainText(
    '2, 3, 5, 7, 8, 10 and 12 keys up from the root.',
  )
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

// P3-T9: the groove's own chords, in its key, shown without moving Learn's key; a 7th turns the
// key's row into its diatonic 7ths, and a groove's 9th fits the view too.
test('This groove shows the groove’s chords and keeps Learn’s key', async ({ page }) => {
  const c = card(page)
  const title = page.getByTestId('learn-title')
  const groove = c.getByRole('radiogroup', { name: 'This groove, in D minor' })
  await expect(groove.locator('label')).toHaveText(['i7 Dm7', 'IV7 G7', 'D minor pentatonic'])

  await c.getByRole('radio', { name: 'C', exact: true }).check() // Learn's key: C minor
  await groove.getByRole('radio', { name: /^IV7 / }).check()
  await expect(title).toHaveText('G7') // not one of C minor's 7ths
  await expect(c.getByLabel('Chord or scale')).toHaveValue('chord:7')
  await expect(c.getByRole('radio', { name: 'C', exact: true })).toBeChecked()
  await expect(c.getByRole('radiogroup', { name: 'In C minor' }).locator('label')).toHaveText([
    'i7 Cm7',
    'iiø7 Dm7♭5',
    '♭IIImaj7 E♭maj7',
    'iv7 Fm7',
    'v7 Gm7',
    '♭VImaj7 A♭maj7',
    '♭VII7 B♭7',
  ])
  await c.getByRole('radio', { name: 'D', exact: true }).check()
  await groove.getByRole('radio', { name: /^i7 / }).check()
  await expect(title).toHaveText('Dm7, the i7 chord in D minor')
  await expect(c.getByRole('radio', { name: /^i7 Dm7/ })).toHaveCount(2) // both rows, both checked
  for (const r of await c.getByRole('radio', { name: /^i7 Dm7/ }).all())
    await expect(r).toBeChecked()
  // a new key keeps the 7th's degree
  await c.getByRole('radio', { name: 'E', exact: true }).check()
  await expect(title).toHaveText('Em7, the i7 chord in E minor')
})

// P3-T14: the row picks its own groove, which is Learn's alone (P13-T12); with no key picked in
// Learn, its key follows the groove.
test('a groove’s 9th shows in Learn, listed in the select, and Learn still fits', async ({
  page,
}) => {
  const c = card(page)
  await c.getByRole('combobox', { name: 'This groove' }).selectOption({ label: 'Neo-soul drift' })
  await expect(c.getByRole('combobox', { name: 'This groove' })).not.toBeFocused()
  await expect(c.getByRole('radio', { name: 'F', exact: true })).toBeChecked()
  const groove = c.getByRole('radiogroup', { name: 'This groove, in F minor' })
  await expect(groove.locator('label')).toHaveText([
    'i9 Fm9',
    'iv9 B♭m9',
    '♭VImaj7 D♭maj7',
    '♭VII9 E♭9',
    'F minor pentatonic',
  ])
  await expect(page.getByTestId('learn-title')).toHaveText('Fm9') // its first chord
  await groove.getByRole('radio', { name: /^♭VII9 / }).check()
  await expect(page.getByTestId('learn-title')).toHaveText('E♭9')
  await expect(c.getByLabel('Chord or scale').locator('option:checked')).toHaveText('Dominant 9th')
  expect((await marked(page)).length).toBe(5)
  await expectViewFitsEverywhere(page, 'with a groove’s 9th')
  await page.evaluate(() => (location.hash = '#/jam'))
  await expect(page.getByTestId('groove').getByRole('combobox', { name: 'Groove' })).toHaveValue(
    'electro-funk-vamp',
  )
})

test('a picked key stays when the row changes the groove', async ({ page }) => {
  const c = card(page)
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await c.getByRole('combobox', { name: 'This groove' }).selectOption({ label: 'Neo-soul drift' })
  await expect(c.getByRole('radiogroup', { name: 'This groove, in F minor' })).toBeVisible()
  await expect(c.getByRole('radio', { name: 'C', exact: true })).toBeChecked()
})

test('picking a groove here leaves a take being recorded on its own', async ({ page }) => {
  await page.goto('/#/jam') // the press that unfolded Learn started sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.getByTestId('groove').getByRole('button', { name: 'Record', exact: true }).click()
  await page.evaluate(() => (location.hash = '#/learn'))
  const own = card(page).getByRole('combobox', { name: 'This groove' })
  await own.selectOption({ label: 'Neo-soul drift' })
  await expect(
    card(page).getByRole('radiogroup', { name: 'This groove, in F minor' }),
  ).toBeVisible()
  // Comp it would change the take's groove, so it waits
  await card(page).getByLabel('Chord or scale').selectOption({ label: 'Minor triad' })
  await card(page)
    .getByRole('button', { name: /^In \d+ progressions?$/ })
    .click()
  await expect(card(page).getByRole('button', { name: /^Comp .* in F minor$/ })).toBeDisabled()
  await page.evaluate(() => (location.hash = '#/jam'))
  await page.getByTestId('groove').getByRole('button', { name: 'Save take' }).click()
  await expect(page.getByTestId('groove').getByRole('combobox', { name: 'Groove' })).toHaveValue(
    'electro-funk-vamp',
  )
})

// A 7-note scale and its octave hold one line at 1280 (the P4-T9 audit), the widest names too:
// D♭ minor, all flats, with ♭3, ♭6 and ♭7.
test('the widest scale row holds one line at 1280', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const c = card(page)
  await c.getByLabel('Chord or scale').selectOption({ label: 'Minor' })
  await c.getByRole('radio', { name: 'D♭', exact: true }).check()
  const notes = c.locator('.learn-tones > li')
  await expect(notes).toHaveCount(8)
  const tops = await notes.evaluateAll((ls) =>
    ls.map((l) => Math.round(l.getBoundingClientRect().top)),
  )
  expect(new Set(tops).size, 'one line').toBe(1)
})

// P8-T3: under the key's chords, each one's own V7 (a secondary dominant), with why it's there.
// The chords and the words are unit-tested (library.test.ts).
test('the key’s own V7s sit under its chords, each saying where it leads', async ({ page }) => {
  const c = card(page)
  const title = page.getByTestId('learn-title')
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  const row = c.getByRole('radiogroup', { name: 'Their own V7s' })
  await expect(row.locator('label')).toHaveText(['VI7 A7', 'VII7 B7', 'I7 C7', 'II7 D7', 'III7 E7'])

  await row.getByRole('radio', { name: 'VI7 A7' }).check()
  await expect(title).toHaveText('A7, the VI7 chord in C major')
  await expect(page.getByTestId('learn-explain')).toContainText(
    'It leads to Dm7 as G7 leads home to C.',
  )
  expect((await marked(page)).map((n) => n % 12)).toEqual([9, 1, 4, 7]) // A C♯ E G
  // the key's triads stay, the V7 line under them, none of them picked
  await expect(c.getByRole('radiogroup', { name: 'In C major' }).locator('label')).toContainText([
    'ii Dm',
  ])
  await expect(
    c.getByRole('radiogroup', { name: 'In C major' }).getByRole('radio', { checked: true }),
  ).toHaveCount(0)

  // a new mode keeps the numeral where the mode has it: I7 is in both, VI7 only in major
  await row.getByRole('radio', { name: 'I7 C7' }).check()
  await c.getByRole('radio', { name: 'Minor', exact: true }).check()
  await expect(title).toHaveText('C7, the I7 chord in C minor')
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await row.getByRole('radio', { name: 'VI7 A7' }).check()

  // a new key keeps it: VI7 in E♭ is C7
  await c.getByRole('radio', { name: 'E♭' }).check()
  await expect(title).toHaveText('C7, the VI7 chord in E♭ major')
  await expect(row.getByRole('radio', { name: 'VI7 C7' })).toBeChecked()

  // the longest: in F♯ major, in 3rd inversion, the view still fits
  await c.getByRole('radio', { name: 'F♯', exact: true }).check()
  await c.getByRole('radio', { name: '3rd' }).check()
  await expect(title).toHaveText('D♯7, 3rd inversion, the VI7 chord in F♯ major')
  await expectViewFitsEverywhere(page, 'with a secondary dominant in 3rd inversion')
})

// P8-T3 (checklist 6): Hear it on one of the key's own V7s plays it, then the chord it leads to,
// so "It leads to Dm7" is heard as well as read.
test('Hear it on a V7 goes on to the chord it leads to', async ({ page }) => {
  await page.evaluate(() => {
    const w = window as DevWindow
    w.__heard = []
    w.__keyflow!.subscribe((e) => {
      if (e.kind === 'noteOn') w.__heard!.push(e.note!)
    })
  })
  const c = card(page)
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c
    .getByRole('radiogroup', { name: 'Their own V7s' })
    .getByRole('radio', { name: 'VI7 A7' })
    .check()
  const notes = await marked(page)
  const a = notes.find((n) => n % 12 === 9)!
  await c.getByRole('button', { name: 'Hear it' }).click()
  await expect
    .poll(() => page.evaluate(() => (window as DevWindow).__heard), { timeout: 10000 })
    .toEqual([...notes, ...notes, a - 7, a - 4, a, a + 3]) // A7, then Dm7 from the D under it
  await expect(c.getByRole('button', { name: 'Hear it' })).toBeVisible()
})

// P8-T3: the V7 line sits under the triads in every key and mode; with each triad and each V7
// shown, the view doesn't overflow at 1280×720 (the 7ths, which take its room, are tested above).
test('Learn fits with each triad and each V7 shown, in every key and mode', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize(FIT_SIZES[0])
  await expectTextFont(page)
  const c = card(page)
  const over: string[] = []
  for (const mode of ['Major', 'Minor']) {
    await c.getByRole('radio', { name: mode, exact: true }).check()
    for (const root of ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']) {
      await c.getByRole('radio', { name: root, exact: true }).check()
      for (const row of [/^In /, 'Their own V7s']) {
        const chips = c.getByRole('radiogroup', { name: row }).getByRole('radio')
        for (let i = 0; i < (await chips.count()); i++) {
          await chips.nth(i).check()
          const title = await page.getByTestId('learn-title').textContent()
          const by = await page.evaluate(() => {
            const v = document.querySelector('main.view')!
            const card = document.querySelector('main.view .card')!
            return Math.max(v.scrollHeight - v.clientHeight, card.scrollHeight - card.clientHeight)
          })
          if (by > 0) over.push(`${title} by ${by}px`)
        }
      }
    }
  }
  expect(over, 'Learn overflows at 1280×720').toEqual([])
})

// P13-T12: the V7s sit under a key's own 7ths too, whose row takes two lines
test('Learn fits with each 7th of a key shown over its V7s, in every key and mode', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.setViewportSize(FIT_SIZES[0])
  await expectTextFont(page)
  const c = card(page)
  const over: string[] = []
  for (const [mode, seventh] of [
    ['Major', 'Major 7th'],
    ['Minor', 'Minor 7th'],
  ] as const) {
    await c.getByRole('radio', { name: mode, exact: true }).check()
    for (const root of ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']) {
      await c.getByRole('radio', { name: root, exact: true }).check()
      await c.getByLabel('Chord or scale').selectOption({ label: seventh })
      const chips = c.getByRole('radiogroup', { name: /^In / }).getByRole('radio')
      await expect(chips).toHaveCount(7)
      await expect(c.getByRole('radiogroup', { name: 'Their own V7s' })).toBeVisible()
      for (let i = 0; i < 7; i++) {
        await chips.nth(i).check()
        const by = await page.evaluate(() => {
          const v = document.querySelector('main.view')!
          const card = document.querySelector('main.view .card')!
          return Math.max(v.scrollHeight - v.clientHeight, card.scrollHeight - card.clientHeight)
        })
        if (by > 0) over.push(`${await page.getByTestId('learn-title').textContent()} by ${by}px`)
      }
      await chips.nth(0).check()
    }
  }
  expect(over, 'Learn overflows at 1280×720').toEqual([])
})

// P8-T6: a chord's progressions, listed in its explanation's place: one plays on a tap, and
// Comp it opens it as a comp run in Learn's key.
test('a chord lists the progressions that use it, plays one and opens it in Comp', async ({
  page,
}) => {
  await page.evaluate(() => {
    const w = window as DevWindow
    w.__heard = []
    w.__keyflow!.subscribe((e) => {
      if (e.kind === 'noteOn') w.__heard!.push(e.note!)
    })
  })
  const c = card(page)
  await c.getByRole('radio', { name: 'E', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c.getByRole('radio', { name: 'V B', exact: true }).check()
  await c.getByRole('button', { name: 'In 5 progressions' }).click()
  const list = c.getByRole('radiogroup', { name: 'Hear it in' })
  await expect(list.getByRole('radio')).toHaveCount(5)
  await expect(page.getByTestId('learn-explain')).toHaveCount(0)
  const slash = c.getByRole('button', { name: 'About the slash' })
  await expect(slash).toHaveCount(0) // no IV/5 in V's list, nothing to name
  // another chord keeps the list: ii is in seven, ii–IV/5–I among them, its slash named (checklist 10)
  await c.getByRole('radio', { name: 'ii F♯m' }).check()
  await expect(list.getByRole('radio')).toHaveCount(7)
  await expect(list.getByRole('radio', { name: 'ii–IV/5–I' })).toBeVisible()
  await expect(slash).toHaveAccessibleDescription(
    'A slash puts a note in the bass, as a number counted from the key: in E major, IV/5 is A over B, the key’s 5th note.',
  )
  await list.getByRole('radio', { name: 'ii–V–I' }).click() // chosen already: a tap plays it
  // the list has no Stop of its own: Hear it's stops it (P8-T8's backlog)
  await expect(c.getByRole('button', { name: 'Stop' })).toHaveCount(1)
  // F♯m7 B7 Emaj7, each over its root
  await expect
    .poll(() => page.evaluate(() => (window as DevWindow).__heard!.length), { timeout: 10000 })
    .toBe(15)
  const heard = await page.evaluate(() => (window as DevWindow).__heard!)
  expect([heard[0], heard[5], heard[10]].map((n) => n % 12)).toEqual([6, 11, 4])
  await c.getByRole('button', { name: 'Comp ii–V–I in E major' }).click()
  await expect(page).toHaveURL(/#\/comp$/)
  await expect(page.getByRole('combobox', { name: 'Chords' })).toHaveValue('ii-V-I')
  await expect(page.getByTestId('groove').getByRole('combobox', { name: /^Key/ })).toHaveValue('4')
  // back in Learn, the chord shows as it's built again, its list a tap away
  await page.goto('/#/learn')
  await expect(page.getByTestId('learn-explain')).toBeVisible()
  await c.getByRole('button', { name: 'In 7 progressions' }).click()
  // while the list shows, its button says the way back (P8-T8's backlog)
  await c.getByRole('button', { name: 'How it’s built' }).click()
  await expect(page.getByTestId('learn-explain')).toBeVisible()
})

// P8-T6: the longest list (a major key's I, nine progressions) fits at both sizes, with the
// longest title (a 7th in 3rd inversion) and a V7's.
test('the longest progression list fits the view', async ({ page }) => {
  const c = card(page)
  await c.getByRole('radio', { name: 'F♯', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c.getByRole('radio', { name: 'I F♯', exact: true }).check()
  await c.getByRole('button', { name: 'In 9 progressions' }).click()
  await expectViewFitsEverywhere(page, 'with nine progressions')
  await c.getByRole('combobox', { name: 'Chord or scale' }).selectOption({ label: 'Major 7th' })
  await c.getByRole('radio', { name: '3rd' }).check()
  await expect(c.getByRole('radiogroup', { name: 'Hear it in' }).getByRole('radio')).toHaveCount(9)
  await expectViewFitsEverywhere(page, 'with nine progressions and a 7th in 3rd inversion')
  await c.getByRole('combobox', { name: 'Chord or scale' }).selectOption({ label: 'Major triad' })
  await c.getByRole('radio', { name: 'VI7 D♯7' }).check()
  await c.getByRole('radio', { name: '3rd' }).check()
  await expectViewFitsEverywhere(page, 'with a V7’s progressions in 3rd inversion')
})

// P8-T7: a chord's voicings compared: three pinned to start (the task's Dm7, rootless Dm9, F/G),
// heard in turn, and the one held named here and in the live label.
test('voicings of a chord are pinned, heard in turn and named as played', async ({ page }) => {
  await page.evaluate(() => {
    const w = window as DevWindow
    w.__heard = []
    w.__keyflow!.subscribe((e) => {
      if (e.kind === 'noteOn') w.__heard!.push(e.note!)
    })
  })
  const c = card(page)
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c.getByRole('radio', { name: 'ii Dm' }).check()
  await c.getByRole('combobox', { name: 'Chord or scale' }).selectOption({ label: 'Minor 7th' })
  await c.getByRole('button', { name: 'Voicings' }).click()
  const back = c.getByRole('button', { name: 'How it’s built' })
  await expect(back).toBeVisible() // the way back, where Voicings was (P8-T8's backlog)
  await expect(page.getByTestId('learn-explain')).toHaveCount(0)
  const pins = c.getByRole('group', { name: 'Pin up to 3' })
  for (const name of ['Dm7', 'Dm9, rootless', 'F/G'])
    await expect(pins.getByRole('checkbox', { name, exact: true })).toBeChecked()
  const guide = pins.getByRole('checkbox', { name: 'Dm7 guide tones' })
  await expect(guide).toBeDisabled() // three are pinned
  await pins.getByRole('checkbox', { name: 'Dm7', exact: true }).uncheck()
  await guide.check()

  // Dm9 rootless, F/G (G under F A C), the guide tones: in the order offered
  await c.getByRole('button', { name: 'Hear each' }).click()
  // each one's words show as it sounds
  const line = page.getByTestId('voicing-played')
  await expect(line).toHaveText('The 3rd, 5th, 7th and 9th. The root is optional.')
  // said for a screen reader too, in a live region (P8-T8's backlog)
  await expect(page.getByTestId('voicing-said')).toHaveAttribute('aria-live', 'polite')
  // one Stop, Hear each's own; Hear it still offers the chord (P8-T8's backlog)
  await expect(c.getByRole('button', { name: 'Stop' })).toHaveCount(1)
  await expect(c.getByRole('button', { name: 'Hear it', exact: true })).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => (window as DevWindow).__heard!), { timeout: 10000 })
    .toEqual([65, 69, 72, 76, 43, 65, 69, 72, 65, 72])
  await expect(c.getByRole('button', { name: 'Hear each' })).toBeVisible()

  const inject = (events: unknown[]) =>
    page.evaluate((e) => (window as DevWindow).__keyflow!.inject(e), events)
  const on = (...notes: number[]) => notes.map((note) => ({ kind: 'noteOn', note }))
  const off = (...notes: number[]) => notes.map((note) => ({ kind: 'noteOff', note }))
  const label = page.getByTestId('chord-name')
  // F A C E, an octave down: rootless Dm9, not Fmaj7
  await inject(on(53, 57, 60, 64))
  // the pin's name with its whole chord's numeral, as every readout has one (P8-T8's backlog)
  await expect(label).toHaveText('Dm9, rootless · ii9')
  await expect(line).toHaveText('The 3rd, 5th, 7th and 9th. The root is optional.')
  await expect(page.getByTestId('voicing-said')).toHaveText('Dm9, rootless') // the name alone
  await inject(off(53, 57, 60, 64))
  await expect(page.getByTestId('voicing-said')).toHaveText('')
  await expect(label).toHaveText('–')
  // the root is optional, as its words say: D under it is still the rootless pin
  await inject(on(38, 53, 57, 60, 64))
  await expect(label).toHaveText('Dm9, rootless · ii9')
  await inject(off(38, 53, 57, 60, 64))
  await inject(on(43, 53, 57, 60))
  await expect(label).toHaveText('F/G · IV')
  // why it's offered for Dm7, naming the keys held (P8-T10)
  await expect(page.getByTestId('voicing-played')).toHaveText(
    'F A C over G: Dm7’s top three on the G it leads to.',
  )
  await inject(off(43, 53, 57, 60))

  // How it's built is back, and the label names chords again
  await back.click()
  await expect(page.getByTestId('learn-explain')).toBeVisible()
  await inject(on(53, 57, 60, 64))
  await expect(label).toHaveText('Fmaj7 · IVmaj7')
  await inject(off(53, 57, 60, 64))
})

// P8-T7: the compare's slots fit at both sizes, with a triad's voicings and the longest title (a
// 7th in 3rd inversion), and the held slot is ringed, not filled as a pin is.
test('the compare fits the view and rings the held slot', async ({ page }) => {
  const c = card(page)
  await c.getByRole('radio', { name: 'F♯', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c.getByRole('radio', { name: 'ii G♯m' }).check()
  await c.getByRole('button', { name: 'Voicings' }).click()
  await expectViewFitsEverywhere(page, "with a triad's voicings")
  await c.getByRole('combobox', { name: 'Chord or scale' }).selectOption({ label: 'Minor 7th' })
  await c.getByRole('radio', { name: '3rd' }).check()
  await expectViewFitsEverywhere(page, 'with a 7th in 3rd inversion')
  // a played voicing's words under the slots, under a 7th's two-line title in 3rd inversion; the
  // slash chord's why the longest, a minor chord's and a major's (P8-T10)
  const slots = c.locator('.learn-slots li')
  const boxes = () => slots.evaluateAll((l) => l.map((e) => e.getBoundingClientRect().toJSON()))
  const play = async (words: string, notes: readonly number[]) => {
    const was = await boxes()
    await page.evaluate(
      (n) => (window as DevWindow).__keyflow!.inject(n.map((note) => ({ kind: 'noteOn', note }))),
      notes,
    )
    await expect(page.getByTestId('voicing-played')).toContainText(words)
    const held = c.locator('.learn-slots li[data-played]')
    await expect(held).toHaveCount(1)
    // a ring, with the fill the other slots have, and nothing moves for it
    const fill = (e: Element) => getComputedStyle(e).backgroundColor
    expect(await held.evaluate(fill)).toBe(
      await c.locator('.learn-slots li:not([data-played])').first().evaluate(fill),
    )
    expect(await held.evaluate((e) => getComputedStyle(e).borderTopColor)).not.toBe(
      'rgba(0, 0, 0, 0)',
    )
    expect(await boxes()).toEqual(was)
    await expectViewFitsEverywhere(page, `with "${words}"`)
    await page.evaluate(
      (n) => (window as DevWindow).__keyflow!.inject(n.map((note) => ({ kind: 'noteOff', note }))),
      notes,
    )
  }
  await play('The 3rd, 5th, 7th and 9th.', [59, 63, 66, 70]) // B D♯ F♯ A♯
  await play('B D♯ F♯ over C♯: G♯m7’s top three on the C♯ it leads to.', [49, 59, 63, 66])
  await c.getByRole('radio', { name: 'Imaj7 F♯maj7' }).check()
  await c.getByRole('radio', { name: '3rd' }).check()
  // the widest actions row, In 9 progressions and How it's built, holds one line (P8-T8's backlog)
  await expect(c.getByRole('button', { name: 'In 9 progressions' })).toBeVisible()
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    const tops = await c
      .locator('.learn-shown > .actions button')
      .evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)))
    expect(new Set(tops).size, `one row at ${size.width}`).toBe(1)
  }
  await page.setViewportSize(FIT_SIZES[0])
  await play('The 3rd, 5th, 7th and 9th.', [58, 61, 65, 68])
  await play('E G♯ B over F♯: F♯7 with no A♯, to stay on F♯.', [42, 52, 56, 59])
})

// P8-T9: the keys mark what sounds, by its own degrees: a pin held or heard, and each chord of a
// progression from the list as it plays; the shown chord's marks come back after (checklist 6).
test('the keys mark the voicing or progression that sounds, then the chord shown', async ({
  page,
}) => {
  const c = card(page)
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c.getByRole('radio', { name: 'ii Dm' }).check()
  await c.getByRole('combobox', { name: 'Chord or scale' }).selectOption({ label: 'Minor 7th' })
  const keys = page.locator('canvas.piano-canvas')
  await expect(keys).toHaveAttribute('data-marked', '62:R 65:♭3 69:5 72:♭7')
  const shown = await keys.getAttribute('data-marked')
  const inject = (kind: string, notes: number[]) =>
    page.evaluate(
      ([k, n]) =>
        (window as DevWindow).__keyflow!.inject((n as number[]).map((note) => ({ kind: k, note }))),
      [kind, notes] as const,
    )

  await c.getByRole('button', { name: 'Voicings' }).click()
  await inject('noteOn', [53, 57, 60, 64]) // F A C E: rootless Dm9, no root marked
  await expect(keys).toHaveAttribute('data-marked', '53:♭3 57:5 60:♭7 64:9')
  await inject('noteOff', [53, 57, 60, 64])
  await expect(keys).toHaveAttribute('data-marked', shown!)
  await inject('noteOn', [43, 53, 57, 60]) // F/G: G is F's 9th, as its drill reads it
  await expect(keys).toHaveAttribute('data-marked', '43:9 53:R 57:3 60:5')
  await inject('noteOff', [43, 53, 57, 60])
  // heard: the rootless 9th's own marks while it sounds, then the chord shown's once stopped
  await c.getByRole('button', { name: 'Hear each' }).click()
  await expect(keys).toHaveAttribute('data-marked', /:♭3 \d+:5 \d+:♭7 \d+:9$/, { timeout: 5000 })
  await c.getByRole('button', { name: 'Stop' }).click()
  await expect(keys).toHaveAttribute('data-marked', shown!)

  await c.getByRole('button', { name: 'How it’s built' }).click()
  await c.getByRole('button', { name: /In \d+ progressions/ }).click()
  // every value the keys' marks take while it plays (review: no blink back between chords)
  await page.evaluate(() => {
    const w = window as DevWindow & { __marked?: (string | null)[] }
    const el = document.querySelector('canvas.piano-canvas')!
    w.__marked = []
    new MutationObserver(() => w.__marked!.push(el.getAttribute('data-marked'))).observe(el, {
      attributeFilter: ['data-marked'],
    })
  })
  await c.getByRole('radio', { name: 'ii–IV/5–I' }).click()
  // IV/5 sounds as F over G, its bass marked as F's 9th; Cmaj7 last, over its root; then the Dm7
  // shown again
  await expect(keys).toHaveAttribute('data-marked', '43:9 65:R 69:3 72:5', { timeout: 5000 })
  await expect(keys).toHaveAttribute('data-marked', '48:R 64:3 67:5 71:7 72:R', { timeout: 5000 })
  await expect(keys).toHaveAttribute('data-marked', shown!, { timeout: 5000 })
  const seen = await page.evaluate(
    () => (window as DevWindow & { __marked?: (string | null)[] }).__marked!,
  )
  expect(seen.slice(0, -1)).not.toContain(shown) // the shown chord's come back once, at the end
})

// P8-T8's backlog: one Stop for one sound; Hear it pressed during Hear each takes the sound over.
test('only the button whose sound plays reads Stop', async ({ page }) => {
  const c = card(page)
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c.getByRole('radio', { name: 'ii Dm' }).check()
  await c.getByRole('combobox', { name: 'Chord or scale' }).selectOption({ label: 'Minor 7th' })
  await c.getByRole('button', { name: 'Voicings' }).click()
  await c.getByRole('button', { name: 'Hear each' }).click()
  const stop = c.getByRole('button', { name: 'Stop' })
  await expect(stop).toHaveCount(1)
  await c.getByRole('button', { name: 'Hear it', exact: true }).click()
  await expect(stop).toHaveCount(1)
  await expect(c.getByRole('button', { name: 'Hear each' })).toBeVisible()
  await stop.click()
  await expect(stop).toHaveCount(0)
})

// P10-T5: the jazz shapes, a set of their own, each named as played and its keys marked by their
// own degrees: a shell's root, 3rd and 7th, rootless A from the 3rd and B from the 7th
test('a shell and rootless A and B are named as played, their degrees marked', async ({ page }) => {
  const c = card(page)
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c.getByRole('radio', { name: 'ii Dm' }).check()
  await c.getByRole('combobox', { name: 'Chord or scale' }).selectOption({ label: 'Minor 7th' })
  await expect(c.getByRole('checkbox', { name: 'Jazz shapes' })).toHaveCount(0) // the compare's own
  await c.getByRole('button', { name: 'Voicings' }).click()
  await c.getByRole('checkbox', { name: 'Jazz shapes' }).check()
  const pins = c.getByRole('group', { name: 'Pin up to 3' })
  await expect(pins.getByRole('checkbox')).toHaveCount(3)
  for (const name of ['Dm7 shell', 'Dm9, rootless A', 'Dm9, rootless B'])
    await expect(pins.getByRole('checkbox', { name, exact: true })).toBeChecked()
  const keys = page.locator('canvas.piano-canvas')
  const said = page.getByTestId('voicing-said')
  const hold = async (notes: number[], name: string, marks: string) => {
    const inject = (kind: string) =>
      page.evaluate(
        ([k, n]) =>
          (window as DevWindow).__keyflow!.inject(
            (n as number[]).map((note) => ({ kind: k, note })),
          ),
        [kind, notes] as const,
      )
    await inject('noteOn')
    await expect(said).toHaveText(name)
    await expect(keys).toHaveAttribute('data-marked', marks)
    await inject('noteOff')
  }
  await hold([50, 53, 60], 'Dm7 shell', '50:R 53:♭3 60:♭7')
  await hold([53, 57, 60, 64], 'Dm9, rootless A', '53:♭3 57:5 60:♭7 64:9')
  await hold([60, 64, 65, 69], 'Dm9, rootless B', '60:♭7 64:9 65:♭3 69:5')
  // a dominant's 13th in its 5th's place: G9 rootless A as B E F A
  await c.getByRole('radio', { name: 'V7 G7', exact: true }).check()
  await hold([59, 64, 65, 69], 'G9, rootless A', '59:3 64:13 65:♭7 69:9')
  // P10-T8: the words name the 13th, and Slots lists the form held: B E F A, then B D F A
  const press = (kind: string, notes: number[]) =>
    page.evaluate(
      ([k, n]) =>
        (window as DevWindow).__keyflow!.inject((n as number[]).map((note) => ({ kind: k, note }))),
      [kind, notes] as const,
    )
  await press('noteOn', [59, 64, 65, 69])
  await expect(page.getByTestId('voicing-played')).toContainText(
    'On a dominant, the 13th (the 6th, an octave up) can take the 5th’s place.',
  )
  const slot = c.locator('.learn-slots li[data-played] span')
  await expect(slot).toHaveText('B E F A')
  await press('noteOff', [64])
  await press('noteOn', [62])
  await expect(slot).toHaveText('B D F A')
  await press('noteOff', [59, 62, 65, 69])
})

// P10-T5: the jazz shapes fit at both sizes, under a 7th's two-line title in 3rd
// inversion, with a shape played, and with the widest labels: a ø7's and a dominant's
test('the jazz shapes fit the view', async ({ page }) => {
  const c = card(page)
  await c.getByRole('radio', { name: 'F♯', exact: true }).check()
  await c.getByRole('radio', { name: 'Major', exact: true }).check()
  await c.getByRole('radio', { name: 'ii G♯m' }).check()
  await c.getByRole('combobox', { name: 'Chord or scale' }).selectOption({ label: 'Minor 7th' })
  await c.getByRole('radio', { name: '3rd' }).check()
  await c.getByRole('button', { name: 'Voicings' }).click()
  await c.getByRole('checkbox', { name: 'Jazz shapes' }).check()
  const b = [66, 70, 71, 75] // rootless B: F♯ A♯ B D♯
  await expectViewFitsEverywhere(page, 'with the jazz shapes in 3rd inversion')
  await page.evaluate(
    (n) => (window as DevWindow).__keyflow!.inject(n.map((note) => ({ kind: 'noteOn', note }))),
    b,
  )
  await expect(page.getByTestId('voicing-said')).toHaveText('G♯m9, rootless B')
  await expectViewFitsEverywhere(page, 'with rootless B played')
  await page.evaluate(
    (n) => (window as DevWindow).__keyflow!.inject(n.map((note) => ({ kind: 'noteOff', note }))),
    b,
  )
  for (const chord of ['viiø7 E♯m7♭5', 'V7 C♯7']) {
    await c.getByRole('radio', { name: chord }).check()
    await expect(c.getByRole('group', { name: 'Pin up to 3' }).getByRole('checkbox')).toHaveCount(3)
    await expectViewFitsEverywhere(page, `with ${chord}'s jazz shapes`)
    if (chord !== 'V7 C♯7') continue
    // P10-T8: the longest words, a dominant's rootless shape with its 13th: E♯ A♯ B D♯
    const t = [65, 70, 71, 75]
    const press = (kind: string) =>
      page.evaluate(
        ([k, n]) => (window as DevWindow).__keyflow!.inject(n.map((note) => ({ kind: k, note }))),
        [kind, t] as const,
      )
    // the words hold their two lines, so the buttons under them stay put
    const actions = c.locator('.learn-shown > .actions')
    const was = await actions.boundingBox()
    await press('noteOn')
    await expect(page.getByTestId('voicing-said')).toHaveText('C♯9, rootless A')
    expect(await actions.boundingBox()).toEqual(was)
    await expectViewFitsEverywhere(page, "with C♯9's 13th form played")
    await press('noteOff')
  }
})

// P11-T4: say each name aloud as it's pressed, the notes' own names, spelled by the key
test('Learn asks for each name aloud, spelled as the key spells it', async ({ page }) => {
  const c = card(page)
  const say = c.getByTestId('learn-say')
  await c.getByRole('radio', { name: 'C', exact: true }).check()
  await c.getByRole('radio', { name: 'Minor', exact: true }).check()
  await c.getByRole('radio', { name: 'iv Fm' }).check()
  await expect(say).toContainText('Say each name as you press it:')
  await expect(say.locator('li strong')).toHaveText(['F', 'A♭', 'C'])
  await c.getByLabel('Chord or scale').selectOption({ label: 'Major' })
  await c.getByRole('radio', { name: 'E♭', exact: true }).check()
  await expect(say.locator('li strong')).toHaveText(['E♭', 'F', 'G', 'A♭', 'B♭', 'C', 'D', 'E♭'])
  // the compare's panels are another step: no cue there
  await c.getByLabel('Chord or scale').selectOption({ label: 'Minor 7th' })
  await c.getByRole('button', { name: 'Voicings' }).click()
  await expect(say).toHaveCount(0)
})

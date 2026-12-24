import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

// Apply with today's material (P7-T3): a Today block's `opens` (src/practice/today.ts) opens its
// mode already set to the block's scale, chords or lick; an attempt records as the mode always
// records it, the mode stays (P13-T6), and the caller hears how the block ended once it's left,
// here by going to Practice. The plans themselves are unit-tested (src/practice/today.test.ts). Browsers are muted.

type Opens =
  | {
      route: 'jam'
      grooveId: string
      tonic: number
      scale: string
      exercise: string | null
      lick: string | null
    }
  | { route: 'comp'; grooveId: string; tonic: number; prog: string | null }
  | { route: 'lab'; step: 'match' | null }
interface DevApi {
  inject(events: unknown[], start?: number): Promise<void>
  groove: { runOrigin(): number | null }
  items: { logs(id: string): Promise<{ rating: number; hintLevel: number }[]> }
  apply(opens: Opens): Promise<string>
}
type DevWindow = Window & { __keyflow?: DevApi; __ended?: string | null }

const VAMP = 'electro-funk-vamp'
const logs = (page: Page, id: string) =>
  page.evaluate((id) => (window as DevWindow).__keyflow!.items.logs(id), id)
const ended = (page: Page) => page.evaluate(() => (window as DevWindow).__ended ?? null)

/** From Practice, as Today does: opens the block, and goes back to Practice when it ends. */
async function applyFromPractice(page: Page, opens: Opens) {
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.evaluate((opens) => {
    const w = window as DevWindow
    w.__ended = null
    void w.__keyflow!.apply(opens).then((end) => {
      w.__ended = end
      location.hash = '#/practice'
    })
  }, opens)
}

/** Leaves the block's mode, which ends it, and says how it ended. */
async function leave(page: Page) {
  expect(await ended(page)).toBeNull() // no run ends a block by itself (P13-T6)
  await page.evaluate(() => (location.hash = '#/practice'))
  await expect.poll(() => ended(page)).not.toBeNull()
  return ended(page)
}

async function startSound(page: Page) {
  await page.locator('.view').click({ position: { x: 5, y: 5 } }) // any press starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
}

/** Plays `perBar` notes in each bar after the count-in of a run at `bpm`, from its origin. */
async function playBars(page: Page, bpm: number, bars: number, notes: number[][]) {
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const bar = (4 * 60_000) / bpm
  const events = Array.from({ length: bars }, (_, b) =>
    notes[b % notes.length]!.flatMap((note) => [
      { kind: 'noteOn', note, velocity: 0.6, at: (b + 1) * bar + 20 },
      { kind: 'noteOff', note, at: (b + 1) * bar + bar / 2 },
    ]),
  ).flat()
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )
}

test('a soloing exercise opens in today’s key and scale, records its run, and stays', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await applyFromPractice(page, {
    route: 'jam',
    grooveId: VAMP,
    tonic: 4,
    scale: 'minor pentatonic',
    exercise: 'three',
    lick: null,
  })
  await expect(page).toHaveURL(/#\/jam$/)
  const groove = page.getByTestId('groove')
  await expect(groove.getByRole('combobox', { name: /^Key/ })).toHaveValue('4')
  await expect(
    groove.getByRole('combobox', { name: 'Scale', includeHidden: true }), // in Groove options
  ).toHaveValue('minor pentatonic')
  const picker = page.getByTestId('takes').getByRole('combobox', { name: 'Exercise' })
  await expect(picker).toHaveValue('three')
  await expect(page.getByTestId('jam-line')).toHaveText(
    'Start audio to solo in E minor pentatonic.',
  )
  await startSound(page)
  await expect(page.getByTestId('jam-line')).toHaveText(/^Hear one, then start Three-note solo/)
  await groove.getByLabel('Tempo').fill('140')
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await playBars(page, 140, 8, [[64, 67, 69]]) // E, G, A: three notes
  // Three-note solo's question (P12-T3), left unanswered as the view is left: the run still counts
  await expect(page.getByTestId('exercise-land')).toHaveText(
    'Which did you land on most? Play it.',
    { timeout: 30_000 },
  )
  // the block's keys were dark and Show the keys wasn't pressed: no help, Good (P12-T1)
  await expect
    .poll(() => logs(page, 'solo:three'))
    .toEqual([expect.objectContaining({ rating: 3, hintLevel: 0 })])
  await expect(page).toHaveURL(/#\/jam$/)
  expect(await leave(page)).toBe('practised')
})

test('a comp run opens on today’s progression in its key, records, and stays', async ({ page }) => {
  test.setTimeout(90_000)
  await applyFromPractice(page, { route: 'comp', grooveId: VAMP, tonic: 4, prog: 'dorian-vamp' })
  await expect(page).toHaveURL(/#\/comp$/)
  await expect(page.getByRole('combobox', { name: 'Chords' })).toHaveValue('dorian-vamp')
  await expect(page.getByTestId('jam-line')).toHaveText(
    'Start audio to comp Dorian funk vamp in E minor.',
  )
  // a new progression opens at Roots (P11-T3); only In time records
  await page.getByRole('radio', { name: 'In time', exact: true }).check()
  await startSound(page)
  await page.getByTestId('groove').getByLabel('Tempo').fill('140')
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  // Em7 and A7, a bar each
  await playBars(page, 140, 8, [
    [62, 67, 71, 76],
    [61, 67, 69, 76],
  ])
  // dark keys, no Show the keys: no help on the run (P12-T1)
  await expect
    .poll(() => logs(page, 'prog:dorian-vamp:E'), { timeout: 30_000 })
    .toEqual([expect.objectContaining({ hintLevel: 0 })])
  await expect(page).toHaveURL(/#\/comp$/)
  expect(await leave(page)).toBe('practised')
})

// P11-T7: a new progression's block counts a ladder pass, so the smaller steps count for the day
test('a new progression opens at Roots, and a Roots pass played to its end counts', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await applyFromPractice(page, { route: 'comp', grooveId: VAMP, tonic: 4, prog: 'dorian-vamp' })
  await expect(page).toHaveURL(/#\/comp$/)
  await expect(page.getByRole('radio', { name: 'Roots', exact: true })).toBeChecked()
  await startSound(page)
  await page.getByTestId('groove').getByLabel('Tempo').fill('140')
  const play = page.getByTestId('groove').locator('.transport-play')
  // a pass stopped part way is starting again, not a run
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  await expect(play).toHaveAttribute('data-on', 'true')
  await page.keyboard.press('Enter')
  await expect(play).toHaveAttribute('data-on', 'false')
  expect(await ended(page)).toBeNull()
  // each chord's root on its change, Em7 then A7: the pass plays to its end with no wait
  await page.keyboard.press('Enter')
  await playBars(page, 140, 8, [[64], [57]])
  // the next step inside the block (P13-T6), with nothing rated
  await expect(page.getByRole('radio', { name: 'Shells', exact: true })).toBeChecked({
    timeout: 30_000,
  })
  expect(await leave(page)).toBe('practised')
  expect(await logs(page, 'prog:dorian-vamp:E')).toHaveLength(0)
})

test('with no progression, Comp opens on the groove’s own chords, unscored, and returns', async ({
  page,
}) => {
  await applyFromPractice(page, { route: 'comp', grooveId: VAMP, tonic: 4, prog: null })
  await expect(page).toHaveURL(/#\/comp$/)
  await expect(page.getByRole('combobox', { name: 'Chords' })).toHaveValue('')
  await expect(page.getByTestId('groove').getByRole('combobox', { name: /^Key/ })).toHaveValue('4')
  await startSound(page)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('groove').locator('.transport-play')).toHaveAttribute(
    'data-on',
    'true',
  )
  expect(await ended(page)).toBeNull()
  await page.keyboard.press('Enter') // stop: played, and nothing to record
  await expect(page).toHaveURL(/#\/practice$/)
  expect(await ended(page)).toBe('played')
  expect(await logs(page, 'prog:dorian-vamp:E')).toHaveLength(0)
})

test('a lick opens in Licks in today’s key, records its from-memory pass, and stays', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await applyFromPractice(page, {
    route: 'jam',
    grooveId: VAMP,
    tonic: 4,
    scale: 'minor pentatonic',
    exercise: null,
    lick: 'pocket-pickup',
  })
  await expect(page).toHaveURL(/#\/jam$/)
  const panel = page.getByTestId('licks')
  await expect(panel.getByRole('combobox', { name: 'Lick' })).toHaveValue('pocket-pickup')
  await startSound(page)
  await panel.getByRole('radio', { name: 'From memory' }).check()
  await panel.getByRole('button', { name: /^Play from memory/ }).click()
  // Pocket pickup's line in E: B D E, B D E, D B, on its 16th steps at the vamp's 108 BPM
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const keys = [71, 74, 76, 71, 74, 76, 74, 71]
  const steps = [0, 1, 2, 6, 7, 8, 12, 14]
  const tick = (s: number) =>
    768 + Math.round(Math.floor(s / 2) * 96 + (s % 2 ? 96 * (0.5 + 0.15 / 6) : 0))
  const ms = (s: number) => (tick(s) * 60_000) / (108 * 192)
  const events = keys.flatMap((note, i) => [
    { kind: 'noteOn', note, velocity: 0.7, at: ms(steps[i]!) + 5 },
    { kind: 'noteOff', note, at: ms(steps[i]!) + 90 },
  ])
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )
  await expect.poll(() => logs(page, 'lick:pocket-pickup:E'), { timeout: 20_000 }).toHaveLength(1)
  await expect(page).toHaveURL(/#\/jam$/)
  expect(await leave(page)).toBe('practised')
})

test('Match a sound opens on its step, and leaving ends a block unrecorded', async ({ page }) => {
  await applyFromPractice(page, { route: 'lab', step: 'match' })
  await expect(page).toHaveURL(/#\/lab$/)
  await expect(
    page.getByTestId('lab').getByRole('radiogroup', { name: 'Step' }).getByLabel('Match a sound'),
  ).toBeChecked()
  await expect(page.getByTestId('match')).toBeVisible()
  await page.goto('/#/jam')
  await expect(page).toHaveURL(/#\/practice$/)
  expect(await ended(page)).toBe('left')
})

// P12-T9: a result over its take fits at 1280×720 (and 1536×730), as Jam shows it outside a day
// (a Today block's own is in today.spec.ts, P13-T6), Show the keys in the transport: Three-note
// solo's two-line verdict with its question, and Answer the groove's.
/** Opens a block without the day around it, so its take stays in view under the result. */
async function openBlock(page: Page, opens: Opens) {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.evaluate((opens) => void (window as DevWindow).__keyflow!.apply(opens), opens)
  await expect(page).toHaveURL(/#\/jam$/)
  await startSound(page)
  const groove = page.getByTestId('groove')
  await groove.getByLabel('Tempo').fill('140')
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  // help used, so the verdict is its longest: it says help held the run
  await groove.getByRole('button', { name: 'Show the keys' }).click()
}

/** The verdict lies inside the Takes card, on screen. */
async function expectVerdictShown(page: Page) {
  const result = page.getByTestId('exercise-result')
  await expect(result).toBeInViewport({ ratio: 1 })
  const [r, card] = await Promise.all([
    result.boundingBox(),
    page.getByTestId('takes').boundingBox(),
  ])
  expect(r!.y + r!.height).toBeLessThanOrEqual(card!.y + card!.height)
}

test('a Three-note result and its question fit over the take, the verdict on screen', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await openBlock(page, {
    route: 'jam',
    grooveId: VAMP,
    tonic: 4,
    scale: 'minor pentatonic',
    exercise: 'three',
    lick: null,
  })
  await playBars(page, 140, 8, [[64, 67, 69]])
  await expect(page.getByTestId('exercise-land')).toHaveText(
    'Which did you land on most? Play it.',
    { timeout: 30_000 },
  )
  await expect(page.getByTestId('exercise-result')).toContainText('Help on the keys was on')
  await expectViewFitsEverywhere(page, 'with the three-note verdict and its question')
  await expectVerdictShown(page)
})

test('an Answer the groove result fits over the take, the verdict on screen', async ({ page }) => {
  test.setTimeout(90_000)
  await openBlock(page, {
    route: 'jam',
    grooveId: VAMP,
    tonic: 2,
    scale: 'minor pentatonic',
    exercise: 'answer',
    lick: null,
  })
  type Call = { notes: number[]; gap: [number, number] }
  const { origin, calls } = await page
    .waitForFunction(() => {
      const g = (window as DevWindow).__keyflow!.groove as unknown as {
        runOrigin(): number | null
        answerCalls(): Call[] | null
      }
      const origin = g.runOrigin()
      const calls = g.answerCalls()
      return origin !== null && calls && { origin, calls }
    })
    .then((h) => h.jsonValue() as Promise<{ origin: number; calls: Call[] }>)
  const beat = 60_000 / 140
  const events = calls.flatMap((c) =>
    c.notes.flatMap((note, i) => {
      const at = (4 + c.gap[0] + 0.25 + i * 0.5) * beat
      return [
        { kind: 'noteOn', note, velocity: 0.6, at },
        { kind: 'noteOff', note, at: at + beat / 3 },
      ]
    }),
  )
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin] as const,
  )
  await expect(page.getByTestId('exercise-result')).toContainText(
    'calls played back. Help on the keys was on',
    { timeout: 30_000 },
  )
  await expectViewFitsEverywhere(page, 'with Answer the groove’s verdict')
  await expectVerdictShown(page)
})

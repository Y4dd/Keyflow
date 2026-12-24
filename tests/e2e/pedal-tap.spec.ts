import { expect, test, type Page } from '@playwright/test'
import { FIT_SIZES } from './fit.ts'
import { pedalDrawer } from './sound.ts'

// A pedal tap takes the yellow step in Jam and Comp (P14-T1) and after the drills (P14-T5): Start,
// Again and Next, never by accident. The tap itself is unit-tested (src/input/tap.test.ts), and a drill's in
// drill-pedal.spec.ts. Each "nothing happens" is followed by a tap that works. Browsers are muted.

type SimEvent = Record<string, unknown> & { kind: string; at?: number }
interface DevApi {
  inject(events: SimEvent[], start?: number): Promise<void>
  groove: { runOrigin(): number | null }
  items: { record(id: string, rating: number, attempt: unknown, now?: number): Promise<unknown> }
}
type DevWindow = Window & { __keyflow?: DevApi }

const BPM = 140 // the electro-funk vamp's fastest, so a run takes about 15 s
const BAR = (4 * 60_000) / BPM

const inject = (page: Page, events: SimEvent[], start?: number) =>
  page.evaluate(([events, start]) => (window as DevWindow).__keyflow!.inject(events, start), [
    events,
    start,
  ] as const)
const pedal = (down: boolean, at = 0): SimEvent => ({ kind: 'pedal', down, at })
/** A quick press and lift, a foot's. Resolves once it's over. */
const tap = (page: Page) => inject(page, [pedal(true), pedal(false, 120)])

const transport = (page: Page) => page.locator('.transport-play')
const yellow = (page: Page) => page.locator('button.primary')
const playing = (page: Page) => expect(transport(page)).toHaveAttribute('data-on', 'true')
const stopped = (page: Page) => expect(transport(page)).toHaveAttribute('data-on', 'false')
/** Nothing starts: a tap's step runs in the same call as its lift, so a moment is plenty. */
async function nothing(page: Page) {
  await page.waitForTimeout(150)
  await stopped(page)
}
/** A new exercise's first tap plays its example (P14-T3); a second one doesn't stop it, Enter does. */
async function hearFirst(page: Page) {
  await tap(page)
  await expect(page.getByTestId('jam-line')).toHaveText(/^Listen: an example of /)
  await tap(page)
  await playing(page)
  await page.keyboard.press('Enter')
  await stopped(page)
}
const blur = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

async function open(page: Page, view: 'jam' | 'comp') {
  await page.goto(`/#/${view}`)
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.getByTestId('groove').getByLabel('Tempo').fill(String(BPM))
  await blur(page)
}

/** Plays `bars` (each bar's notes, held half of it) into the run now playing. */
async function playBars(page: Page, bars: number[][], bpm = BPM) {
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const bar = (4 * 60_000) / bpm
  const events = bars.flatMap((notes, b) =>
    notes.flatMap((note) => [
      { kind: 'noteOn', note, velocity: 0.6, at: (b + 1) * bar + 20 },
      { kind: 'noteOff', note, at: (b + 1) * bar + bar / 2 },
    ]),
  )
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )
  return origin!
}
const eight = (...bars: number[][]) => Array.from({ length: 8 }, (_, b) => bars[b % bars.length]!)

/**
 * The foot goes down in the run's last bar and comes up once `shows` does. The lift's own time says
 * 300 ms, a tap's, however long the page took, so only when the foot went down can tell it's none.
 */
async function footAcross(page: Page, at: number, shows: string) {
  await page.waitForFunction((at) => performance.now() >= at, at, { polling: 20 })
  await playing(page)
  const down = await page.evaluate(() => {
    const now = performance.now()
    void (window as DevWindow).__keyflow!.inject([{ kind: 'pedal', down: true }], now)
    return now
  })
  await expect(page.locator(shows)).toBeVisible({ timeout: 10_000 })
  await inject(page, [pedal(false, 300)], down)
}

test('Jam: a tap starts the exercise chosen and starts it again, in any pedal mode', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page, 'jam')
  // free Jam: the pedal is only a pedal, and Play doesn't name it
  await expect(yellow(page)).toHaveText(/^Play/)
  await tap(page)
  await nothing(page)
  await expect(transport(page).locator('kbd')).toHaveText(['Enter'])

  const picker = page.getByRole('combobox', { name: 'Exercise' })
  await picker.selectOption({ label: 'Space' })
  const hear = page.getByRole('button', { name: /^Hear one/ })
  await expect(hear).toHaveClass(/primary/)
  await expect(hear.locator('kbd')).toHaveText(['Enter', 'Pedal'])

  // its own drawer open, to try the pedal in: nothing. Bend mode taps the same
  const modes = (await pedalDrawer(page)).getByRole('radiogroup', { name: 'Pedal', exact: true })
  await modes.getByLabel(/Bend/).check()
  await tap(page)
  await nothing(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Pedal', exact: true })).toBeHidden()

  // a key down at the lift or the press (a bent or pedalled note, which can end key first), a note
  // under the pedal, a foot held: no tap
  const on = (at = 0): SimEvent => ({ kind: 'noteOn', note: 62, velocity: 0.6, at })
  const off = (at: number): SimEvent => ({ kind: 'noteOff', note: 62, at })
  await inject(page, [on(), pedal(true, 50), pedal(false, 150), off(250)])
  await inject(page, [on(), pedal(true, 50), off(100), pedal(false, 150)])
  await inject(page, [pedal(true), on(50), off(100), pedal(false, 150)])
  await inject(page, [pedal(true), pedal(false, 700)])
  await nothing(page)

  // new, so an example comes first (P14-T3), and a tap doesn't stop it
  await hearFirst(page)
  const start = page.getByRole('button', { name: /^Start Space/ })
  await expect(start).toHaveClass(/primary/)
  await expect(start.locator('kbd')).toHaveText(['Enter', 'Pedal'])
  await tap(page)
  await playing(page)
  await expect(page.getByTestId('jam-line')).toHaveText(/^Space: 8 bars, then it stops/)
  // a tap in the count-in and in the run stops nothing and starts nothing over
  await tap(page)
  const origin = await playBars(page, eight([62, 65, 69]))
  await page.waitForTimeout(2 * BAR)
  await tap(page)
  await playing(page)
  expect(await page.evaluate(() => (window as DevWindow).__keyflow!.groove.runOrigin())).toBe(
    origin,
  )

  await footAcross(page, origin + 9 * BAR - 500, '[data-testid="exercise-result"]')
  await nothing(page)
  await expect(page.getByTestId('exercise-result')).toHaveAttribute('data-met', 'true')
  await tap(page)
  await playing(page)
  await page.keyboard.press('Enter')
  await stopped(page)

  // with none chosen again, only a pedal
  await picker.selectOption({ label: 'Free play' })
  await tap(page)
  await nothing(page)
})

test('Licks: a tap climbs the ladder, and none counts before the pass is graded', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await open(page, 'jam')
  await page.getByRole('radio', { name: 'Licks' }).check()
  await blur(page)
  const panel = page.getByTestId('licks')
  await expect(panel.getByRole('button', { name: /^Listen/ })).toHaveClass(/primary/)
  await tap(page)
  await playing(page)
  await tap(page) // while it plays: nothing
  await playing(page)

  // the groove stops a moment before the pass is over: a tap in between is before the step shows
  const early = await page.evaluate(
    () =>
      new Promise<boolean>((done) => {
        const look = () => {
          if (document.querySelector('.transport-play[data-on="true"]'))
            return requestAnimationFrame(look)
          void (window as DevWindow).__keyflow!.inject([
            { kind: 'pedal', down: true },
            { kind: 'pedal', down: false },
          ])
          // the panel's Stop still shows, so the pass wasn't over
          done(document.querySelector('[data-testid="licks"] button[data-on="true"]') !== null)
        }
        look()
      }),
  )
  expect(early, 'the tap came before the pass was over').toBe(true)
  const along = panel.getByRole('button', { name: /^Play along at / })
  await expect(along).toHaveClass(/primary/)
  await expect(along.locator('kbd')).toHaveText(['Enter', 'Pedal'])
  await nothing(page)
  await tap(page)
  await playing(page)
  await expect(panel.getByRole('button', { name: 'Stop' })).toBeVisible()
})

test('Comp: a tap starts a run once a progression is chosen, and Play holds its size', async ({
  page,
}) => {
  await open(page, 'comp')
  await tap(page)
  await nothing(page)
  await expect(transport(page).locator('kbd')).toHaveText(['Enter'])

  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await blur(page)
  await expect(transport(page)).toHaveClass(/primary/)
  await expect(transport(page).locator('kbd')).toHaveText(['Enter', 'Pedal'])
  // the transport keeps its one row with both keys on Play, and nothing in it moves as it plays
  const row = () =>
    page.locator('.transport').evaluate((t) => ({
      height: t.getBoundingClientRect().height,
      play: t.querySelector('.transport-play')!.getBoundingClientRect().width,
    }))
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    const rest = await row()
    expect(rest.height, `one row at ${size.width}`).toBeLessThan(60)
    await tap(page)
    await playing(page)
    await expect(transport(page).locator('kbd')).toHaveText(['Enter'])
    expect(await row()).toEqual(rest)
    await tap(page) // while it plays: nothing
    await playing(page)
    await page.keyboard.press('Enter')
    await stopped(page)
  }
})

// ---- In a Today block ----

const card = (page: Page) => page.getByTestId('drills')

/** Starts an hour's day and opens its block titled `title`, `min` minutes ago for its first run. */
async function openBlock(page: Page, title: RegExp, min: number) {
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await card(page).getByText('60 min', { exact: true }).click()
  await expect(page.getByTestId('today-blocks').locator('li').nth(1)).toBeVisible()
  await page.evaluate((ms) => {
    const now = performance.now.bind(performance)
    performance.now = () => now() - (location.hash === '#/practice' ? ms : 0)
  }, min * 60_000)
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  await expect(page.getByTestId('drill-prompt')).toBeVisible()
  await page.keyboard.press('Escape')
  const next = card(page).getByRole('button', { name: /^Next: / })
  while (!title.test((await next.textContent())!)) {
    const was = await next.textContent()
    await card(page).getByRole('button', { name: 'Skip it' }).click()
    await expect(next).not.toHaveText(was!)
  }
  await next.click()
  await expect(page.getByTestId('day-block')).toBeVisible()
  await page.locator('.view').click({ position: { x: 5, y: 5 } }) // any press starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
}
async function practice(page: Page, items: string[], daysAgo = 0) {
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.evaluate(
    async ([items, now]) => {
      const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
      for (const id of items) await (window as DevWindow).__keyflow!.items.record(id, 3, good, now)
    },
    [items, Date.now() - daysAgo * 86_400_000] as const,
  )
}
/** The block's yellow button is `name`, with both keys on it, its label whole. */
async function step(page: Page, name: RegExp) {
  const button = page.getByTestId('block-step').getByRole('button', { name })
  await expect(button).toHaveClass(/primary/, { timeout: 30_000 })
  await expect(button).toBeVisible()
  await expect(button.locator('kbd')).toHaveText(['Enter', 'Pedal'])
  const cut = await button.locator('.day-note-next').evaluate((e) => e.scrollWidth - e.clientWidth)
  expect(cut, 'px of the label cut off').toBeLessThanOrEqual(0)
}

test('Today’s solo block: a tap starts it, goes again and goes on', async ({ page }) => {
  test.setTimeout(120_000)
  await practice(page, [])
  await openBlock(page, /Three-note solo/, 6)
  await page.getByTestId('groove').getByLabel('Tempo').fill(String(BPM))
  await blur(page)
  await hearFirst(page)
  await tap(page)
  await playing(page)
  await playBars(page, eight([62, 65, 67], [69, 72])) // five notes, not three: missed
  const land = page.getByTestId('exercise-land')
  await expect(land).toHaveText('Which did you land on most? Play it.', { timeout: 30_000 })
  await tap(page) // skips Three-note solo's question, as Enter does
  await expect(land).toHaveCount(0)
  await step(page, /^Again/)
  await nothing(page)
  await tap(page)
  await playing(page)
  await playBars(page, eight([62, 65, 67]))
  await expect(page.locator('[data-met="true"]')).toBeVisible({ timeout: 30_000 })
  await tap(page)
  await step(page, /^Next: /)
  await tap(page)
  await expect(page.getByTestId('day-block')).toHaveText(/^Today, block 3 of /)
})

// P14-T5
test('a 5-minute day runs from its first answer to its end by the pedal alone', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await practice(page, [])
  await card(page).getByText('5 min', { exact: true }).click()
  await expect(page.getByTestId('today-blocks').locator('li').nth(1)).toContainText('3 min')
  // its solo opens as if two minutes ago, so one met goal is enough
  await page.evaluate(() => {
    const now = performance.now.bind(performance)
    performance.now = () => now() - (location.hash === '#/practice' ? 120_000 : 0)
  })
  await blur(page)
  await page.keyboard.press('Enter') // starts sound too: browsers want a key or a click for that
  const count = page.getByTestId('session-count')
  for (const [i, note] of [60, 62, 64].entries()) {
    await expect(count).toHaveText(`Drill ${i + 1} of 3`)
    await inject(page, [
      { kind: 'noteOn', note, velocity: 0.8 },
      { kind: 'noteOff', note, at: 50 },
    ])
    await expect(page.getByTestId('drill-result')).toContainText('Right')
    if (i < 2) await tap(page)
  }
  // the tap that ends the last drill, and one straight after it, don't take the end's step
  await inject(page, [pedal(true), pedal(false, 120), pedal(true, 200), pedal(false, 320)])
  const next = page.getByRole('button', { name: /^Next: Three-note solo/ })
  await expect(next).toHaveClass(/primary/)
  await expect(next.locator('kbd')).toHaveText(['Enter', 'Pedal'])
  await page.waitForTimeout(1000)
  await expect(page).toHaveURL(/#\/practice$/)
  await tap(page)
  await expect(page).toHaveURL(/#\/jam$/)

  await tap(page)
  await expect(page.getByTestId('jam-line')).toHaveText(/^Listen: an example of /)
  await expect(transport(page)).toHaveAttribute('data-on', 'false', { timeout: 30_000 })
  await tap(page)
  await playing(page)
  await playBars(page, eight([62, 65, 67]), 108)
  const land = page.getByTestId('exercise-land')
  await expect(land).toHaveText('Which did you land on most? Play it.', { timeout: 30_000 })
  await tap(page) // skips the question
  await step(page, /^Finish today/)
  await tap(page)
  await expect(page).toHaveURL(/#\/practice$/)
  await expect(page.getByTestId('today-line')).toContainText('That’s today.')
  await tap(page) // the day is over: only a pedal
  await expect(page.getByTestId('today-line')).toContainText('That’s today.')
})

test('Today’s lick block: a tap goes on to the next block', async ({ page }) => {
  test.setTimeout(60_000)
  await practice(page, ['lick:pocket-pickup:E'], 30)
  await openBlock(page, /Pocket pickup in E/, 60) // its minutes are up
  await expect(page.getByRole('button', { name: /^Play from memory/ })).toHaveClass(/primary/)
  await tap(page)
  await playing(page)
  await playBars(page, [[71]], 108)
  await step(page, /^Next: /)
  const at = page.getByTestId('day-block')
  const was = await at.textContent()
  await tap(page)
  await expect(at).not.toHaveText(was!)
})

test('Today’s comp block: a tap starts it, plays the next step and goes on', async ({ page }) => {
  test.setTimeout(120_000)
  await practice(page, ['chord:D:min:root', 'chord:G:maj:root'])
  await openBlock(page, /Comp the Dorian funk vamp in D/, 6)
  await page.getByTestId('groove').getByLabel('Tempo').fill(String(BPM))
  await blur(page)
  await tap(page)
  await playing(page)
  await playBars(page, eight([62], [55])) // each chord's root
  await step(page, /^Play Shells/)
  await tap(page)
  await playing(page)
  await expect(page.getByTestId('jam-line')).toHaveText(/^Shells: /)
  await page.keyboard.press('Enter')
  await stopped(page)
  await page.getByRole('radio', { name: 'In time', exact: true }).check()
  await blur(page)
  await step(page, /^Play In time/)
  await tap(page)
  await playing(page)
  await playBars(page, eight([60, 65, 69, 74], [59, 65, 67, 74]))
  await step(page, /^Next: |^Finish today/)
  await tap(page)
  await expect(page).not.toHaveURL(/#\/comp$/)
})

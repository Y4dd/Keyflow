import { expect, test, type Page } from '@playwright/test'
import { expectViewFits, expectViewFitsEverywhere } from './fit.ts'

// The Practice screen (P2-T13): a start screen with one Start, then each drill on a stage right
// above the pinned keyboard, so the prompt and the keys its hints mark are on screen together.
// 1280×720 is the default viewport; 1536×730 stands in for a 1080p laptop at 125% scaling with a
// maximised browser (the user's real screen is P2-T12's manual check).

interface DevApi {
  drill(item: string, opts?: { build?: boolean; bpm?: number }): void
  inject(events: Record<string, unknown>[]): Promise<void>
  items: {
    record(
      id: string,
      rating: number,
      attempt: { ms: number | null; hintLevel: number; wrongNotes: number },
    ): Promise<unknown>
  }
}
type DevWindow = Window & { __keyflow?: DevApi }

const SIZES = [
  { width: 1280, height: 720 },
  { width: 1536, height: 730 },
]

async function open(page: Page) {
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}
const canvas = (page: Page) => page.locator('canvas.piano-canvas')
const start = (page: Page) => page.getByRole('button', { name: 'Start today’s session' })
/** The canvas keyboard's pixels as a hash, to see the hint's marks drawn (as in highlight.spec). */
const canvasHash = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('canvas.piano-canvas')!
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let h = 0
    for (let i = 0; i < data.length; i += 4) h = (h * 31 + data[i]! + data[i + 1]! * 7) | 0
    return h
  })

test('a session runs on the stage over the keys, then offers the start screen again', async ({
  page,
}) => {
  await open(page)
  await expect(start(page)).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('progress-empty')).toBeVisible() // a new learner: no grid yet
  await expect(page.locator('table.heatmap')).toHaveCount(0)
  await expectViewFitsEverywhere(page, 'on the empty start')

  await start(page).click()
  for (const [i, note] of [60, 62, 64].entries()) {
    await expect(page.getByTestId('session-count')).toHaveText(`Session: ${i + 1} of 3`)
    await expect(page.locator('.session-dots li[data-at="now"]')).toHaveCount(1)
    await expect(start(page)).toHaveCount(0) // one yellow action at a time
    await expect(page.getByTestId('progress')).toHaveCount(0)
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await expect(page.getByTestId('drill-prompt')).toBeInViewport({ ratio: 1 })
      await expect(canvas(page)).toBeInViewport({ ratio: 1 })
      await expectViewFits(page, 'on a drill')
    }
    await page.evaluate(
      (note) =>
        (window as DevWindow).__keyflow!.inject([
          { kind: 'noteOn', note, velocity: 0.8 },
          { kind: 'noteOff', note, at: 50 },
        ]),
      note,
    )
    // the next drill comes by itself a beat after the keys are up
    await expect(page.getByTestId('drill-result')).toContainText('Right')
  }
  await expect(page.getByTestId('session-done')).toBeInViewport()
  await expectViewFits(page, 'at the session end')
  await expect(page.getByTestId('session-summary')).toHaveText('3 drills: 3 right on your own.')
  await expect(start(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to progress' }).click()
  await expect(start(page)).toBeVisible()
  await expect(page.getByTestId('progress-empty')).toBeVisible() // geography isn't in the grid
  await expect(page.getByTestId('progress-days')).toHaveText(
    'You practised on 1 of the last 14 days.',
  )
})

test('the tallest stage keeps the prompt, the hint and the marked keys on screen', async ({
  page,
}) => {
  await page.clock.install()
  await open(page)
  // a scale in time before Timing is calibrated: the prompt, its detail and the timing offer
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.drill('scale:D:minPent:asc1', { bpm: 70 }),
  )
  await expect(page.getByTestId('timing-offer')).toBeVisible()
  const hint = page.getByTestId('drill-hint')
  const toLevel = async (level: string) => {
    await expect(async () => {
      await page.clock.runFor(1000)
      await expect(hint).toHaveAttribute('data-level', level, { timeout: 100 })
    }).toPass()
    await page.clock.runFor(50) // the hint's redraw, in the next animation frame
  }
  await toLevel('2') // marks only the root, as level 1 does
  const before = await canvasHash(page)
  await toLevel('3')
  // level 3's keys are drawn marked on the keyboard
  expect(await canvasHash(page)).not.toBe(before)
  for (const size of SIZES) {
    await page.setViewportSize(size)
    for (const id of ['drill-prompt', 'drill-hint', 'timing-offer'])
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 })
    await expect(canvas(page)).toBeInViewport({ ratio: 1 })
  }
  await expectViewFitsEverywhere(page, 'on the tallest stage')
})

// Hands on the keys (P2-T19): with no mouse after Start, Enter and a pedal tap each move on only
// once the answer is right; Escape closes. Under a fake clock, so the beat waits until told.
test('Enter and a pedal tap move on only after a right answer, and the beat moves on by itself', async ({
  page,
}) => {
  await page.clock.install()
  await open(page)
  const count = page.getByTestId('session-count')
  const result = page.getByTestId('drill-result')
  const send = (events: Record<string, unknown>[]) =>
    page.evaluate((events) => (window as DevWindow).__keyflow!.inject(events), events)
  const tap = (note: number) =>
    send([
      { kind: 'noteOn', note, velocity: 0.8 },
      { kind: 'noteOff', note },
    ])
  const pedalTap = () =>
    send([
      { kind: 'pedal', down: true },
      { kind: 'pedal', down: false },
    ])

  await page.keyboard.press('Enter') // the start screen's one yellow step
  await expect(count).toHaveText('Session: 1 of 3')
  await page.keyboard.press('Enter') // not yet answered: Enter is no Skip
  await pedalTap()
  await expect(count).toHaveText('Session: 1 of 3')
  await tap(60)
  await expect(result).toContainText('Right')
  await expect(page.getByRole('button', { name: 'Next' })).toHaveClass('primary')
  await page.keyboard.press('Enter')
  await expect(count).toHaveText('Session: 2 of 3')

  await tap(62)
  await expect(result).toContainText('Right')
  await pedalTap()
  await expect(count).toHaveText('Session: 3 of 3')

  // held, the answer stays; let go, the next one comes a beat later
  await send([{ kind: 'noteOn', note: 64, velocity: 0.8 }])
  await expect(result).toContainText('Right')
  await page.clock.runFor(2000)
  await expect(count).toHaveText('Session: 3 of 3')
  await send([{ kind: 'noteOff', note: 64 }])
  await page.clock.runFor(900)
  await expect(page.getByTestId('session-done')).toHaveCount(0)
  await page.clock.runFor(200)
  await expect(page.getByTestId('session-summary')).toHaveText('3 drills: 3 right on your own.')
  await page.keyboard.press('Enter') // a late Enter for the last drill doesn't take the end's step
  await expect(page.getByTestId('session-done')).toBeVisible()
  await page.clock.runFor(1000)
  await page.keyboard.press('Enter') // Back to progress, the end's yellow step
  await expect(start(page)).toBeVisible()

  await page.keyboard.press('Enter')
  await expect(count).toHaveText(/^Session: 1 of/)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('drill-prompt')).toHaveCount(0)
  await expect(start(page)).toBeVisible()
})

test('a chord’s hint marks sit above the split, so one sound plays the whole chord', async ({
  page,
}) => {
  await page.clock.install()
  await open(page)
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('chord:E:min:root'))
  const hint = page.getByTestId('drill-hint')
  await expect(async () => {
    await page.clock.runFor(1000)
    await expect(hint).toHaveAttribute('data-level', '3', { timeout: 100 })
  }).toPass()
  // E3 G3 B3 would straddle the G3 split: an octave up
  await expect(hint).toHaveAttribute('data-keys', '64 67 71')
})

test('with one item practised, the start row leaves the grid on screen at 1280×720', async ({
  page,
}) => {
  await open(page)
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.items.record('chord:E:min:root', 3, {
      ms: 1500,
      hintLevel: 0,
      wrongNotes: 0,
    }),
  )
  await page.reload()
  await expect(start(page)).toBeInViewport({ ratio: 1 })
  await expect(page.locator('table.heatmap')).toBeInViewport()
})

import { expect, test, type Page } from '@playwright/test'
import { expectViewFits, expectViewFitsEverywhere, FIT_SIZES } from './fit.ts'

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
      now?: number,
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
/** A finished day's step: more of what you know, outlined (P7-T8's backlog). */
const more = (page: Page) => page.getByRole('button', { name: 'Practice more' })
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
  await expect(more(page)).toBeVisible() // the day (5 minutes: Core alone) is done
  await expect(page.getByTestId('progress-empty')).toBeVisible() // geography isn't in the grid
  await expect(page.getByTestId('progress-days')).toHaveText('Practised on 1 of the last 14 days.')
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
  await toLevel('1')
  const anchor = await canvasHash(page)
  await toLevel('2') // marks only the root, as level 1 does, plus the ruler (P3-T8)
  const before = await canvasHash(page)
  expect(before).not.toBe(anchor)
  await toLevel('3')
  // level 3's keys are drawn marked on the keyboard
  expect(await canvasHash(page)).not.toBe(before)
  // read from the stand: the result line's size and bone (P2-T26)
  const style = (id: string) =>
    page.getByTestId(id).evaluate((e) => [getComputedStyle(e).fontSize, getComputedStyle(e).color])
  expect(await style('drill-hint')).toEqual(await style('drill-result'))
  for (const size of SIZES) {
    await page.setViewportSize(size)
    for (const id of ['drill-prompt', 'drill-hint', 'timing-offer'])
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 })
    await expect(canvas(page)).toBeInViewport({ ratio: 1 })
  }
  await expectViewFitsEverywhere(page, 'on the tallest stage')
})

// P4-T18: the tallest chord stage, a contrast drill's prompt and white-key detail with a miss's
// action, what was played and a hint, fits; then the why after the answer does too
test('a miss’s action, the played line and a hint fit, and so does the why after', async ({
  page,
}) => {
  await page.clock.install()
  await open(page)
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('chord:Db:min:contrast'))
  const keys = (notes: number[]) =>
    page.evaluate(
      (events) => (window as DevWindow).__keyflow!.inject(events),
      notes.map((note) => ({ kind: 'noteOn', note, velocity: 0.8 })),
    )
  const lift = (notes: number[]) =>
    page.evaluate(
      (events) => (window as DevWindow).__keyflow!.inject(events),
      notes.map((note) => ({ kind: 'noteOff', note })),
    )
  await keys([61, 65, 69]) // D♭ augmented for D♭ major
  await expect(page.getByTestId('drill-played')).toHaveText('You played D♭ augmented.')
  await lift([61, 65, 69])
  const hint = page.getByTestId('drill-hint')
  await expect(async () => {
    await page.clock.runFor(1000)
    await expect(hint).toHaveAttribute('data-level', '2', { timeout: 100 })
  }).toPass()
  await keys([61, 65, 69]) // the miss again, under the hint
  await expect(page.getByTestId('drill-played')).toBeVisible()
  for (const size of SIZES) {
    await page.setViewportSize(size)
    for (const id of ['drill-prompt', 'drill-result', 'drill-hint'])
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 })
    await expect(canvas(page)).toBeInViewport({ ratio: 1 })
  }
  await expectViewFitsEverywhere(page, 'with a miss and a hint')
  await lift([69])
  await keys([68]) // D♭ major
  await lift([65, 68])
  await keys([64, 67]) // D♭ diminished for D♭ minor: a why for after
  await lift([67])
  await keys([68]) // D♭ minor
  await expect(page.getByTestId('drill-why')).toBeVisible()
  for (const size of SIZES) {
    await page.setViewportSize(size)
    await expect(page.getByTestId('drill-why')).toBeInViewport({ ratio: 1 })
  }
  await expectViewFitsEverywhere(page, 'with the why after the answer')
})

// Polish D3: the stage's top row is pinned to the view's top, so its exit never moves between a
// one-line drill and the tallest one. A drill from Learn has one exit (P2-T36, D3).
test('the stage’s top row holds still across drills of different heights', async ({ page }) => {
  await open(page)
  const row = page.locator('.stage-bar').getByRole('button')
  const where = async () => {
    const view = (await page.locator('main.view').boundingBox())!
    const boxes = await Promise.all((await row.all()).map(async (b) => (await b.boundingBox())!))
    expect(boxes).toHaveLength(1)
    await expect(row).toHaveText(/^Back to Learn/)
    // at the view's top, inside its 16px padding, not riding on the prompt
    for (const b of boxes) expect(b.y - view.y).toBeLessThan(24)
    return boxes.map((b) => [Math.round(b.x), Math.round(b.y)])
  }
  for (const size of SIZES) {
    await page.setViewportSize(size)
    await page.evaluate(() => (window as DevWindow).__keyflow!.drill('geo:F#'))
    await expect(page.getByTestId('drill-prompt')).toHaveText('The note F♯')
    const short = await where()
    await page.evaluate(() =>
      (window as DevWindow).__keyflow!.drill('scale:D:minPent:asc1', { bpm: 70 }),
    )
    await expect(page.getByTestId('timing-offer')).toBeVisible()
    expect(await where()).toEqual(short)
  }
})

// P2-T33: the drill stands centred in the room between the pinned top row and the stage's foot
// (the dock and keys below), for a one-line drill and the tallest one, at every
// size and keyboard height; answered, the tallest one doesn't move.
test('the drill sits centred between the top row and the keys', async ({ page }) => {
  await open(page)
  const offCentre = (what: string) =>
    page.evaluate((what) => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
      const bar = box('.stage-bar')
      const stage = box('.drill-stage')
      const drill = box('.drill-stage .drill')
      const room = (bar.bottom + stage.bottom) / 2
      return { what, off: Math.round((drill.top + drill.bottom) / 2 - room) }
    }, what)
  const centred = async (what: string) => {
    for (const size of SIZES) {
      await page.setViewportSize(size)
      const at = `${what} at ${size.width}×${size.height}`
      expect(Math.abs((await offCentre(at)).off), at).toBeLessThanOrEqual(2)
    }
    await page.setViewportSize(SIZES[0])
  }
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('geo:F#'))
  await expect(page.getByTestId('drill-prompt')).toHaveText('The note F♯')
  await centred('a one-line drill')

  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.drill('scale:D:minPent:asc1', { bpm: 70 }),
  )
  await expect(page.getByTestId('timing-offer')).toBeVisible()
  await centred('the tallest drill')
  const before = (await page.getByTestId('drill-prompt').boundingBox())!.y
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject(
      [62, 65, 67, 69, 72, 74].flatMap((note, i) => [
        { kind: 'noteOn', note, velocity: 0.8, at: i * 857 },
        { kind: 'noteOff', note, at: i * 857 + 400 },
      ]),
    ),
  )
  await expect(page.getByTestId('drill-result')).toContainText('Right')
  expect((await page.getByTestId('drill-prompt').boundingBox())!.y).toBe(before)
})

// Hands on the keys (P2-T19): with no mouse after Start, Enter and a pedal tap each move on only
// once the answer is right; Escape closes. Under a fake clock, so the beat waits until told.
test('Enter and a pedal tap move on only after a right answer, and the beat moves on by itself', async ({
  page,
}) => {
  // paused before the page loads, so only runFor moves time: an installed clock flows with the
  // wall clock, and under load the last 100 ms of the beat ran out before the test looked
  const T = Date.parse('2026-12-01T10:00:00Z')
  await page.clock.install({ time: T })
  await page.clock.pauseAt(T + 1000)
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

  await expect(start(page)).toBeEnabled() // Enter works once the start screen listens
  await page.keyboard.press('Enter') // the start screen's one yellow step
  await expect(count).toHaveText('Session: 1 of 3')
  await page.keyboard.press('Enter') // not yet answered: Enter is no Skip
  await pedalTap()
  await expect(count).toHaveText('Session: 1 of 3')
  await tap(60)
  await expect(result).toContainText('Right')
  await expect(page.getByRole('button', { name: 'Next' })).toHaveClass(/\bprimary\b/)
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
  await expect(more(page)).toBeVisible()

  // the day is done: Enter has no step to take, and Practice more is pressed, not keyed
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('drill-prompt')).toHaveCount(0)
  await more(page).click()
  await expect(count).toHaveText(/^Session: 1 of/)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('drill-prompt')).toHaveCount(0)
  await expect(more(page)).toBeVisible()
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

// P3-T3: a voicing drill through the simulated source: the shell with its root added counts
test('a guide-tone drill takes the 3rd and 7th, with the root added', async ({ page }) => {
  await open(page)
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('chord:D:m7:guide'))
  await expect(page.getByTestId('drill-prompt')).toHaveText('Dm7 guide tones')
  await expect(page.getByText('The 3rd and 7th. The root is optional.')).toBeVisible()
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject(
      [50, 65, 72].map((note) => ({ kind: 'noteOn', note, velocity: 0.8 })),
    ),
  )
  await expect(page.getByTestId('drill-result')).toContainText('Right')
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject(
      [50, 65, 72].map((note) => ({ kind: 'noteOff', note })),
    ),
  )
})

/** A day's blocks once comping is open, on Answer the groove's turn (P13-T2). */
const BLOCKS: Record<number, number> = { 5: 1, 15: 2, 30: 4, 60: 5 }

/**
 * The start fits (P2-T26) at both sizes: the view doesn't scroll, and no table spills out of the
 * fitted heatmap box, down or sideways (which the view's own padding could hide from
 * expectViewFits).
 */
async function expectStartFits(page: Page, what: string, lengths = [5]) {
  for (const m of lengths) {
    await page.getByTestId('drills').getByText(`${m} min`, { exact: true }).click()
    await expect(page.getByTestId('today-blocks').locator('li')).toHaveCount(BLOCKS[m]!)
    // an hour's five blocks take the heatmap's room, and only they do (P13-T3)
    await expect(page.locator('.heatmaps')).toBeVisible({ visible: m !== 60 })
    await expectStartFitsNow(page, `${what}, ${m} minutes planned`)
  }
}
async function expectStartFitsNow(page: Page, what: string) {
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    const where = `at ${size.width}×${size.height} ${what}`
    await expectViewFits(page, where)
    const spill = await page.locator('.heatmaps').evaluate((box) => {
      const bottom = box.getBoundingClientRect().bottom
      const row = box.querySelector('.heatmaps-row')!
      const tables = [...box.querySelectorAll('table')].map((t) => t.getBoundingClientRect())
      return {
        down: Math.max(...tables.map((t) => t.bottom - bottom)),
        across: row.scrollWidth - row.clientWidth,
      }
    })
    expect(
      spill.down,
      `a table spills ${spill.down}px below the heatmaps ${where}`,
    ).toBeLessThanOrEqual(0.5)
    expect(
      spill.across,
      `the tables spill ${spill.across}px sideways ${where}`,
    ).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize(FIT_SIZES[0])
}

// The start screen fits (P2-T26): the heatmap shows only rows with something open, a table per
// track side by side, and its cells shrink to the room left, so nothing scrolls even with every
// chord and scale type open.
test('the whole Practice start fits: 16 items, every triad and scale, every type', async ({
  page,
}) => {
  await open(page)
  const record = (id: string, daysAgo = 0) =>
    page.evaluate(
      ([id, now]) =>
        (window as DevWindow).__keyflow!.items.record(
          id,
          3,
          { ms: 1500, hintLevel: 0, wrongNotes: 0 },
          now,
        ),
      [id, Date.now() - daysAgo * 86_400_000] as const,
    )
  const row = (id: string) => page.locator(`td[data-item="${id}"] .mark[data-level="shaky"]`)
  const cell = () =>
    page
      .locator('.heatmap td')
      .first()
      .evaluate((td) => (td as HTMLElement).offsetHeight)

  // a first week: minor triads and minor pentatonic in six keys, four major triads
  for (const k of ['C', 'D', 'E', 'F', 'G', 'A']) {
    await record(`chord:${k}:min:root`)
    await record(`scale:${k}:minPent:asc1`)
  }
  for (const k of ['C', 'D', 'E', 'G']) await record(`chord:${k}:maj:root`)
  await expect(row('chord:G:maj:root')).toBeVisible()
  await expect(page.locator('table.heatmap')).toHaveCount(2) // no 7ths open: no 7ths table
  await expectStartFits(page, 'with 16 items')
  await expect(start(page)).toBeInViewport({ ratio: 1 })
  expect(await cell()).toBe(30) // room to spare, so the cells are the full 30px

  // every scale and triad type, 7ths still to open: the tallest track and the count line, with
  // nine days in a row so the days line is at its longest
  const rest = [
    'scale:C:major:asc1',
    'scale:C:minor:asc1',
    'scale:C:blues:asc1',
    'scale:C:dorian:asc1',
    'scale:C:majPent:asc1',
    'scale:C:mixolydian:asc1',
    'chord:C:dim:root',
    'chord:C:sus2:root',
    'chord:C:sus4:root',
    'chord:C:maj:inv1',
    'chord:C:min:inv1',
    'chord:C:maj:inv2',
    'chord:C:min:inv2',
  ]
  for (const [i, id] of rest.entries()) await record(id, i % 9)
  await expect(row('chord:C:min:inv2')).toBeVisible()
  await expect(page.getByTestId('progress-days')).toContainText('9 in a row')
  await expect(page.getByTestId('progress-more')).toHaveText('29 more types open as you go.')
  await expectStartFits(page, 'with every triad and scale open', [60, 30, 15, 5])
  // past two short tracks, one shows at a time (the P3-T10 audit's full grid): the newest open
  // here, since note names are what's next, its ten rows over two tables at nearly full size
  const tracks = page.getByRole('radiogroup', { name: 'Track' })
  await expect(tracks.getByRole('radio', { name: 'Triads' })).toBeChecked()
  await expect(page.locator('table.heatmap')).toHaveCount(2)
  await expect(page.locator('td[data-item="scale:C:major:asc1"]')).toHaveCount(0)
  expect(await cell()).toBeGreaterThanOrEqual(24)
  await tracks.getByText('Scales').click()
  await expect(page.locator('td[data-item="scale:C:major:asc1"]')).toHaveCount(1)
  await expect(page.locator('table.heatmap')).toHaveCount(2)
  await expectStartFits(page, 'showing the scales')

  // five tracks with types still to open: the tallest column of chips over the count line
  for (const shape of ['any', 'guide', 'shell']) await record(`chord:C:m7:${shape}`)
  await expect(tracks.getByRole('radio')).toHaveCount(5)
  await expect(page.getByTestId('progress-more')).toBeVisible()
  await expectStartFits(page, 'with five tracks begun', [60, 30, 15, 5])

  // one item of each of the 45 types: five tracks, every row (P3-T3 added the voicings, P4-T17
  // the contrast drill, P8-T4 the triad over a bass, P10-T5 the jazz shapes' own track)
  const sevenths = ['m7', '7', 'maj7']
  for (const id of [
    ...sevenths.flatMap((q) => [`chord:C:${q}:any`, `chord:C:${q}:inv2`, `chord:C:${q}:guide`]),
    ...['m9', '9', 'maj9'].map((q) => `chord:C:${q}:rootless`),
    'chord:C:7sus4:any',
    'chord:C:min:contrast',
    'chord:C:maj:over2',
    ...[...sevenths, 'm7b5'].map((q) => `chord:C:${q}:shell`),
    ...['m9', '9', 'maj9', 'm7b5', '7b9'].flatMap((q) => [
      `chord:C:${q}:rootA`,
      `chord:C:${q}:rootB`,
    ]),
  ])
    await record(id)
  await tracks.getByText('Voicings').click()
  await expect(row('chord:C:7sus4:any')).toBeVisible()
  await expect(tracks.getByRole('radio')).toHaveCount(5)
  await expect(page.getByRole('table', { name: /^Voicings/ })).toHaveCount(2)
  expect(await cell()).toBeGreaterThanOrEqual(24)
  await expectStartFits(page, 'showing the voicings')
  await tracks.getByText('Jazz shapes').click()
  await expect(row('chord:C:7b9:rootB')).toBeVisible()
  await expect(page.getByRole('table', { name: /^Jazz shapes/ })).toHaveCount(2)
  // its 14 rows, the tallest track: eight then six, so Dominant 9th's rootless A and B share a
  // table (P10-T7 audit), and the cells give way a little
  const first = page.getByRole('table', { name: 'Jazz shapes', exact: true })
  await expect(first.locator('td[data-item="chord:C:9:rootA"]')).toHaveCount(1)
  await expect(first.locator('td[data-item="chord:C:9:rootB"]')).toHaveCount(1)
  expect(await cell()).toBeGreaterThanOrEqual(21)
  await page.screenshot({ path: test.info().outputPath('practice-full-grid.png') })
  await expect(page.getByTestId('progress-more')).toHaveCount(0) // nothing left to open
  await expectStartFits(page, 'with every type open', [60, 30, 15, 5])
  // no room for eight rows under a 30-minute plan: the chips stay, to pick a shorter track
  await page.getByTestId('drills').getByText('30 min', { exact: true }).click()
  await expect(first).toBeHidden()
  await tracks.getByText('Triads').click()
  await expect(page.locator('table.heatmap').first()).toBeVisible()
  await expectStartFits(page, 'back on the triads', [30])
})

import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

// The Today screen (P7-T2): Practice's start screen runs a day of blocks for the minutes chosen,
// Core here, then each Apply block in its mode, where a run's result shows with Again and Next
// beside it until the block ends (P13-T6). The plans themselves are unit-tested (src/practice/today.test.ts), the modes' entry
// points in apply.spec.ts. Browsers are muted.

type SimEvent = Record<string, unknown> & { kind: string; at?: number }
interface DevApi {
  inject(events: SimEvent[], start?: number): Promise<void>
  flushSettings(): Promise<void>
  apply(opens: Record<string, unknown>): Promise<string>
  groove: { runOrigin(): number | null }
  pianoKey(note: number): { lit: boolean; tier: string | null } | null
  items: {
    record(
      id: string,
      rating: number,
      attempt: { ms: number | null; hintLevel: number; wrongNotes: number },
      now?: number,
    ): Promise<unknown>
    get(id: string): Promise<{ card: { dueAt: Date; reps: number } } | undefined>
    logs(id: string): Promise<{ rating: number; hintLevel: number; repeat?: true; run?: true }[]>
  }
}
type DevWindow = Window & { __keyflow?: DevApi }

test.beforeEach(async ({ page }) => {
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
})

const card = (page: Page) => page.getByTestId('drills')
const blocks = (page: Page) => page.getByTestId('today-blocks').locator('li')
const line = (page: Page) => page.getByTestId('today-line')
/** What the canvas keyboard shows on `note` (`lit: false`: drawn as the help level says). */
const key = (page: Page, note: number) =>
  page.evaluate((n) => (window as DevWindow).__keyflow!.pianoKey(n), note)
/** Waits for `note` to light as it plays. */
const lit = (page: Page, note: number) =>
  page.waitForFunction((n) => (window as DevWindow).__keyflow!.pianoKey(n)?.lit, note)
const tap = (page: Page, note: number) =>
  page.evaluate(
    (note) =>
      (window as DevWindow).__keyflow!.inject([
        { kind: 'noteOn', note, velocity: 0.8 },
        { kind: 'noteOff', note, at: 50 },
      ]),
    note,
  )

/** A new learner's Core: the first three white keys. */
async function playCore(page: Page) {
  for (const [id, note] of [
    ['geo:C', 60],
    ['geo:D', 62],
    ['geo:E', 64],
  ] as const) {
    await expect(card(page).locator('[data-item]')).toHaveAttribute('data-item', id)
    await tap(page, note)
    await expect(page.getByTestId('drill-result')).toContainText('Right')
  }
  await expect(page.getByTestId('session-done')).toBeVisible()
}

async function startSound(page: Page) {
  await page.locator('.view').click({ position: { x: 5, y: 5 } }) // any press starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
}

/** Plays `bars` (each bar's notes, held half of it) into the run now starting, at `bpm`. */
async function playBars(page: Page, bpm: number, bars: number[][]) {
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
}
const eight = (...bars: number[][]) => Array.from({ length: 8 }, (_, b) => bars[b % bars.length]!)

/**
 * Starts the day and opens its block titled `title`, skipping what comes before it. After a reload,
 * `min` waits for the saved minutes: until they're read it's the default 15.
 */
async function openBlock(page: Page, title: RegExp, min?: number) {
  if (min)
    await expect(card(page).getByRole('radio', { name: `${min} min`, exact: true })).toBeChecked()
  await expect(blocks(page).nth(1)).toBeVisible()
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
}

/** A block opened from Practice from now on counts as `min` minutes in as its first run ends. */
const openedAgo = (page: Page, min: number) =>
  page.evaluate((ms) => {
    const now = performance.now.bind(performance)
    performance.now = () => now() - (location.hash === '#/practice' ? ms : 0)
  }, min * 60_000)

async function minutes(page: Page, m: number) {
  await card(page).getByText(`${m} min`, { exact: true }).click()
  await expect(card(page).getByRole('radio', { name: `${m} min`, exact: true })).toBeChecked()
}

test('a 15-minute day runs Core, then its solo block in Jam, and ends; the minutes are kept', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const chosen = (m: number) => card(page).getByRole('radio', { name: `${m} min`, exact: true })
  await expect(chosen(15)).toBeChecked() // the default (P14-T5)
  // 5 minutes has a solo in it too, a short one, and a saved 5 stays 5
  await minutes(page, 5)
  await page.evaluate(() => (window as DevWindow).__keyflow!.flushSettings())
  await page.reload()
  await expect(chosen(5)).toBeChecked()
  await expect(blocks(page)).toHaveCount(2)
  await expect(blocks(page).nth(1)).toContainText(/Three-note solo.*3 min/)
  await minutes(page, 15)
  await expect(blocks(page)).toHaveCount(2)
  await expect(blocks(page).nth(1)).toContainText(/Three-note solo.*1\d min/)

  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  await playCore(page)
  // the session's end offers the day's next block as its one step, in place of the jam
  const next = page.getByRole('button', { name: /^Next: Three-note solo/ })
  await expect(next).toHaveClass(/primary/)
  await expect(page.getByRole('button', { name: /^Jam/ })).toHaveCount(0)
  await openedAgo(page, 6) // past a third of its minutes, so a met goal is enough (P13-T10)
  await next.click()

  await expect(page).toHaveURL(/#\/jam$/)
  // P13-T7: what the block isn't about is hidden; its groove and key are named, not picked
  await expect(page.getByRole('radiogroup', { name: 'Panel' })).toHaveCount(0)
  for (const name of ['Exercise', 'Groove', 'Key', 'Take'])
    await expect(page.getByRole('combobox', { name, exact: true })).toHaveCount(0)
  await expect(page.getByTestId('block-groove')).toHaveText('Electro-funk vamp in D minor')
  // the goal, before any press
  await expect(page.getByTestId('exercise-ask')).toContainText('Solo on three notes.')
  // the mode says it's the day's and which block, beside the exercise; its own line stays whole
  // (P7-T8's backlog)
  await expect(page.getByTestId('takes').getByTestId('day-block')).toHaveText('Today, block 2 of 2')
  const jamLine = page.getByTestId('jam-line')
  expect(await jamLine.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await page.locator('.view').click({ position: { x: 5, y: 5 } }) // any press starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const groove = page.getByTestId('groove')
  await groove.getByLabel('Tempo').fill('140')
  // P12-T1: the block's keys start dark, whatever the saved level (Names, the default)
  await expect.poll(() => key(page, 62)).toMatchObject({ tier: null, lit: false })
  // the yellow button is the exercise's, and Enter presses it; Play is an outlined warm-up (P13-T7)
  await expect(page.locator('button.primary')).toHaveText(/^Hear one/)
  await expect(groove.getByRole('button', { name: /^Play/ })).toBeEnabled()
  await expectViewFitsEverywhere(page, 'with the exercise’s goal')
  // a new exercise is heard first; stopped, it hasn't ended the block, and Start is the step (P14-T3)
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('jam-line')).toHaveText('Listen: an example of Three-note solo.')
  await lit(page, 62) // the example's keys show, dark block or not
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('exercise-ask')).toContainText('borrow its rhythm')
  await expect(page.getByTestId('block-step')).toHaveCount(0)
  await expect(page.locator('button.primary')).toHaveText(/^Start Three-note solo/)
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('jam-line')).toHaveText(/^Three-note solo: 8 bars, then it stops/)
  // Show the keys lights them at the saved level for a bar (1.7 s at 140), then dark again
  await groove.getByRole('button', { name: 'Show the keys' }).click()
  await expect.poll(() => key(page, 62).then((k) => k?.tier && !k.lit)).toBeTruthy()
  await expect.poll(() => key(page, 62)).toMatchObject({ tier: null, lit: false })
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const bar = (4 * 60_000) / 140
  const events = Array.from({ length: 8 }, (_, b) =>
    [62, 65, 67].flatMap((note) => [
      { kind: 'noteOn', note, velocity: 0.6, at: (b + 1) * bar + 20 },
      { kind: 'noteOff', note, at: (b + 1) * bar + bar / 2 },
    ]),
  ).flat()
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )

  // Three-note solo's question (P12-T3): the block ends once it's answered on the keys, by a key
  // pressed the moment it shows. It used to show up to a second before a key counted.
  await page.waitForFunction(
    (note) => {
      const land = document.querySelector('[data-testid="exercise-land"]')?.textContent
      if (land !== 'Which did you land on most? Play it.') return false
      void (window as DevWindow).__keyflow!.inject([
        { kind: 'noteOn', note, velocity: 0.6 },
        { kind: 'noteOff', note, at: 150 },
      ])
      return true
    },
    64,
    { timeout: 30_000 },
  )
  // the goal is met: the block stays in Jam with its result, and Enter ends the day (P13-T6)
  const step = page.getByTestId('block-step')
  await expect(step.getByRole('button', { name: 'Finish today' })).toHaveClass(/primary/)
  await expect(step.getByRole('button', { name: 'Again' })).toBeVisible()
  await expect(page.getByTestId('exercise-result')).toContainText('Help on the keys was on')
  await expect(page.getByTestId('exercise-land')).toContainText('phrases ended on')
  await expect(page).toHaveURL(/#\/jam$/)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/practice$/)
  await expect(line(page)).toContainText('That’s today.')
  for (const li of await blocks(page).all()) await expect(li).toHaveAttribute('data-state', 'done')
  // help shown during the run is its hint level, which holds it at Hard (P12-T1)
  const logged = await page.evaluate(() =>
    (window as DevWindow).__keyflow!.items.logs('solo:three'),
  )
  expect(logged).toHaveLength(1)
  expect(logged[0]).toMatchObject({ rating: 2, hintLevel: 3 })

  // free Jam keeps the saved level: lit, and no Show the keys
  await page.evaluate(() => (location.hash = '#/jam'))
  await expect.poll(() => key(page, 62).then((k) => k?.tier && !k.lit)).toBeTruthy()
  await expect(page.getByRole('button', { name: 'Show the keys' })).toHaveCount(0)
  // and the block's exercise went with it: Enter plays the groove, not a rated run (P13-T7)
  await expect(page.getByRole('combobox', { name: 'Exercise' })).toHaveValue('')
  await expect(page.locator('button.primary')).toHaveText(/^Play/)
})

// P13-T6: a block lasts until its goal is met, a third of its minutes in (P13-T10), or its minutes are
// up, and only its first run is rated
test('a missed solo offers Again, a met one Next; later runs are repeats, the keys dark', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await minutes(page, 60)
  await openedAgo(page, 6)
  await openBlock(page, /Three-note solo/)
  await expect(page).toHaveURL(/#\/jam$/)
  await startSound(page)
  await page.getByTestId('groove').getByLabel('Tempo').fill('140')
  const step = page.getByTestId('block-step')
  const again = step.getByRole('button', { name: 'Again' })
  const next = step.getByRole('button', { name: /^Next: / })
  const result = page.getByTestId('exercise-result')
  const land = page.getByTestId('exercise-land')
  const item = () => page.evaluate(() => (window as DevWindow).__keyflow!.items.get('solo:three'))
  const logs = () => page.evaluate(() => (window as DevWindow).__keyflow!.items.logs('solo:three'))
  await expect(step).toHaveCount(0) // no run yet

  // five notes, not three: missed
  await page.getByRole('button', { name: 'Record', exact: true }).click()
  await playBars(page, 140, eight([62, 65, 67], [69, 72]))
  await expect(result).toHaveAttribute('data-met', 'false', { timeout: 30_000 })
  // Three-note solo's question comes first; Enter skips it, and the two buttons come
  await expect(land).toHaveText('Which did you land on most? Play it.')
  await expect(again).toBeHidden()
  await page.keyboard.press('Enter')
  await expect(land).toHaveCount(0)
  await expect(again).toHaveClass(/primary/)
  await expect(next).toBeVisible()
  await expect(page.locator('button.primary')).toHaveCount(1)
  await expect(result).toContainText('Keep to')
  await expectViewFitsEverywhere(page, 'with a solo’s result')
  await expect(page).toHaveURL(/#\/jam$/)
  await expect.poll(logs).toHaveLength(1)
  const due = (await item())!.card.dueAt
  await expect.poll(() => key(page, 62)).toMatchObject({ tier: null, lit: false })

  // Hear one beside Again: the example plays in the verdict's place, and both buttons come back
  await step.getByRole('button', { name: 'Hear one' }).click()
  await expect(page.getByTestId('jam-line')).toHaveText('Listen: an example of Three-note solo.')
  await expect(again).toBeHidden()
  await lit(page, 62)
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('exercise-ask')).toContainText('borrow its rhythm')
  await expect(page.locator('button.primary')).toHaveText(/^Again/)
  await expect(next).toBeVisible()
  await expectViewFitsEverywhere(page, 'after an example')
  expect(await logs()).toHaveLength(1)

  // Enter goes again: a run stopped early changes nothing, and both buttons come back
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Save take' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(again).toHaveClass(/primary/)
  await expect(next).toBeVisible()
  await page.keyboard.press('Enter')
  await playBars(page, 140, eight([62, 65, 67]))
  await expect.poll(() => key(page, 62)).toMatchObject({ tier: null, lit: false })
  // Enter the moment the verdict shows, before the question does, skips it for good
  await page.waitForFunction(() => document.querySelector('[data-met="true"]'), null, {
    timeout: 30_000,
  })
  await page.keyboard.press('Enter')
  await expect(next).toHaveClass(/primary/)
  await page.waitForTimeout(1500) // longer than the question was due in
  await expect(land).toHaveCount(0)
  await expect(next).toBeVisible()
  await expect(again).toBeVisible()
  await expect(page.locator('button.primary')).toHaveCount(1)
  // the second run is a repeat: logged, and the card stays as the first left it
  await expect.poll(logs).toHaveLength(2)
  expect((await logs()).map((l) => [l.rating, !!l.repeat, !!l.run])).toEqual([
    [1, false, false],
    [3, true, true],
  ])
  expect((await item())!.card).toMatchObject({ dueAt: due, reps: 1 })
  await expect.poll(() => key(page, 62)).toMatchObject({ tier: null, lit: false })

  // Next opens the day's next block from here, with no result yet
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('day-block')).toHaveText(/^Today, block 3 of /)
  await expect(step).toHaveCount(0)
})

test('leaving after a run ticks the block, and leaves the learner where they went', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await minutes(page, 15)
  await openBlock(page, /Three-note solo/)
  await expect(page).toHaveURL(/#\/jam$/)
  await startSound(page)
  await page.getByTestId('groove').getByLabel('Tempo').fill('140')
  await page.getByRole('button', { name: 'Record', exact: true }).click()
  await playBars(page, 140, eight([62, 65, 67], [69, 72]))
  await expect(page.getByTestId('exercise-result')).toHaveAttribute('data-met', 'false', {
    timeout: 30_000,
  })
  await page.evaluate(() => (location.hash = '#/learn')) // the question still waiting
  await expect(page.getByTestId('exercise-result')).toHaveCount(0)
  await expect(page).toHaveURL(/#\/learn$/)
  await page.evaluate(() => (location.hash = '#/practice'))
  await expect(blocks(page).nth(1)).toHaveAttribute('data-state', 'done')
  await expect(line(page)).toContainText('That’s today.')
})

test('leaving a block’s run part way stops it, rates nothing and leaves the day at it', async ({
  page,
}) => {
  await minutes(page, 15)
  await openBlock(page, /Three-note solo/)
  await expect(page).toHaveURL(/#\/jam$/)
  await startSound(page)
  await page.getByRole('button', { name: /^Start Three-note solo/ }).click()
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
  await page.evaluate(() => (location.hash = '#/practice'))
  await expect(page.getByRole('button', { name: 'Stop groove' })).toHaveCount(0)
  await expect(card(page).getByRole('button', { name: /^Next: Three-note solo/ })).toBeVisible()
  expect(
    await page.evaluate(() => (window as DevWindow).__keyflow!.items.logs('solo:three')),
  ).toEqual([])
  // its exercise went too, the recording having closed first
  await page.evaluate(() => (location.hash = '#/jam'))
  await expect(page.getByRole('combobox', { name: 'Exercise' })).toHaveValue('')
  await expect(page.locator('button.primary')).toHaveText(/^Play/)
})

test('ending Core early leaves it next; a skip moves on, and Enter takes the step', async ({
  page,
}) => {
  await minutes(page, 15)
  await page.evaluate(() => (document.activeElement as HTMLElement).blur()) // Enter is the step's with nothing focused
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('drill-prompt')).toBeVisible()
  await page.keyboard.press('Escape') // End drills
  await expect(card(page).getByRole('button', { name: 'Next: Drills' })).toBeVisible()
  await expect(card(page).getByRole('radio')).toHaveCount(0) // the day is set: no minutes
  await card(page).getByRole('button', { name: 'Skip it' }).click()
  await expect(blocks(page).first()).toHaveAttribute('data-state', 'skipped')
  await expect(blocks(page).first()).toContainText('skipped')
  const solo = card(page).getByRole('button', { name: /^Next: Three-note solo/ })
  await expect(solo).toBeVisible()
  await card(page).getByRole('button', { name: 'Skip it' }).click()
  await expect(line(page)).toContainText('That’s today.')
  // over, no yellow step and nothing for Enter: Practice more, which opens nothing new (P7-T8 backlog)
  const more = card(page).getByRole('button', { name: 'Practice more' })
  await expect(more).toBeVisible()
  await expect(more).not.toHaveClass(/primary/)
  await expect(card(page).locator('button.primary')).toHaveCount(0)
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await page.keyboard.press('Enter')
  await expect(line(page)).toContainText('That’s today.')
  await expect(page.getByTestId('drill-prompt')).toHaveCount(0)
  await more.click()
  await expect(page.getByTestId('drill-prompt')).toBeVisible()
  await page.keyboard.press('Escape')
  // a new length shows its own plan, the finished day giving way
  await minutes(page, 30)
  await expect(line(page)).not.toContainText('That’s today.')
  await expect(blocks(page)).toHaveCount(3)
  for (const li of await blocks(page).all())
    await expect(li).not.toHaveAttribute('data-state', 'done')
})

test('a block replaced by another opening stops being named, and the day waits at it', async ({
  page,
}) => {
  await minutes(page, 15)
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  await expect(page.getByTestId('drill-prompt')).toBeVisible()
  await page.keyboard.press('Escape')
  await card(page).getByRole('button', { name: 'Skip it' }).click() // Core
  await card(page)
    .getByRole('button', { name: /^Next: Three-note solo/ })
    .click()
  await expect(page).toHaveURL(/#\/jam$/)
  const place = page.getByTestId('day-block')
  await expect(place).toHaveText('Today, block 2 of 2')
  // another opening (Learn's Comp it does this) takes over: not the day's block any more
  void page.evaluate(
    () =>
      void (window as DevWindow).__keyflow!.apply({
        route: 'comp',
        grooveId: 'electro-funk-vamp',
        tonic: 2,
        prog: null,
      }),
  )
  await expect(page).toHaveURL(/#\/comp$/)
  await expect(place).toHaveCount(0)
  await page.goto('/#/jam')
  await expect(page.getByTestId('jam-line')).toBeVisible()
  await expect(place).toHaveCount(0)
  await page.goto('/#/practice')
  await expect(card(page).getByRole('button', { name: /^Next: Three-note solo/ })).toBeVisible()
})

test('the Today screen fits with a full hour, at both sizes', async ({ page }) => {
  // a week of history, so Progress shows its days and its heatmap beside the longest plan
  await page.evaluate(async () => {
    const api = (window as DevWindow).__keyflow!.items
    const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
    for (const [i, n] of ['C', 'D', 'E', 'F', 'G', 'A', 'B'].entries())
      await api.record(`geo:${n}`, i % 2 ? 1 : 3, good, Date.now() - (i + 1) * 86_400_000)
    // the vamp's chords open, so Comp and Answer the groove's turn both get a block (P13-T2)
    for (const id of ['chord:D:min:root', 'chord:G:maj:root']) await api.record(id, 3, good)
  })
  await page.reload()
  await minutes(page, 60)
  await expect(blocks(page)).toHaveCount(5)
  await expectViewFitsEverywhere(page, 'with an hour planned')
  // between blocks, with a result line in the step's row
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  await expect(page.getByTestId('drill-prompt')).toBeVisible()
  await page.keyboard.press('Escape')
  await card(page).getByRole('button', { name: 'Skip it' }).click()
  await expectViewFitsEverywhere(page, 'between blocks')
})

// P13-T3: the first groove set's items span three tracks, so Progress has its chips and a grid under
// the day's blocks
test('the Today screen fits with the first groove set open, at every length', async ({ page }) => {
  await page.evaluate(async () => {
    const { record } = (window as DevWindow).__keyflow!.items
    const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
    for (const n of ['C', 'D', 'E', 'F', 'G', 'A', 'B']) await record(`geo:${n}`, 3, good)
    for (const id of [
      'scale:D:minPent:asc1',
      'chord:D:min:root',
      'chord:G:maj:root',
      'chord:D:m7:any',
      'chord:G:7:any',
      'chord:G:7:guide',
    ])
      await record(id, 3, good)
  })
  await page.reload()
  await expect(page.getByRole('radiogroup', { name: 'Track' })).toBeVisible()
  for (const m of [15, 30, 60]) {
    await minutes(page, m)
    await expect(blocks(page)).toHaveCount({ 15: 2, 30: 4, 60: 5 }[m]!)
    await expect(page.locator('table.heatmap')).toHaveCount(1)
    await expect(page.locator('table.heatmap')).toBeVisible({ visible: m !== 60 })
    await expectViewFitsEverywhere(page, `with ${m} minutes planned`)
  }
})

// P13-T3
test('the Comp block opens the groove’s progression at Roots, and an In time run rates it', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await page.evaluate(async () => {
    const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
    for (const id of ['chord:D:min:root', 'chord:G:maj:root'])
      await (window as DevWindow).__keyflow!.items.record(id, 3, good)
  })
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await minutes(page, 30)
  await expect(blocks(page).nth(2)).toContainText('Comp the Dorian funk vamp in D')
  await openedAgo(page, 6)
  await openBlock(page, /Comp the Dorian funk vamp in D/)
  await expect(page).toHaveURL(/#\/comp$/)
  await expect(page.getByRole('combobox', { name: 'Chords' })).toHaveValue('dorian-vamp')
  await expect(page.getByRole('radio', { name: 'Roots', exact: true })).toBeChecked()
  await expect(page.getByRole('combobox', { name: 'Groove' })).toHaveCount(0) // P13-T7
  await expect(page.getByTestId('block-groove')).toHaveText('Electro-funk vamp in D minor')

  await startSound(page)
  await page.getByTestId('groove').getByLabel('Tempo').fill('140')
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  // each chord's root on its change, Dm7 then G7: a clean Roots pass, which moves the ladder on
  // inside the block (P13-T6), and the button names the step it plays
  await playBars(page, 140, eight([62], [55]))
  const step = page.getByTestId('block-step')
  await expect(step.getByRole('button', { name: 'Play Shells' })).toHaveClass(/primary/, {
    timeout: 30_000,
  })
  await expect(step.getByRole('button', { name: /^Next: |^Finish today/ })).toBeVisible()
  await expect(page.locator('button.primary')).toHaveCount(1)
  await expect(page.getByTestId('along-result')).toContainText('All 8 chords, no waiting.')
  await expectViewFitsEverywhere(page, 'with a ladder step’s result')
  const logs = () =>
    page.evaluate(() => (window as DevWindow).__keyflow!.items.logs('prog:dorian-vamp:D'))
  expect(await logs()).toHaveLength(0)

  await page.getByRole('radio', { name: 'In time', exact: true }).check()
  const run = step.getByRole('button', { name: 'Play In time' })
  await expect(run).toHaveClass(/primary/)
  await run.click()
  // Dm7 and G7 by turns, a bar each: rated Good, so the block's goal is met
  await playBars(page, 140, eight([60, 65, 69, 74], [59, 65, 67, 74]))
  await expect(step.getByRole('button', { name: /^Next: |^Finish today/ })).toHaveClass(/primary/, {
    timeout: 30_000,
  })
  await expect(step.getByRole('button', { name: 'Again' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Again in / })).toHaveCount(0) // two buttons, not three
  // the longest line a run can get, with the ramp's
  await page.getByTestId('along-result').evaluate((e) => {
    e.lastChild!.textContent =
      ' You came in early on 5 of 8 changes, about 120 ms: with no Rhythm chosen, only beat 1 is timed, so wait for it. Stays at 84 BPM until a cleaner run.'
  })
  await expectViewFitsEverywhere(page, 'with a rated run’s longest result')
  await expect.poll(logs).toHaveLength(1)
})

// P13-T10
test('an In time Comp block opens at the last day’s tempo, and one good run early asks for another', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const day = async () => {
    await page.reload()
    await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
    await openBlock(page, /Comp the Dorian funk vamp in D/, 30)
    await expect(page).toHaveURL(/#\/comp$/)
    await expect(page.getByRole('radio', { name: 'In time', exact: true })).toBeChecked()
  }
  const ramp = page.getByRole('checkbox', { name: 'Ramp tempo' })
  const tempo = page.getByTestId('groove').locator('.tempo output')
  await minutes(page, 30)
  await page.evaluate(async () => {
    const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
    const { record } = (window as DevWindow).__keyflow!.items
    for (const id of ['chord:D:min:root', 'chord:G:maj:root', 'prog:dorian-vamp:D'])
      await record(id, 3, good, Date.now() - 2 * 86_400_000)
    await (window as DevWindow).__keyflow!.flushSettings()
  })
  await day()
  // never ramped before: from the ramp's start, 70% of 108
  await expect(tempo).toHaveText('76 BPM')
  await expect(ramp).toBeChecked()
  // a look at Learn, even at another groove there, leaves the day at this block, set up the same
  await page.evaluate(() => (location.hash = '#/learn'))
  const learn = page.getByTestId('learn')
  await expect(page.getByTestId('learn-groove')).toHaveText('Electro-funk vamp in D minor')
  await learn.getByRole('button', { name: 'All keys and voicings' }).click()
  await learn.getByRole('combobox', { name: 'This groove' }).selectOption({ label: 'Slow jam' })
  await page.evaluate(() => (location.hash = '#/practice'))
  await card(page)
    .getByRole('button', { name: /^Next: Comp the Dorian funk vamp in D/ })
    .click()
  await expect(page.getByRole('radio', { name: 'In time', exact: true })).toBeChecked()
  await expect(tempo).toHaveText('76 BPM')
  await expect(ramp).toBeChecked()
  await startSound(page)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  await playBars(page, 76, eight([60, 65, 69, 74], [59, 65, 67, 74]))
  await expect(page.getByTestId('along-result')).toContainText('Next run 81 BPM.', {
    timeout: 40_000,
  })
  // rated Good, but half a minute in: Again is still the step, with Next beside it
  const step = page.getByTestId('block-step')
  await expect(step.getByRole('button', { name: 'Again' })).toHaveClass(/primary/)
  await expect(step.getByRole('button', { name: /^Next: |^Finish today/ })).toBeVisible()
  await expect(page.locator('button.primary')).toHaveCount(1)

  // another opening in Comp closes the block: free Comp has no ramp left on
  await page.evaluate(
    () =>
      void (window as DevWindow).__keyflow!.apply({
        route: 'comp',
        grooveId: 'electro-funk-vamp',
        tonic: 2,
        prog: 'ii-V-I',
      }),
  )
  await expect(page.getByTestId('day-block')).toHaveCount(0)
  await expect(ramp).not.toBeChecked()
  await expect(tempo).toHaveText('108 BPM')

  // the next day
  await page.evaluate(() => (window as DevWindow).__keyflow!.flushSettings())
  await page.goto('/#/practice')
  await day()
  await expect(tempo).toHaveText('81 BPM')
  await expect(ramp).toBeChecked()
  // and free Comp after leaving it has none
  await page.evaluate(() => (location.hash = '#/practice'))
  await expect(card(page)).toBeVisible()
  await page.evaluate(() => (location.hash = '#/comp'))
  await expect(tempo).toHaveText('108 BPM')
  await expect(ramp).not.toBeChecked()
})

// P13-T11: a replay gives back the groove it covered, never over what a block set since.
test('a replay leaves Comp’s kept tempo and Free play’s groove as the day set them', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await page.evaluate(async () => {
    const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
    const { record } = (window as DevWindow).__keyflow!.items
    for (const id of ['chord:D:min:root', 'chord:G:maj:root', 'prog:dorian-vamp:D'])
      await record(id, 3, good, Date.now() - 2 * 86_400_000)
    // a minute over another groove, in another key and slower
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('keyflow')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const tx = req.result.transaction('takes', 'readwrite')
        tx.objectStore('takes').add({
          format: 1,
          createdAt: Date.now() - 86_400_000,
          grooveId: 'neo-soul-drift',
          tonic: 4,
          bpm: 70,
          scale: 'dorian',
          countIn: false,
          lengthMs: 60_000,
          events: [
            { kind: 'noteOn', note: 64, velocity: 0.5, at: 0 },
            { kind: 'noteOff', note: 64, at: 200 },
          ],
          offsetMs: null,
          offsetLeadMs: null,
          leadMs: null,
          exercise: null,
        })
        tx.oncomplete = () => (req.result.close(), resolve())
        tx.onerror = () => reject(tx.error)
      }
    })
  })
  await minutes(page, 30)
  await page.evaluate(() => (window as DevWindow).__keyflow!.flushSettings())
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const groove = page.getByTestId('groove')
  const tempo = groove.locator('.tempo output')
  const replay = page.getByRole('button', { name: 'Replay', exact: true })
  const next = card(page).getByRole('button', { name: /^Next: / })

  // the day waits at Comp while a take replays in Jam, and Next opens it over the replay
  await openBlock(page, /Comp the Dorian funk vamp in D/, 30)
  await startSound(page)
  await expect(tempo).toHaveText('76 BPM')
  await page.evaluate(() => (location.hash = '#/jam'))
  await expect(tempo).toHaveText('108 BPM')
  await replay.click()
  await expect(tempo).toHaveText('70 BPM')
  await page.evaluate(() => (location.hash = '#/practice'))
  await next.click()
  await expect(page).toHaveURL(/#\/comp$/)
  await expect(page.getByRole('radio', { name: 'In time', exact: true })).toBeChecked()
  await expect(groove.getByRole('button', { name: 'Play' })).toBeVisible() // the replay ended
  await expect(tempo).toHaveText('76 BPM')
  await expect(page.getByRole('checkbox', { name: 'Ramp tempo' })).toBeChecked()
  await expect(page.getByTestId('block-groove')).toHaveText('Electro-funk vamp in D minor')

  // inside Free play's jam, the one block that hides no takes, opened as the day opens it
  await page.evaluate(
    () =>
      void (window as DevWindow).__keyflow!.apply({
        route: 'jam',
        grooveId: 'electro-funk-vamp',
        tonic: 2,
        scale: 'minor pentatonic',
        exercise: null,
        lick: null,
      }),
  )
  await expect(page).toHaveURL(/#\/jam$/)
  const key = groove.getByRole('combobox', { name: /^Key/ })
  await expect(tempo).toHaveText('108 BPM')
  await replay.click()
  await expect(tempo).toHaveText('70 BPM')
  await expect(key).toHaveValue('4')
  await page.getByRole('button', { name: 'Stop replay' }).click()
  await expect(tempo).toHaveText('108 BPM')
  await expect(key).toHaveValue('2')
  await expect(groove.getByRole('combobox', { name: 'Groove' })).toHaveValue('electro-funk-vamp')
})

// The phrase's slow pass and the ramp's start are both 76 BPM, the vamp's own 108. Leaving Jam closes
// the Licks panel some time after Next opened Comp; `late` holds that back until Comp is set up.
for (const late of [false, true])
  test(`Comp keeps its ramp’s tempo after a phrase block${late ? ', the panel closing last' : ''}`, async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await minutes(page, 30)
    await page.evaluate(async () => {
      const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
      const { record } = (window as DevWindow).__keyflow!.items
      for (const id of ['chord:D:min:root', 'chord:G:maj:root', 'prog:dorian-vamp:D'])
        await record(id, 3, good, Date.now() - 2 * 86_400_000)
      await record('solo:three', 4, good, Date.now() - 86_400_000)
      await (window as DevWindow).__keyflow!.flushSettings()
    })
    if (late)
      await page.addInitScript(() =>
        window.addEventListener(
          'hashchange',
          (e) => {
            if (!e.isTrusted || location.hash !== '#/comp') return
            e.stopImmediatePropagation()
            setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange')), 700)
          },
          true,
        ),
      )
    await page.reload()
    await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
    await openBlock(page, /Pocket pickup in D/, 30)
    await startSound(page)
    const panel = page.getByTestId('licks')
    await panel.getByRole('radio', { name: 'Slowly' }).check()
    await panel.getByRole('button', { name: 'Play along at 76 BPM' }).click()
    await page
      .getByTestId('block-step')
      .getByRole('button', { name: /^Next: Comp the Dorian funk vamp in D/ })
      .click({ timeout: 20_000 })
    await expect(page.getByRole('radio', { name: 'In time', exact: true })).toBeChecked()
    await page.waitForTimeout(300) // the panel's leaving comes after the new view's paint
    await expect(page.getByTestId('groove').locator('.tempo output')).toHaveText('76 BPM')
    await expect(page.getByRole('checkbox', { name: 'Ramp tempo' })).toBeChecked()
  })

test('a lick block’s pass from memory offers its button and Next (P13-T6)', async ({ page }) => {
  test.setTimeout(90_000)
  await page.evaluate(async () => {
    const good = { ms: null, hintLevel: 0, wrongNotes: 0 }
    const { record } = (window as DevWindow).__keyflow!.items
    await record('lick:pocket-pickup:E', 3, good, Date.now() - 30 * 86_400_000)
  })
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await minutes(page, 60)
  await openBlock(page, /Pocket pickup in E/)
  await expect(page).toHaveURL(/#\/jam$/)
  await startSound(page)
  const panel = page.getByTestId('licks')
  const step = page.getByTestId('block-step')
  await panel.getByRole('button', { name: /^Play from memory/ }).click()
  await playBars(page, 108, [[71]]) // one key of eight: missed
  await expect(panel.getByTestId('lick-line')).toContainText('From memory: not yet.', {
    timeout: 20_000,
  })
  // the block's Again says what the next pass is, in the pass's own button's place
  await expect(step.getByRole('button', { name: /^Play along at / })).toHaveClass(/primary/)
  await expect(step.getByRole('button', { name: /^Next: |^Finish today/ })).toBeVisible()
  await expect(page.locator('button.primary')).toHaveCount(1)
  await expectViewFitsEverywhere(page, 'with a lick’s result')

  // a free take ends in the block's own panel: with the panel chips hidden there'd be no way back
  await expect(page.getByRole('radiogroup', { name: 'Panel' })).toHaveCount(0) // P13-T7
  await page.getByRole('button', { name: 'Record', exact: true }).click()
  await page.waitForTimeout(2500) // past the count-in
  await tap(page, 71)
  await page.getByRole('button', { name: 'Save take' }).click()
  await expect(page.getByRole('button', { name: 'Record', exact: true })).toBeVisible()
  await expect(panel).toBeVisible()
  await expect(step.getByRole('button', { name: /^Play along at / })).toHaveClass(/primary/)
})

// P13-T9: set 1's phrase is new, so its block starts at Listen, and may end before its rated pass
for (const late of [false, true])
  test(`the first groove’s phrase opens in the dark, and Next comes unrated, ${late ? 'on Enter once the minutes are up' : 'beside Again before that'}`, async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.evaluate(async () => {
      const good = { ms: null, hintLevel: 0, wrongNotes: 0 }
      const { record } = (window as DevWindow).__keyflow!.items
      await record('solo:three', 4, good, Date.now() - 86_400_000)
    })
    await page.reload()
    await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
    await minutes(page, 60)
    await expect(blocks(page).filter({ hasText: 'Pocket pickup in D' })).toContainText(
      'Not yet played from memory, a phrase on three notes.',
    )
    // a block's minutes count from its opening: to this one, that was 20 minutes ago
    if (late) await openedAgo(page, 20)
    await openBlock(page, /Pocket pickup in D/)
    await expect(page).toHaveURL(/#\/jam$/)
    await startSound(page)
    const panel = page.getByTestId('licks')
    const step = page.getByTestId('block-step')
    await expect(panel.getByRole('combobox', { name: 'Lick' })).toHaveValue('pocket-pickup')
    await expect(page.getByTestId('day-block')).toHaveText(/^Today, block 2 of /)
    await expect.poll(() => key(page, 69)).toMatchObject({ tier: null, lit: false })

    // the top line, the one Enter badge and Enter itself all say Listen, not the transport's Play
    const says = page.getByTestId('jam-line')
    await expect(says).toHaveText('Listen: a lick in D minor pentatonic.')
    await expect(page.locator('.view kbd, .transport kbd')).toHaveCount(1)
    await expect(panel.getByRole('button', { name: /^Listen/ }).locator('kbd')).toBeVisible()
    await expect(page.locator('button.primary')).toHaveCount(1)
    const cut = await says.evaluate((e) => {
      const was = e.textContent
      e.textContent = 'Play along at 108 BPM: a lick in F♯ major pentatonic.' // the longest
      const over = e.scrollWidth - e.clientWidth
      e.textContent = was
      return over
    })
    expect(cut, 'px the top line cuts off').toBeLessThanOrEqual(0)

    // heard, then played along at half a go: a pass nobody rates still brings the way on
    await page.keyboard.press('Enter')
    await expect(panel.getByRole('button', { name: 'Stop' })).toBeVisible()
    await expect(
      page.getByTestId('groove').getByRole('button', { name: 'Stop' }).locator('kbd'),
    ).toBeVisible() // Enter's, while it plays
    const along = panel.getByRole('button', { name: /^Play along at / })
    await expect(along).toBeVisible({ timeout: 20_000 })
    await expect(step).toHaveCount(0) // only heard: not a run yet
    await along.click()
    await expect(step.getByRole('button', { name: /^Next: / })).toBeVisible({ timeout: 20_000 })
    const next = step.getByRole('button', { name: /^Next: / })
    const again = step.getByRole('button', { name: /^Play along at / })
    await expect(late ? next : again).toHaveClass(/primary/)
    await expect(page.locator('button.primary')).toHaveCount(1)
    await expect(panel.getByTestId('lick-line')).toContainText('Note 1 is A')
    await expectViewFitsEverywhere(page, 'with a play-along pass’s result')
    await page.screenshot({ path: test.info().outputPath('phrase-block.png') })
    if (late) await page.keyboard.press('Enter')
    else await next.click()
    await expect(page.getByTestId('day-block')).toHaveText(/^Today, block 3 of /)
    const logs = () =>
      page.evaluate(() => (window as DevWindow).__keyflow!.items.logs('lick:pocket-pickup:D'))
    expect(await logs()).toHaveLength(0)

    // the next day's solo block goes past the phrase left unrated, and past a skipped one back to it
    const nextDay = async (title: string) => {
      await page.evaluate(() => (window as DevWindow).__keyflow!.flushSettings())
      await page.goto('/#/practice')
      await page.reload()
      await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
      await expect(blocks(page).filter({ hasText: title })).toHaveCount(1)
    }
    await nextDay('Rhythm motif: D minor pentatonic')
    await expect(blocks(page).filter({ hasText: 'Pocket pickup' })).toHaveCount(0)
    if (late) return
    await openBlock(page, /Answer the groove/, 60)
    await nextDay('Pocket pickup in D')
  })

// Your licks load on demand; the plan has to read them itself, as the Licks panel may not have shown
test('a due lick of yours is in the plan on a fresh page, and a failed read leaves the rest', async ({
  page,
}) => {
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('keyflow')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const tx = req.result.transaction('licks', 'readwrite')
        tx.objectStore('licks').put({
          id: 'mine-test1',
          name: 'Pickup of mine',
          mode: 'minor',
          scale: 'minor pentatonic',
          over: [{ rn: 'i7', beats: 4 }],
          notes: [
            { step: 0, length: 2, semis: 7 },
            { step: 4, length: 2, semis: 10 },
          ],
          createdAt: Date.now() - 40 * 86_400_000,
        })
        tx.oncomplete = () => (req.result.close(), resolve())
        tx.onerror = () => reject(tx.error)
      }
    })
    const good = { ms: null, hintLevel: 0, wrongNotes: 0 }
    const { record } = (window as DevWindow).__keyflow!.items
    await record('lick:mine-test1:E', 3, good, Date.now() - 40 * 86_400_000)
    await record('lick:pocket-pickup:E', 3, good, Date.now() - 30 * 86_400_000)
  })
  await page.reload()
  await minutes(page, 60)
  await expect(blocks(page).filter({ hasText: 'Pickup of mine in E' })).toHaveCount(1)

  await page.addInitScript(() => {
    for (const read of ['getAll', 'openCursor'] as const) {
      const real = IDBObjectStore.prototype[read] as (...a: unknown[]) => IDBRequest
      IDBObjectStore.prototype[read] = function (this: IDBObjectStore, ...a: unknown[]) {
        if (this.name === 'licks') throw new Error('unreadable')
        return real.apply(this, a)
      } as never
    }
  })
  await page.reload()
  await minutes(page, 60)
  await expect(blocks(page).filter({ hasText: 'Pocket pickup in E' })).toHaveCount(1)
  await expect(blocks(page).filter({ hasText: 'Pickup of mine' })).toHaveCount(0) // the read did fail
})

test('an unscored block offers the next one in its mode, and the day can end there (P7-T12)', async ({
  page,
}) => {
  test.setTimeout(90_000)
  // the Neo-soul drift's chords open in F minor, one of them due: no progression has its changes,
  // so the comp block is the groove's own chords, unscored (P13-T3)
  await page.evaluate(async () => {
    const { record } = (window as DevWindow).__keyflow!.items
    const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
    await record('chord:F:sus2:root', 3, good, Date.now() - 10 * 86_400_000)
    // Answer the groove played today, so it isn't its turn (P13-T2) and the hour is four blocks
    for (const id of ['chord:Bb:min:root', 'chord:Db:maj:root', 'chord:Eb:maj:root', 'solo:answer'])
      await record(id, 3, good)
    // the first groove's goals met, or Comp would stay on it (P13-T10)
    for (const id of ['solo:third', 'prog:dorian-vamp:D']) await record(id, 3, good)
  })
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await minutes(page, 60) // an hour: Core, Three-note solo, Comp on its own chords, a jam
  await expect(blocks(page).nth(2)).toContainText('Comp the Neo-soul drift in F minor')
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  await expect(page.getByTestId('drill-prompt')).toBeVisible()
  await page.keyboard.press('Escape')
  await card(page).getByRole('button', { name: 'Skip it' }).click() // Core
  await card(page).getByRole('button', { name: 'Skip it' }).click() // the solo block
  await card(page)
    .getByRole('button', { name: /^Next: Comp / })
    .click()
  await expect(page).toHaveURL(/#\/comp$/)
  await page.locator('.view').click({ position: { x: 5, y: 5 } }) // any press starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')

  const play = page.getByTestId('groove').getByRole('button', { name: /^(Play|Stop)/ })
  const note = page.getByTestId('day-note')
  await expect(note).toHaveCount(0) // nothing counted yet: the mode's own line, said to be the day's
  await expect(page.getByTestId('chord-along').getByTestId('day-block')).toHaveText(
    'Today, block 3 of 4',
  )
  const pedalTap = () =>
    page.evaluate(() =>
      (window as DevWindow).__keyflow!.inject([
        { kind: 'pedal', down: true },
        { kind: 'pedal', down: false, at: 120 },
      ]),
    )
  await pedalTap() // Play is the block's Start, so the pedal's too (P14-T1)
  await expect(play).toHaveAttribute('data-on', 'true')
  await expect(note).toHaveCount(0) // playing: what plays
  await play.click()

  // counted: the day's place, and its next block the one yellow step
  await expect(note).toContainText('Block 3 of 4 done')
  await expect(page.getByTestId('day-block')).toHaveCount(0)
  const next = note.getByRole('button', { name: /^Next: Jam: / })
  await expect(next).toHaveClass(/primary/)
  await expect(play).not.toHaveClass(/primary/)
  await expect(page.locator('button.primary')).toHaveCount(1)
  // playing freely there now, so the pedal is only a pedal: Next is Enter's alone (P14-T1)
  await expect(next.locator('kbd')).toHaveText(['Enter'])
  await pedalTap()
  await page.waitForTimeout(150)
  await expect(page).toHaveURL(/#\/comp$/)
  await expect(play).toHaveAttribute('data-on', 'false')
  // the longest title a next block can have still leaves the place readable, in one line
  const fits = await page.evaluate(() => {
    const line = document.querySelector('.topbar-line')!
    const at = document.querySelector('.day-note-at')!
    const span = document.querySelector('.day-note-next')!
    span.textContent = 'Next: Play two, rest two: Bb minor pentatonic'
    const r = line.getBoundingClientRect()
    const a = at.getBoundingClientRect()
    const b = span.closest('button')!.getBoundingClientRect()
    const k = span.nextElementSibling!.getBoundingClientRect() // its Enter
    return (
      a.left >= r.left &&
      b.right <= r.right + 0.5 &&
      k.right <= b.right &&
      line.scrollHeight <= line.clientHeight + 1
    )
  })
  expect(fits).toBe(true)

  await page.keyboard.press('Enter') // takes the step, as at the session's end, though Play was pressed last
  await expect(page).toHaveURL(/#\/jam$/)
  await expect(note).toHaveCount(0)
  await play.click()
  await expect(play).toHaveAttribute('data-on', 'true')
  await play.click()
  // the last block counted in Jam: the day ends there, with no step of its own
  await expect(note).toHaveText('Block 4 of 4 done: that’s today.')
  await expect(play).toHaveClass(/primary/)

  // leaving gives the mode its own line back
  await page.goto('/#/practice')
  await expect(page.getByTestId('day-block')).toHaveCount(0)
  await expect(line(page)).toContainText('That’s today.')
  await page.goto('/#/jam')
  await expect(page.getByTestId('jam-line')).toBeVisible()
  await expect(note).toHaveCount(0)
})

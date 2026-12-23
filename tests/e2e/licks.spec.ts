import { expect, test, type Page } from '@playwright/test'
import { GROOVES } from '../../src/grooves/library.ts'
import { LICKS } from '../../src/grooves/licks.ts'
import { PPQ, stepTick } from '../../src/grooves/groove.ts'
import { lickPitches } from '../../src/grooves/lick.ts'
import { PROG_KEYS } from '../../src/music/progressions.ts'
import { expectViewFitsEverywhere } from './fit.ts'

// Learning a lick (P6-T4): Jam's Licks panel. Listen plays the lick through the input bus; a
// from-memory pass is graded from the transport's start and rated on its `lick:` item; a pass
// stopped early is not. The grading itself is unit-tested (src/practice/licks.test.ts). Browsers
// are muted.

interface DevApi {
  inject(events: unknown[], start?: number): Promise<void>
  groove: { runOrigin(): number | null }
  pianoKey(note: number): { lit: boolean; tier: string | null; tag: number[] } | null
  items: {
    record(id: string, rating: number, attempt: unknown, now?: number): Promise<unknown>
    logs(id: string): Promise<{ rating: number; wrongNotes: number; hintLevel: number }[]>
  }
}
type DevWindow = Window & { __keyflow?: DevApi }

const ITEM = 'lick:pocket-pickup:D'
// Pocket pickup in D minor over the electro-funk vamp (108 BPM, swing 0.15): A C D, A C D, C A
const KEYS = [69, 72, 74, 69, 72, 74, 72, 69]
const STEPS = [0, 1, 2, 6, 7, 8, 12, 14]
const BPM = 108
const tick = (step: number) =>
  768 + Math.round(Math.floor(step / 2) * 96 + (step % 2 ? 96 * (0.5 + 0.15 / 6) : 0))
const at = (step: number) => (tick(step) * 60_000) / (BPM * 192)

async function open(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const logs = (page: Page) =>
  page.evaluate((id) => (window as DevWindow).__keyflow!.items.logs(id), ITEM)

/** Plays the lick from the pass's origin, with `keys` in place of its own. */
async function playPass(page: Page, keys = KEYS) {
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const events = keys.flatMap((note, i) => [
    { kind: 'noteOn', note, velocity: 0.7, at: at(STEPS[i]!) + 5 },
    { kind: 'noteOff', note, at: at(STEPS[i]!) + 90 },
  ])
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )
}

test('a lick is heard, played from memory, rated; a miss names its key; a stop rates nothing', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  // reviewed a month ago, so due now
  await page.evaluate(
    ([id, now]) =>
      (window as DevWindow).__keyflow!.items.record(
        id,
        3,
        { ms: null, hintLevel: 0, wrongNotes: 0 },
        now,
      ),
    ['lick:step-into-the-four:D', Date.now() - 30 * 86_400_000] as const,
  )
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.getByRole('radio', { name: 'Licks' }).check()
  const panel = page.getByTestId('licks')
  const picker = panel.getByRole('combobox', { name: 'Lick' })
  await expect(picker).toHaveValue('pocket-pickup') // the groove's first, easiest
  await expect(picker.locator('option', { hasText: 'Step into the four (due)' })).toHaveCount(1)

  // A known lick starts from memory, and its scale becomes the groove's, for the bend.
  await picker.selectOption('step-into-the-four')
  await expect(panel.getByRole('radio', { name: 'From memory' })).toBeChecked()
  await expect(page.getByTestId('jam-line')).toHaveText(/D Dorian/)
  await expect(panel).toContainText('Fits from bar 2 of the loop, over Dm7 then G7.')
  await expectViewFitsEverywhere(page, 'with a two-bar lick')

  // A new lick starts at Listen, which plays it through the input bus and moves on.
  await picker.selectOption('pocket-pickup')
  await expect(panel.getByRole('radio', { name: 'Listen' })).toBeChecked()
  // a click off the picker (which keeps its own Enter) starts sound, as any press does
  await panel.locator('.lick-about').click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const line = panel.getByTestId('lick-line')
  await page.keyboard.press('Enter') // the step's button
  await expect(panel.getByRole('button', { name: 'Stop' })).toBeVisible()
  await expect(line).toHaveText('Now play along slowly, the keys shown.', { timeout: 15_000 })
  await expect(panel.getByRole('radio', { name: 'Slowly' })).toBeChecked()
  await expect(panel.getByRole('button', { name: /^Play along at 76 BPM/ })).toBeVisible()

  // From memory, played clean: Easy, logged, and on to Jam.
  await panel.getByRole('radio', { name: 'From memory' }).check()
  await panel.getByRole('button', { name: /^Play from memory/ }).click()
  await playPass(page)
  await expect(line).toHaveText(/^Clean\. Now use it/, { timeout: 15_000 })
  await expect.poll(() => logs(page).then((l) => l.length)).toBe(1)
  expect((await logs(page))[0]).toMatchObject({ rating: 4, hintLevel: 0, wrongNotes: 0 })
  await expect(panel.getByRole('radio', { name: 'Jam' })).toBeChecked()
  await expect(panel.locator('.lick-note[data-mark="good"]')).toHaveCount(8)

  // A wrong key: the line leads with the key to play, Again, and the keys come back.
  await panel.getByRole('radio', { name: 'From memory' }).check()
  await panel.getByRole('button', { name: /^Play from memory/ }).click()
  await playPass(page, KEYS.with(2, 76))
  await expect(line).toHaveText(/^Note 3: play D, not E\./, { timeout: 15_000 })
  await expect.poll(() => logs(page).then((l) => l.length)).toBe(2)
  expect((await logs(page))[1]).toMatchObject({ rating: 1, wrongNotes: 1 })
  await expect(panel.getByRole('radio', { name: 'At tempo' })).toBeChecked()
  await expect(panel.locator('.lick-note[data-mark="wrong"]')).toHaveCount(1)
  // the key to play, D5, is marked on the keyboard: its tag isn't the plain one the lick's A4
  // and C5 show (P6-T4's manual step 3, automated)
  const key = (note: number) =>
    page.evaluate((n) => (window as DevWindow).__keyflow!.pianoKey(n)!, note)
  // the numerals the pass left on the keys it played (P12-T7) end with the bar; then only marks show
  await expect(page.locator('canvas[data-played]').first()).toHaveAttribute('data-played', '')
  await expect.poll(async () => (await key(74)).tag).not.toEqual((await key(69)).tag)
  expect((await key(72)).tag).toEqual((await key(69)).tag) // the lick's other keys aren't

  // Stopped early: nothing graded or logged.
  await panel.getByRole('radio', { name: 'From memory' }).check()
  await panel.getByRole('button', { name: /^Play from memory/ }).click()
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
  await panel.getByRole('button', { name: 'Stop' }).click()
  await expect(panel.getByRole('button', { name: /^Play from memory/ })).toBeVisible()
  await expect(line).toHaveText(/^Play it from memory/)
  await page.waitForTimeout(500)
  expect(await logs(page)).toHaveLength(2)

  // Clean, with the help the miss brought back: Hard, said in the panel's words, not the rating's
  await panel.getByRole('button', { name: /^Play from memory/ }).click()
  await playPass(page)
  await expect(line).toHaveText(/^Clean, with help, so it comes back sooner./, { timeout: 15_000 })
  await expect.poll(() => logs(page).then((l) => l.length)).toBe(3)
  expect((await logs(page))[2]).toMatchObject({ rating: 2, wrongNotes: 0 })
})

/** The WCAG contrast of a button's `kbd` text, drawn at its opacity, against what's behind it. */
async function badgeContrast(page: Page) {
  return page
    .getByTestId('licks')
    .locator('button kbd')
    .first()
    .evaluate((k) => {
      const rgba = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number)
      const ks = getComputedStyle(k)
      // the first opaque fill from the badge outward: its own, its button's, or the card's
      let back = [0, 0, 0]
      for (let e: Element | null = k; e; e = e.parentElement) {
        const [r, g, b, alpha = 1] = rgba(getComputedStyle(e).backgroundColor)
        if (alpha > 0) {
          back = [r!, g!, b!]
          break
        }
      }
      const a = Number(ks.opacity)
      const text = rgba(ks.color)
        .slice(0, 3)
        .map((c, i) => a * c + (1 - a) * back[i]!)
      const lum = ([r, g, b]: number[]) =>
        [r!, g!, b!]
          .map((c) => c / 255)
          .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
          .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i]!, 0)
      const [hi, lo] = [lum(text), lum(back.slice(0, 3))].sort((x, y) => y - x)
      return (hi! + 0.05) / (lo! + 0.05)
    })
}

// P6-T9: Licks' Enter badge takes the in-button key style (no fill of its own), so it reads on
// the yellow its button turns once sound runs. Polled: the fill fades in.
test('Licks’ Enter badge reads on its yellow button', async ({ page }) => {
  await open(page)
  await page.getByRole('radio', { name: 'Licks' }).check()
  const panel = page.getByTestId('licks')
  await panel.locator('.lick-about').click() // starts sound, as any press does
  await expect(panel.getByRole('button', { name: /^Listen/ })).toHaveClass(/primary/)
  await expect.poll(() => badgeContrast(page)).toBeGreaterThanOrEqual(4.5)
})

// P6-T12: a pass followed as it plays. The grid's note sounding takes the playing mark in time,
// the keyboard shows the next key before it's due, a miss is framed once its window closes, and
// the marks start over on the next pass (and clear on Stop). Timing is read in the page, per frame.
// P13-T10: the line, the one badge and Enter name one step, at rest and while its Jam step loops
test('Enter is the panel’s step at rest, and stops the groove its Jam step plays', async ({
  page,
}) => {
  await open(page)
  await page.getByRole('radio', { name: 'Licks' }).check()
  await page.getByTestId('licks').locator('.lick-about').click() // any press starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.getByTestId('licks').getByRole('radio', { name: 'Jam' }).check()
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  const badge = page.locator('.view kbd, .transport kbd')
  const step = page.getByRole('button', { name: 'Jam with it' })
  const line = page.getByTestId('jam-line')
  await expect(line).toHaveText('Jam with it: a lick in D minor pentatonic.')
  await expect(badge).toHaveCount(1)
  await expect(step.locator('kbd')).toBeVisible()
  await expect(step).toHaveClass(/primary/)
  await step.click()
  const stop = page.getByTestId('groove').getByRole('button', { name: 'Stop' })
  await expect(stop.locator('kbd')).toBeVisible()
  await expect(badge).toHaveCount(1)
  await expect(page.locator('button.primary')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(stop).toHaveCount(0)
  await expect(line).toHaveText('Jam with it: a lick in D minor pentatonic.')
  await expect(step.locator('kbd')).toBeVisible()
})

test('a pass is followed: the note sounding, the next key ahead, a miss, then a fresh start', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await open(page)
  await page.getByRole('radio', { name: 'Licks' }).check()
  const panel = page.getByTestId('licks')
  await expect(panel.getByRole('combobox', { name: 'Lick' })).toHaveValue('pocket-pickup')
  await panel.locator('.lick-about').click() // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await panel.getByRole('radio', { name: 'Slowly' }).check()
  const play = panel.getByRole('button', { name: /^Play along at 76 BPM/ })
  const slow = (step: number) => (tick(step) * 60_000) / (76 * 192) // `at` at the slow tempo

  // every change of what the pass shows, with its time
  await page.evaluate(() => {
    const log: { t: number; now: number; next: string; missed: string; played: number }[] = []
    ;(window as unknown as { followLog: typeof log }).followLog = log
    let last = ''
    const look = () => {
      const notes = [...document.querySelectorAll('.lick-note')]
      const row = {
        t: performance.now(),
        now: notes.findIndex((n) => n.hasAttribute('data-now')),
        next: document.querySelector<HTMLCanvasElement>('canvas.piano-canvas')!.dataset.next ?? '',
        missed: notes.map((n) => (n.hasAttribute('data-missed') ? 'x' : '.')).join(''),
        played: notes.filter((n) => n.hasAttribute('data-played')).length,
      }
      const key = `${row.now} ${row.next} ${row.missed} ${row.played}`
      if (key !== last) log.push(row)
      last = key
      requestAnimationFrame(look)
    }
    look()
  })
  await play.click()
  const origin = (await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue()))!
  // in the count-in: the first key shown ahead, no playhead yet
  await expect(page.locator('canvas.piano-canvas')).toHaveAttribute('data-next', '69')
  await expect(panel.locator('.lick-playhead')).toBeHidden()
  // played along at 76 BPM with the 4th note left out
  const events = KEYS.flatMap((note, i) =>
    i === 3
      ? []
      : [
          { kind: 'noteOn', note, velocity: 0.7, at: slow(STEPS[i]!) + 5 },
          { kind: 'noteOff', note, at: slow(STEPS[i]!) + 90 },
        ],
  )
  await page.evaluate(([e, o]) => void (window as DevWindow).__keyflow!.inject(e, o), [
    events,
    origin,
  ] as const)
  await expect(panel.locator('.lick-playhead')).toBeVisible()
  await expect(play).toBeVisible({ timeout: 15_000 }) // the pass is over
  const log = await page.evaluate(
    () =>
      (
        window as unknown as {
          followLog: { t: number; now: number; next: string; missed: string; played: number }[]
        }
      ).followLog,
  )
  const end = slow(STEPS.at(-1)!) + 300
  // each note takes the playing mark in turn, on its time: the median never ahead of the sound
  // (the audio clock ran 60–80 ms ahead in Firefox) and late by a frame or so (a loaded machine
  // stalls single frames, so not each note)
  const marked = KEYS.map((_, i) => log.find((r) => r.now === i)!.t - origin)
  expect(marked).toEqual([...marked].sort((a, b) => a - b))
  const offs = marked.map((t, i) => t - slow(STEPS[i]!)).sort((a, b) => a - b)
  expect(offs[4]!).toBeGreaterThan(-40)
  expect(offs[4]!).toBeLessThan(60)
  KEYS.forEach((key, i) => {
    // its key was shown before it was due: since the note before started (the first, the count-in)
    const ahead = log.find((r) => r.next === String(key) && r.t - origin < slow(STEPS[i]!))
    expect(ahead).toBeDefined()
    if (i === 0) expect(slow(STEPS[0]!) - (ahead!.t - origin)).toBeGreaterThan(300)
  })
  // the miss framed while the pass played, an eighth after its time; the notes ended dimmed
  const missed = log.find((r) => r.missed[3] === 'x')!
  expect(missed.t - origin).toBeGreaterThan(slow(STEPS[3]!))
  expect(missed.t - origin).toBeLessThan(end)
  expect(log.some((r) => r.missed === '...x....')).toBe(true)
  expect(Math.max(...log.map((r) => r.played))).toBeGreaterThanOrEqual(7)
  // graded, the miss keeps its frame
  await expect(panel.locator('.lick-note[data-mark="missed"]')).toHaveCount(1)

  // Again: the marks start over from the count-in; Stop clears them
  await play.click()
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
  await expect(page.locator('canvas.piano-canvas')).toHaveAttribute('data-next', '69')
  await expect(panel.locator('.lick-note[data-mark]')).toHaveCount(0)
  await expect(panel.locator('.lick-note:is([data-played], [data-missed])')).toHaveCount(0)
  await expect(panel.locator('.lick-note[data-now]')).toHaveCount(1, { timeout: 5_000 })
  await panel.getByRole('button', { name: 'Stop' }).click()
  await expect(
    panel.locator('.lick-note:is([data-now], [data-played], [data-missed])'),
  ).toHaveCount(0)
  await expect(panel.locator('.lick-playhead')).toBeHidden()

  // From memory, the keys stay hidden: the pass is followed on the grid, never ahead on the keys
  await panel.getByRole('radio', { name: 'From memory' }).check()
  await panel.getByRole('button', { name: /^Play from memory/ }).click()
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
  await expect(panel.locator('.lick-note[data-now]')).toHaveCount(1, { timeout: 5_000 })
  await expect(page.locator('canvas.piano-canvas')).toHaveAttribute('data-next', '')
  await panel.getByRole('button', { name: 'Stop' }).click()
})

// The blues set (backlog, 2026-12-08): each lick played from memory through the simulated source,
// in its first groove, comes back Clean and is logged on its own item.
test('each blues lick played from memory through the input bus grades clean', async ({ page }) => {
  const BLUES = [
    'blue-five-climb',
    'flat-five-turn',
    'flat-seven-sigh',
    'down-from-the-four',
    'bend-into-the-four',
  ]
  test.setTimeout(BLUES.length * 20_000)
  await open(page)
  for (const id of BLUES) {
    // the groove changes with Licks closed: with it open, a lick that doesn't fit is cleared
    await page.getByRole('radio', { name: 'Takes' }).check()
    const l = LICKS.find((x) => x.id === id)!
    const g = GROOVES.find((x) => x.id === l.grooves[0])!
    const item = `lick:${id}:${PROG_KEYS[[2, 3, 1, 5, 0, 7, 9, 4, 11, 6, 8, 10].indexOf(g.key.tonic)]}`
    await page
      .getByTestId('groove')
      .getByRole('combobox', { name: 'Groove' })
      .selectOption({ label: g.name })
    await page.getByRole('radio', { name: 'Licks' }).check()
    const panel = page.getByTestId('licks')
    await panel.getByRole('combobox', { name: 'Lick' }).selectOption(id)
    await panel.locator('.lick-about').click() // starts sound
    await panel.getByRole('radio', { name: 'From memory' }).check()
    await panel.getByRole('button', { name: /^Play from memory/ }).click()
    const origin = await page
      .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
      .then((h) => h.jsonValue())
    // passNotes' timing (src/practice/licks.ts, which won't load outside Vite): after a count-in bar
    const ms = (step: number) => ((4 * PPQ + stepTick(step, g.swing)) * 60_000) / (g.tempo * PPQ)
    const keys = lickPitches(l, g.key.tonic)
    const events = l.notes.flatMap((n, i) => [
      { kind: 'noteOn', note: keys[i], velocity: 0.7, at: ms(n.step) + 5 },
      { kind: 'noteOff', note: keys[i], at: Math.max(ms(n.step) + 40, ms(n.step + n.length) - 30) },
    ])
    await page.evaluate(
      ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
      [events, origin!] as const,
    )
    await expect(panel.getByTestId('lick-line'), id).toHaveText(/^Clean/, { timeout: 15_000 })
    await expect
      .poll(() => page.evaluate((i) => (window as DevWindow).__keyflow!.items.logs(i), item))
      .toHaveLength(1)
  }
})

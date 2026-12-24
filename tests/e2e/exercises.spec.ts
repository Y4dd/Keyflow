import { expect, test, type Page } from '@playwright/test'
import { expectTextFont, expectViewFits, FIT_SIZES } from './fit.ts'
import { pedalDrawer } from './sound.ts'

// Soloing exercises (P4-T2): Jam's Exercise picker makes Record a run of the groove's chords to 8
// bars after a count-in; a run that plays to its end is checked, its verdict shown as the take's
// one suggestion and rated on its `solo:` item. The checks themselves are unit-tested
// (src/practice/exercises.test.ts). Browsers are muted.

interface DevApi {
  inject(events: unknown[], start?: number): Promise<void>
  groove: { runOrigin(): number | null }
  items: {
    record(id: string, rating: number, attempt: unknown, now?: number): Promise<unknown>
    logs(id: string): Promise<{ rating: number; wrongNotes: number }[]>
  }
}
type DevWindow = Window & { __keyflow?: DevApi }

const BPM = 140 // the electro-funk vamp's fastest, so a run takes about 15 s
const BAR = (4 * 60_000) / BPM

async function open(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const logs = (page: Page, id: string) =>
  page.evaluate((id) => (window as DevWindow).__keyflow!.items.logs(id), id)

/**
 * Starts the run and plays `perBar` notes in each of its 8 bars, timed from its origin; with
 * `left`, as many again with the left hand, under the split (G3 by default).
 */
async function playRun(page: Page, perBar: number, left = false) {
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const events = Array.from({ length: 8 }, (_, bar) =>
    Array.from({ length: perBar }, (_, i) => {
      const at = (bar + 1) * BAR + (i * BAR) / perBar + 20 // the count-in is the first bar
      return [[62, 65, 69, 72][i % 4]!, ...(left ? [43] : [])].flatMap((note) => [
        { kind: 'noteOn', note, velocity: 0.6, at },
        { kind: 'noteOff', note, at: at + 150 },
      ])
    }),
  ).flat(2)
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )
}

test('an exercise run is checked at its end, shown and rated; one stopped early is not', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  // Space reviewed a month ago is due now, and the picker says so.
  await page.evaluate(
    (now) =>
      (window as DevWindow).__keyflow!.items.record(
        'solo:space',
        3,
        { ms: null, hintLevel: 0, wrongNotes: 0 },
        now,
      ),
    Date.now() - 30 * 86_400_000,
  )
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const takes = page.getByTestId('takes')
  const picker = takes.getByRole('combobox', { name: 'Exercise' })
  await expect(picker.locator('option', { hasText: 'Space (due)' })).toHaveCount(1)

  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const groove = page.getByTestId('groove')
  await groove.getByLabel('Tempo').fill(String(BPM))
  await picker.selectOption({ label: 'Space (due)' })
  await expect(takes.getByRole('button', { name: 'About Exercise' })).toHaveAccessibleDescription(
    /^Space: At most 4 notes in any bar/,
  )
  await expect(page.getByTestId('jam-line')).toHaveText(/^Start Space: 8 bars/)
  await expectLineFits(page, 'Start Play two, rest two: 8 bars, checked.')

  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(picker).toBeDisabled()
  await expect(page.getByTestId('jam-line')).toHaveText(/^Space: 8 bars, then it stops/)
  await expectLineFits(page, 'Play two, rest two: 8 bars, then it stops for a check.')
  // the card says what the run listens for, in the take's place (P4-T13)
  await expect(takes.getByTestId('exercise-goal')).toHaveText(/^Space\. At most 4 notes in any bar/)
  await playRun(page, 3, true) // the left hand's notes don't count
  // It stops by itself after its 8 bars, Loop on or not.
  await expect(groove.getByRole('button', { name: 'Record', exact: true })).toBeVisible({
    timeout: 30_000,
  })
  const result = takes.getByTestId('exercise-result')
  await expect(result).toHaveAttribute('data-met', 'true')
  await expect(result).toHaveText(/^Space: met\. No bar over 4 notes/)
  await expect.poll(() => logs(page, 'solo:space').then((l) => l.length)).toBe(2)
  // free Jam's saved help (Names) was on the keys: it's the run's hint, held at Hard (P12-T1)
  expect((await logs(page, 'solo:space')).at(-1)).toMatchObject({
    rating: 2,
    hintLevel: 3,
    wrongNotes: 0,
  })
  await expect(result).toContainText('Help on the keys was on, so it comes back sooner.')
  await expect(picker.locator('option', { hasText: 'Space (due)' })).toHaveCount(0)

  // with the take back in the panel, Start is beside the picker, still Enter's (P13-T7)
  const start = takes.getByRole('button', { name: /^Start Space/ })
  await expect(start).toHaveClass(/primary/)
  await expect(takes.getByRole('combobox', { name: 'Take' })).toBeVisible()
  // Too busy: not yet, rated Again, the busiest bar named.
  await page.keyboard.press('Enter')
  await playRun(page, 6)
  await expect(result).toHaveAttribute('data-met', 'false', { timeout: 30_000 })
  await expect(result).toHaveText(/^Space: not yet\. Bar \d had 6 notes/)
  await expect(takes.getByTestId('exercise-goal')).toHaveCount(0)
  // said as it lands, from a live region that stays mounted
  await expect(takes.locator('[aria-live]')).toHaveText(/^Space: not yet\. Bar \d had 6 notes/)
  await expectVerdictReadable(page)
  await expect.poll(() => logs(page, 'solo:space').then((l) => l.length)).toBe(3)
  expect((await logs(page, 'solo:space')).at(-1)).toMatchObject({ rating: 1, wrongNotes: 16 })

  // Stopped early: the take is kept, with no verdict and nothing logged.
  await picker.selectOption({ label: 'Three-note solo' })
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
  await page.evaluate(
    (at) =>
      (window as DevWindow).__keyflow!.inject([
        { kind: 'noteOn', note: 62, velocity: 0.6, at },
        { kind: 'noteOff', note: 62, at: at + 150 },
      ]),
    0,
  )
  await groove.getByRole('button', { name: 'Save take' }).click()
  await expect(picker).toBeEnabled()
  await expect(takes.getByRole('combobox', { name: 'Take' }).locator('option')).toHaveCount(3)
  await expect(result).toHaveCount(0)
  expect(await logs(page, 'solo:three')).toEqual([])

  // Comp's Record is a free take, whatever exercise Jam has chosen.
  await page.evaluate(() => (location.hash = '#/comp'))
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(page.getByTestId('jam-line')).toHaveText(/^Recording: play over the groove/)
  expect(await page.evaluate(() => (window as DevWindow).__keyflow!.groove.runOrigin())).toBeNull()
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject([
      { kind: 'noteOn', note: 62, velocity: 0.6, at: 0 },
      { kind: 'noteOff', note: 62, at: 150 },
    ]),
  )
  await groove.getByRole('button', { name: 'Save take' }).click()

  // P13-T11: each take was saved with what it ran, the early-stopped one too, and the free one
  // leads the list, though it isn't the only one from today
  await page.evaluate(() => (location.hash = '#/jam'))
  await page.reload()
  const options = (group: string) =>
    takes.getByRole('combobox', { name: 'Take' }).locator(`optgroup[label="${group}"] option`)
  await expect(options('Free takes')).toHaveCount(1)
  await expect(options('Exercise runs')).toHaveText([
    / · Three-note solo · /,
    / · Space · /,
    / · Space · /,
  ])
})

/** Where the roll, the verdict and the stats sit, and the verdict's size. */
const boxes = (page: Page) =>
  page.getByTestId('takes').evaluate((t) => {
    const box = (sel: string) => {
      const r = [...t.querySelectorAll<HTMLElement>(sel)].find((e) => e.offsetParent)!
      return r.getBoundingClientRect().toJSON() as DOMRect
    }
    const tip = box('.take-tip')
    const px = parseFloat(getComputedStyle(t.querySelector('.take-verdict')!).fontSize)
    return { roll: box('.roll'), tip, stats: box('.take-stats'), px }
  })

/**
 * P4-T13: the verdict is read from the stand, at reading size, and the longest one there is
 * (Slide into it, not yet, with two-digit counts) holds two lines under the roll at both sizes,
 * clear of the roll and the stats, with the roll at its 96px floor or more and the view unscrolled.
 * Measured on a copy standing in the verdict's place, so React's own line is left alone. Then
 * pointing at Chord tones on 1 and 3 swaps its line in without moving the roll.
 */
async function expectVerdictReadable(page: Page) {
  const longest =
    '<strong>Slide into it: not yet.</strong> 10 of 12 phrases slid into a chord tone. Hold a note and press a chord tone before you let go, so the lead slides into it.'
  const verdict = page.getByTestId('exercise-result')
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    await verdict.evaluate((p: HTMLElement, html) => {
      const copy = p.cloneNode() as HTMLElement
      copy.removeAttribute('data-testid')
      copy.dataset.measure = ''
      copy.innerHTML = html
      p.hidden = true
      p.after(copy)
    }, longest)
    const { roll, tip, stats, px } = await boxes(page)
    const at = `at ${size.width}×${size.height}`
    expect(px, `reading size ${at}`).toBeGreaterThanOrEqual(22)
    expect(Math.round(tip.height / (1.25 * px)), `the longest verdict's lines ${at}`).toBe(2)
    expect(tip.right, `the verdict clear of the stats ${at}`).toBeLessThanOrEqual(stats.left)
    expect(tip.top, `the verdict under the roll ${at}`).toBeGreaterThanOrEqual(roll.bottom)
    expect(roll.height, `the roll's floor ${at}`).toBeGreaterThanOrEqual(96)
    await expectViewFits(page, `with the longest verdict ${at}`)
    await page.locator('[data-measure]').evaluate((c) => c.remove())
    await verdict.evaluate((p: HTMLElement) => (p.hidden = false))
  }
  await page.setViewportSize(FIT_SIZES[0])
  const before = await boxes(page)
  await page.getByTestId('takes').locator('.take-landed').focus()
  await expect(page.getByTestId('takes').locator('.take-why')).toBeVisible()
  const during = await boxes(page)
  expect(during.roll).toEqual(before.roll)
  expect(during.tip.top).toBe(before.tip.top)
  await page.getByTestId('takes').locator('.take-landed').blur()
}

/** P4-T13: the line for the longest exercise name fits the top bar at 1280, unellipsised. */
async function expectLineFits(page: Page, text: string) {
  await expectTextFont(page)
  const { width, room, font } = await page.getByTestId('jam-line').evaluate((line, text) => {
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.font = getComputedStyle(line).font
    return { width: ctx.measureText(text).width, room: line.clientWidth, font: ctx.font }
  }, text)
  expect(font).toContain('Source Sans 3') // measured in the line's own face
  expect(width, `"${text}" in ${room}px`).toBeLessThanOrEqual(room)
}

// P12-T2: Answer the groove plays a call, leaves a gap as long, and grades the answer played in
// it, naming the call after; the run is rated once on solo:answer, each answer logged beside it.
test('Answer the groove: calls play, answers are graded and named, the run is rated', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const groove = page.getByTestId('groove')
  await groove.getByLabel('Tempo').fill(String(BPM))
  const takes = page.getByTestId('takes')
  await takes
    .getByRole('combobox', { name: 'Exercise' })
    .selectOption({ label: 'Answer the groove' })
  // the cue's words, on performance.now()'s clock, and the lines under it, as they show (P14-T7)
  await page.evaluate(() => {
    const turns: [string, number][] = []
    const lines: string[] = []
    const tops = new Set<number>() // where the cue stood
    Object.assign(window, { turns, lines, tops })
    new MutationObserver(() => {
      const text = (id: string) => document.querySelector(`[data-testid=${id}]`)?.textContent
      const cue = document.querySelector('[data-testid=answer-turn]')
      if (cue) tops.add(cue.getBoundingClientRect().top)
      const [turn, line] = [text('answer-turn'), text('answer-line')]
      if (turn && turn !== turns.at(-1)?.[0]) turns.push([turn, performance.now()])
      if (line !== undefined && line !== lines.at(-1)) lines.push(line!)
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await groove.getByRole('button', { name: 'Record', exact: true }).click()

  type Call = { notes: number[]; at: number[]; gap: [number, number] }
  const { origin, calls } = await page
    .waitForFunction(() => {
      const api = (
        window as unknown as { __keyflow: DevApi & { groove: { answerCalls(): Call[] | null } } }
      ).__keyflow
      const origin = api.groove.runOrigin()
      const calls = api.groove.answerCalls()
      return origin !== null && calls && { origin, calls }
    })
    .then((h) => h.jsonValue() as Promise<{ origin: number; calls: Call[] }>)
  expect(calls).toHaveLength(4) // 1-bar calls over 8 bars
  // the call sounds on the prompt sound, apart from your lead, and the keys stay dark
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as unknown as { __keyflow: { audio: { cueHeld(s: string): number } } }
        ).__keyflow.audio.cueHeld('ep-keys'),
      ),
    )
    .toBeGreaterThan(0)

  // calls 1, 3 and 4 played back (an octave up for 1), call 2 a wrong note
  const beat = BAR / 4
  const events = calls.flatMap((c, k) => {
    const notes = k === 1 ? [c.notes[0]! + 1] : c.notes.map((n) => n + (k === 0 ? 12 : 0))
    return notes.flatMap((note, i) => {
      const at = BAR + (c.gap[0] + 0.25 + i * 0.5) * beat
      return [
        { kind: 'noteOn', note, velocity: 0.6, at },
        { kind: 'noteOff', note, at: at + beat / 3 },
      ]
    })
  })
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin] as const,
  )
  const line = takes.getByTestId('answer-line')
  await expect(line).toHaveText(/^Right: \S+, then \S+\.$/, { timeout: 15_000 })
  await expect(line).toHaveText(/^It was [^.]+\. You played \S+\.$/, { timeout: 15_000 })

  const result = takes.getByTestId('exercise-result')
  await expect(result).toHaveText(/^Answer the groove: met\. 3 of 4 calls played back\.$/, {
    timeout: 30_000,
  })
  // rated Hard (one call missed), and each answer logged as practice beside it
  await expect.poll(() => logs(page, 'solo:answer').then((l) => l.length)).toBe(5)
  const logged = await logs(page, 'solo:answer')
  expect(logged.map((l) => l.rating)).toEqual([2, 3, 1, 3, 3])
  // each reply goes for your turn, where it would read as the notes to play, and never comes back
  const { turns, lines, tops } = await page.evaluate(() => {
    const seen = window as unknown as {
      turns: [string, number][]
      lines: string[]
      tops: Set<number>
    }
    return { turns: seen.turns, lines: seen.lines, tops: [...seen.tops] }
  })
  expect(tops, 'the cue holds still').toHaveLength(1)
  expect(lines.map((l) => l.split(/[ .]/)[0])).toEqual(
    ['Play', '', 'Right:', '', 'It', '', 'Right:', ''], // the last reply is the result's
  )
  // the words change on the bar: "Listen" from the count-in, then each gap and the next call
  // (within 50 ms run alone; a frame came 219 ms late beside nine other tests)
  expect(turns.map(([text]) => text)).toEqual(calls.flatMap(() => ['Listen', 'Your turn']))
  const bars = calls.flatMap((c) => c.gap).slice(0, -1) // the last gap's end is the run's
  const off = bars.map((beats, i) => Math.abs(turns[i + 1]![1] - (origin + BAR + beats * beat)))
  expect(Math.max(...off)).toBeLessThan(beat)
  expect(off.sort((a, b) => a - b)[3]).toBeLessThan(150) // most of them: not half a beat early

  // a run with nothing played says so, and shows no take's old advice in its place (P14-T7)
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(takes.getByTestId('answer-turn')).toHaveText('Listen')
  await expect(takes.getByTestId('exercise-ask')).toHaveText(
    'Play each call back. No notes came in. Next time, play when it says Your turn.',
    { timeout: 30_000 },
  )
  await expect(takes.locator('.take-tip')).toHaveCount(0)
  expect(await logs(page, 'solo:answer')).toHaveLength(5)
})

// P12-T3: Three-note solo's count-in, keys dark, is where you choose your three: they're named as
// degrees, the run is graded on them, and after it one question is answered on the keys.
test('Three-note solo names the three you chose, grades on them, and asks where you landed', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const groove = page.getByTestId('groove')
  await groove.getByLabel('Tempo').fill(String(BPM))
  const takes = page.getByTestId('takes')
  await takes.getByRole('combobox', { name: 'Exercise' }).selectOption({ label: 'Three-note solo' })
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  // the count-in is dark (free Jam's saved help comes back for the solo)
  await expect(groove.getByRole('button', { name: 'Show the keys' })).toBeVisible()
  // D, F and A in the count-in, then the solo: D, F, A and a C in the first bar, each bar's
  // phrase ending on F but the last two, which end on D
  const beat = BAR / 4
  const press = (note: number, at: number) => [
    { kind: 'noteOn', note, velocity: 0.6, at },
    { kind: 'noteOff', note, at: at + 150 },
  ]
  const events = [
    ...[62, 65, 69].flatMap((n, i) => press(n, i * beat + 20)),
    ...Array.from({ length: 8 }, (_, b) =>
      [69, ...(b === 0 ? [72] : []), b < 6 ? 65 : 62].flatMap((n, i) =>
        press(n, (b + 1) * BAR + i * beat + 20),
      ),
    ).flat(),
  ]
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )
  await expect(takes.getByTestId('three-chosen')).toHaveText(
    'You chose 1, ♭3 and 5. Solo on them; then it stops and checks the take.',
  )
  await expect(groove.getByRole('button', { name: 'Show the keys' })).toHaveCount(0)
  const result = takes.getByTestId('exercise-result')
  await expect(result).toHaveAttribute('data-met', 'false', { timeout: 30_000 })
  await expect(result).toContainText('You chose 1, ♭3 and 5, and played ♭7 too: keep to your three')
  const land = takes.getByTestId('exercise-land')
  // a key pressed the moment the question shows answers it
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
    53, // F, an octave down
    { timeout: 30_000 },
  )
  await expect(land).toHaveText('Yes: 6 of your 8 phrases ended on ♭3.')
  await expect.poll(() => logs(page, 'solo:three').then((l) => l.length)).toBe(1)
  expect((await logs(page, 'solo:three'))[0]).toMatchObject({ rating: 1, wrongNotes: 1 })
})

// P13-T7: the yellow button and Enter start what was chosen, whose goal is on screen before it. A
// new exercise's step is Hear one, then Start (P14-T3)
test('a chosen exercise shows its goal, and Enter hears one, then starts it; with none, Enter plays the groove', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const groove = page.getByTestId('groove')
  const takes = page.getByTestId('takes')
  const picker = takes.getByRole('combobox', { name: 'Exercise' })
  const ask = takes.getByTestId('exercise-ask')
  const yellow = page.locator('button.primary')
  const line = page.getByTestId('jam-line')
  await expect(yellow).toHaveText(/^Play/)

  const names = await picker.locator('option').allTextContents()
  for (const label of names.slice(1)) {
    await picker.selectOption({ label })
    // Answer the groove plays its calls first already
    const calls = label === 'Answer the groove'
    await expect(yellow).toHaveText(calls ? /^Start Answer the groove/ : /^Hear one/)
    await expect(takes.getByRole('button', { name: `Start ${label}` })).toBeEnabled()
    await expect(line).toHaveText(
      new RegExp(`^${calls ? 'Start' : 'Hear one, then start'} ${label}`),
    )
    for (const size of FIT_SIZES) {
      await page.setViewportSize(size)
      await expectViewFits(page, `with ${label}’s goal`)
    }
  }

  await picker.selectOption({ label: 'Space' })
  await expect(ask).toHaveText(/^Leave space: 4 notes a bar at most\. At most 4 notes in any bar/)
  await page.keyboard.press('Enter')
  await expect(line).toHaveText('Listen: an example of Space.')
  await expect(yellow).toHaveCount(0)
  await page.keyboard.press('Enter') // stopped in the count-in: Start is next, nothing to borrow yet
  await expect(yellow).toHaveText(/^Start Space/)
  await expect(ask).toHaveText(/^Leave space: 4 notes a bar at most\. At most 4 notes in any bar/)
  await page.keyboard.press('Enter')
  await expect(line).toHaveText(/^Space: 8 bars, then it stops/)
  await expect(ask).toHaveCount(0)
  await page.keyboard.press('Enter') // stopped with nothing played: no take, and the goal again
  await expect(ask).toBeVisible()

  // Record on a panel that doesn't name the exercise is a free take
  await page.getByRole('radio', { name: 'Mix' }).check()
  await groove.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(line).toHaveText(/^Recording: play over the groove/)
  await groove.getByRole('button', { name: 'Save take' }).click()
  await expect(yellow).toHaveText(/^Start Space/) // back on Takes, nothing recorded

  // Play is a warm-up: it checks nothing, and Start waits outlined
  await groove.getByRole('button', { name: /^Play/ }).click()
  await expect(line).toHaveText(/^Electro-funk vamp: solo in/)
  await expect(ask).toBeVisible()
  await expect(yellow).toHaveCount(0)
  await groove.getByRole('button', { name: /^Stop/ }).click()
  await expect(yellow).toHaveText(/^Start Space/)
  await page.keyboard.press('Enter') // the exercise, though Stop was just pressed
  await expect(line).toHaveText(/^Space: 8 bars, then it stops/)
  await page.keyboard.press('Enter')

  await picker.selectOption({ label: 'Free play' })
  await expect(ask).toHaveCount(0)
  await expect(yellow).toHaveText(/^Play/)
  await page.keyboard.press('Enter')
  await expect(line).toHaveText(/^Electro-funk vamp: solo in/)
})

// P14-T3: the example plays over the run's own bars on the learner's sound, and it isn't a run
test('Hear one plays an example to its end, the keys lighting, and logs nothing', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const groove = page.getByTestId('groove')
  await groove.getByLabel('Tempo').fill(String(BPM))
  const takes = page.getByTestId('takes')
  const picker = takes.getByRole('combobox', { name: 'Exercise' })
  await picker.selectOption({ label: 'Three-note solo' })
  const hear = takes.getByRole('button', { name: /^Hear one/ })
  type Heard = Window & {
    heard: { note: number; at: number }[]
    __keyflow: {
      subscribe(f: (e: { kind: string; note: number; time: number }) => void): void
      pianoKey(note: number): { lit: boolean } | null
      dump(): Promise<{ takes: unknown[]; plays: unknown[]; reviewLogs: unknown[] }>
    }
  }
  await page.evaluate(() => {
    const w = window as unknown as Heard
    w.heard = []
    w.__keyflow.subscribe((e) => e.kind === 'noteOn' && w.heard.push({ note: e.note, at: e.time }))
  })
  await hear.click()
  await expect(page.getByTestId('jam-line')).toHaveText('Listen: an example of Three-note solo.')
  await expect(hear).toBeDisabled()
  for (const name of ['Key', 'Groove'])
    await expect(groove.getByRole('combobox', { name, exact: true })).toBeDisabled()
  // D, F and G in the count-in, as the learner chooses theirs, lighting the keys
  await page.waitForFunction(() => (window as unknown as Heard).__keyflow.pianoKey(62)?.lit)
  await expect(page.getByTestId('exercise-ask')).toContainText('borrow its rhythm', {
    timeout: 30_000,
  })
  const heard = await page.evaluate(() => (window as unknown as Heard).heard)
  expect(heard.slice(0, 3).map((n) => n.note)).toEqual([62, 65, 67])
  expect(new Set(heard.map((n) => n.note % 12)).size).toBe(3)
  // the whole of it: the count-in's bar, then its last note in the run's last bar
  expect(heard.at(-1)!.at - heard[0]!.at).toBeGreaterThan(8 * BAR)
  await expect(takes.getByRole('button', { name: /^Start Three-note solo/ })).toHaveClass(/primary/)
  await expect(takes.getByTestId('exercise-result')).toHaveCount(0)
  await expectViewFits(page, 'with the example handed over')
  // the line is for the next run: stopped with nothing played, the exercise's own is back
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('jam-line')).toHaveText(/^Three-note solo: 8 bars, then it stops/)
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('exercise-ask')).not.toContainText('borrow its rhythm')

  // the next one is the other example, and leaving the view stops it, its keys let go
  await hear.click()
  await expect
    .poll(() => page.evaluate((n) => (window as unknown as Heard).heard[n]?.note, heard.length))
    .toBe(69)
  await page.evaluate(() => (location.hash = '#/practice'))
  await expect(page.getByRole('button', { name: 'Stop groove' })).toHaveCount(0)
  const after = await page.evaluate(() => (window as unknown as Heard).heard.length)
  await page.waitForTimeout(1500)
  expect(await page.evaluate(() => (window as unknown as Heard).heard.length)).toBe(after)

  expect(
    await page.evaluate(async () => {
      const { takes, plays, reviewLogs } = await (window as unknown as Heard).__keyflow.dump()
      return { takes, plays, reviewLogs }
    }),
  ).toEqual({ takes: [], plays: [], reviewLogs: [] })
})

// P14-T4: the run borrows the pedal, and the learner's own mode is back however it ends
test('Bend into it: the pedal bends in its run only, and a bend in two phrases meets it', async ({
  page,
}) => {
  test.setTimeout(120_000)
  type Bends = Window & {
    __keyflow: {
      audio: { expression(): { sustain: boolean; bend: number } | null }
      flushSettings(): Promise<void>
      dump(): Promise<{ settings: Record<string, unknown> }>
    }
  }
  const targets = () =>
    page.evaluate(() => (window as unknown as Bends).__keyflow.audio.expression())
  const saved = (key: string) =>
    page.evaluate(
      async (key) => (await (window as unknown as Bends).__keyflow.dump()).settings[key],
      key,
    )
  const pedal = (down: boolean) =>
    page.evaluate(
      (down) => (window as DevWindow).__keyflow!.inject([{ kind: 'pedal', down }]),
      down,
    )
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const pill = page.locator('.pedal-button')
  // the learner's own: Sustain, and bends of 2 semitones
  await (
    await pedalDrawer(page)
  )
    .getByRole('radiogroup', { name: 'Bend amount', exact: true })
    .getByLabel('2 semitones')
    .check()
  await pill.click()
  const own = { bendSemitones: 2 }
  await expect.poll(() => saved('expression')).toEqual(own)

  const groove = page.getByTestId('groove')
  await groove.getByLabel('Tempo').fill(String(BPM))
  const takes = page.getByTestId('takes')
  await takes.getByRole('combobox', { name: 'Exercise' }).selectOption({ label: 'Bend into it' })
  // what the foot does, before the run
  await expect(takes.getByTestId('exercise-ask')).toHaveText(
    /^Bend held notes up with the pedal\. .*hold a note, then press the pedal/,
  )
  const start = takes.getByRole('button', { name: /^Start Bend into it/ })
  const line = page.getByTestId('jam-line')

  // stopped: the pedal bends one step of the scale while it runs, then sustains again
  await start.click()
  await expect(line).toHaveText(/^Bend into it: 8 bars/)
  await expect(pill).toContainText('Bend')
  await pedal(true)
  expect(await targets()).toMatchObject({ sustain: false, bend: 1 })
  await pedal(false)
  await page.evaluate(() => (window as unknown as Bends).__keyflow.flushSettings())
  expect(await saved('expression')).toEqual(own)
  await page.keyboard.press('Enter')
  await expect(pill).toContainText('Sustain')
  await pedal(true)
  expect(await targets()).toMatchObject({ sustain: true, bend: 0 })
  await pedal(false)
  await expect.poll(() => saved('pedalSeen')).toBe(true) // Today may offer it now

  // left: it stops, so the pedal doesn't bend in the view opened next
  await start.click()
  await expect(pill).toContainText('Bend')
  await page.evaluate(() => (location.hash = '#/practice'))
  await expect(pill).toContainText('Sustain')
  await expect(page.getByRole('button', { name: 'Stop groove' })).toHaveCount(0)
  await page.evaluate(() => (location.hash = '#/jam'))

  // finished: a phrase every other bar, its long note bent up by the pedal
  await start.click()
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const events = [0, 2, 4, 6].flatMap((bar) => {
    const at = (bar + 1) * BAR + 20
    return [
      { kind: 'noteOn', note: 62, velocity: 0.6, at },
      { kind: 'noteOff', note: 62, at: at + 150 },
      { kind: 'noteOn', note: 65, velocity: 0.6, at: at + 200 },
      { kind: 'pedal', down: true, at: at + 350 },
      { kind: 'pedal', down: false, at: at + 800 },
      { kind: 'noteOff', note: 65, at: at + 850 },
    ]
  })
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )
  const result = takes.getByTestId('exercise-result')
  await expect(result).toHaveAttribute('data-met', 'true', { timeout: 30_000 })
  await expect(result).toHaveText(/^Bend into it: met\. 4 phrases had a note bent up/)
  await expect(pill).toContainText('Sustain')
  await expect.poll(() => logs(page, 'solo:bend').then((l) => l.length)).toBe(1)
  expect(await saved('expression')).toEqual(own)
})

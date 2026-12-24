import { expect, test, type Locator, type Page } from '@playwright/test'
import { GROOVES } from '../../src/grooves/library.ts'
import { rhythmOf, rhythmPattern } from '../../src/grooves/rhythms.ts'
import { expectViewFitsEverywhere, FIT_SIZES } from './fit.ts'

// Comp's chord-along view (P3-T1). The lane's arithmetic and the voicings are unit-tested
// (src/grooves/lane.ts, src/music/voicing.ts); here: the view names the chord, the next and the
// beats to go in time with a playing groove, the lane scrolls, and the keyboard's suggested
// voicing follows the chord and fades with Help on the keys. Browsers are muted.

type DevWindow = Window & {
  __keyflow?: {
    groove: { heldCount(): number }
    pianoKey(note: number): { tag: number[] } | null
  }
}

async function open(page: Page) {
  await page.goto('/#/comp')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const card = (page: Page) => page.getByTestId('groove')
/** A scored run is the ladder's In time step (P11-T3): a fresh database opens it at Roots. */
const inTime = (page: Page) => page.getByRole('radio', { name: 'In time', exact: true }).check()
const ghost = (page: Page) => page.locator('canvas.piano-canvas')
const options = (page: Page) =>
  page.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))
async function help(page: Page, label: string) {
  await options(page)
  await card(page).getByRole('combobox', { name: 'Help on the keys' }).selectOption({ label })
}
const laneHash = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('.along-lane canvas')!
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let h = 0
    for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i]! + d[i + 1]!) | 0
    return h
  })

test('stopped, Comp shows the first chord, the next, and a voicing that fades with help', async ({
  page,
}) => {
  await open(page)
  await expect(page.getByTestId('jam-line')).toHaveText('Start audio to comp the chords.')
  // The electro-funk vamp in D minor: Dm7 for two bars, then G7.
  await expect(page.getByTestId('along-now')).toHaveText('Dm7')
  await expect(page.getByTestId('along-rn')).toHaveText('i7')
  await expect(page.getByTestId('along-next')).toHaveText('G7')
  await expect(page.getByTestId('along-next-rn')).toHaveText('IV7') // its numeral too (P8-T5)
  await expect(page.getByTestId('along-beats')).toHaveText('in 8 beats')

  // Four voices of Dm7 at full help; its 3rd and 7th (F and C) at Chord tones only; none at Off.
  const notes = async () =>
    ((await ghost(page).getAttribute('data-ghost')) ?? '').split(' ').filter(Boolean).map(Number)
  await expect.poll(async () => (await notes()).length).toBe(4)
  expect(new Set((await notes()).map((n) => n % 12))).toEqual(new Set([2, 5, 9, 0]))
  // each voice's tag in its degree's colour (P4-T7): D the root, F the 3rd, A the 5th, C the 7th
  const deg = (d: string) =>
    page.evaluate((x) => {
      const hex = getComputedStyle(document.documentElement).getPropertyValue(`--deg-${x}`).trim()
      return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    }, d)
  const DEGREE: Record<number, string> = { 2: 'r', 5: '3', 9: '5', 0: '7' }
  await help(page, 'Tags') // the tags without names, so their middles show the colour
  for (const n of await notes()) {
    const colour = await deg(DEGREE[n % 12]!)
    // polled: the keys redraw in the frame after the help level changes
    await expect
      .poll(() => page.evaluate((x) => (window as DevWindow).__keyflow!.pianoKey(x)!.tag, n), {
        message: `note ${n}`,
      })
      .toEqual(colour)
  }
  await help(page, 'Chord tones only')
  await expect(page.locator('#help-text')).toHaveText(
    'Only the voicing’s guide tones, the 3rd and the 7th.',
  )
  await expect.poll(async () => (await notes()).map((n) => n % 12).sort()).toEqual([0, 5])
  await help(page, 'Off')
  await expect(ghost(page)).toHaveAttribute('data-ghost', '')

  await expectViewFitsEverywhere(page, 'in Comp')
})

test('playing, the chord, the next and the beats move with the groove, and the lane scrolls', async ({
  page,
}) => {
  await open(page)
  const play = card(page).locator('.transport-play')
  await page.keyboard.press('Enter') // starts sound; Enter then plays, as in Jam
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  // The soul groove changes chord every bar; at its top tempo a bar is about 2.2 s.
  await card(page).getByRole('combobox', { name: 'Groove' }).selectOption({ label: 'Soul groove' })
  await card(page).getByLabel('Tempo').fill('109')
  // the stopped view redraws for the new groove in a frame: a late one would be the log's first
  await expect(page.getByTestId('along-now')).toHaveText('E♭maj7')
  await page.getByTestId('chord-along').evaluate((el) => {
    const w = window as Window & { seen?: string[] }
    w.seen = []
    const text = (id: string) => el.querySelector(`[data-testid="${id}"]`)!.textContent
    new MutationObserver(() =>
      w.seen!.push(`${text('along-now')}|${text('along-next')}|${text('along-beats')}`),
    ).observe(el, { subtree: true, childList: true, characterData: true })
  })
  const ghosts = new Set<string>()
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  await expect(play).toHaveAttribute('data-on', 'true')

  const seen = () =>
    page.evaluate(() => [...new Set((window as Window & { seen?: string[] }).seen!)])
  // The count-in counts down to the first chord, then each chord counts down to the next.
  await expect
    .poll(
      async () => {
        ghosts.add((await ghost(page).getAttribute('data-ghost')) ?? '')
        return (await seen()).filter((s) => s.startsWith('Fm7|')).length
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThan(0)
  const log = await seen()
  expect(log[0]).toMatch(/^Count-in\|E♭maj7\|in [1-4] beats?$/)
  const chords = log.filter((s) => !s.startsWith('Count-in'))
  expect(chords.slice(0, 5)).toEqual([
    'E♭maj7|Cm7|in 4 beats',
    'E♭maj7|Cm7|in 3 beats',
    'E♭maj7|Cm7|in 2 beats',
    'E♭maj7|Cm7|in 1 beat',
    'Cm7|Fm7|in 4 beats',
  ])
  // The suggested voicing moved on with the chord (it changes half a beat early, as the tags do).
  expect(ghosts.size).toBeGreaterThan(1)

  // The lane is drawn every frame while playing.
  const before = await laneHash(page)
  await expect.poll(() => laneHash(page)).not.toBe(before)

  await page.keyboard.press('Enter')
  await expect(play).toHaveAttribute('data-on', 'false')
  await expect(page.getByTestId('along-now')).toHaveText('E♭maj7')
  await expect
    .poll(() => page.evaluate(() => (window as DevWindow).__keyflow!.groove.heldCount()))
    .toBe(0)
})

// P3-T11: a scored run of a `prog:` item. The input is timed from the run's own transport start
// (the sim stamps each event with its intended time), so the scoring sees exact timing.
type RunWindow = Window & {
  __keyflow?: {
    groove: { runOrigin(): number | null; chordHits(): number; bassNotes(): number }
    inject(events: unknown[], start?: number): Promise<void>
    items: {
      logs(id: string): Promise<{ rating: number; hintLevel: number; wrongNotes: number }[]>
    }
  }
}

/**
 * The Dorian vamp in D, a bar a chord for eight bars: Dm7 and G7 in close voicings, and with
 * `bass` the left hand's D3 and G2 on each change.
 */
async function playRun(
  page: Page,
  bpm: number,
  shiftMs: number,
  beats = [0],
  bass = false,
  voicing = (i: number) => (i % 2 ? [59, 65, 67, 74] : [60, 65, 69, 74]),
  bars = 8,
) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  const origin = await page
    .waitForFunction(() => (window as RunWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const beat = 60_000 / bpm
  // each bar's hits at `beats` into it, each held to just before the next
  const events = Array.from({ length: bars }, (_, i) => {
    const notes = voicing(i)
    return beats.flatMap((b, j) => {
      const at = (4 + 4 * i + b) * beat + shiftMs
      const off = (4 + 4 * i + (beats[j + 1] ?? 4)) * beat - 60
      return notes.flatMap((note) => [
        { kind: 'noteOn', note, velocity: 0.6, at },
        { kind: 'noteOff', note, at: off },
      ])
    })
  }).flat()
  if (bass)
    for (let i = 0; i < 8; i++) {
      const note = i % 2 ? 43 : 50
      events.push(
        { kind: 'noteOn', note, velocity: 0.6, at: (4 + 4 * i) * beat },
        { kind: 'noteOff', note, at: (4 + 4 * i + 2) * beat },
      )
    }
  await page.evaluate(
    ([events, origin]) =>
      void (window as RunWindow).__keyflow!.inject(events as unknown[], origin as number),
    [events, origin] as const,
  )
}

test('a scored run marks each chord as it goes, then rates it and gives one suggestion', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await help(page, 'Off') // the voicing on the keys would cap the rating at Hard
  await card(page).getByLabel('Tempo').fill('140')
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await inTime(page)
  await expect(page.getByTestId('jam-line')).toHaveText(
    'Press Play, then comp Dorian funk vamp in D minor.',
  )
  await expect(page.getByTestId('along-now')).toHaveText('Dm7')
  const lane = page.locator('.along-lane canvas')
  // P3-T16: nothing above the lane moves on Play or at the run's end
  const laneTop = () => page.locator('.along-lane').evaluate((e) => e.getBoundingClientRect().top)
  const top = await laneTop()
  const result = page.getByTestId('along-result')

  // A good run: each chord lands on its change.
  await playRun(page, 140, 0)
  // marked live: the first chord's mark comes while the run still plays
  await expect(lane).toHaveAttribute('data-marks', /^good /, { timeout: 10_000 })
  await expect(card(page).locator('.transport-play')).toHaveAttribute('data-on', 'true')
  expect(await laneTop()).toBe(top)
  // the result takes the head row's place, led by the count, with no rating word
  await expect(result).toHaveText('All 8 changes clean. Try it a few BPM faster.', {
    timeout: 20_000,
  })
  await expect(result).toHaveAttribute('data-rating', '4')
  await expect(page.getByTestId('along-now')).toBeHidden()
  await expect(page.getByTestId('along-next')).toBeHidden()
  expect(await laneTop()).toBe(top)
  await expect(page.getByRole('list', { name: 'Changes not clean' })).toHaveCount(0)
  await expect(lane).toHaveAttribute('data-marks', Array(8).fill('good').join(' '))
  const logs = () =>
    page.evaluate(() => (window as RunWindow).__keyflow!.items.logs('prog:dorian-vamp:D'))
  await expect.poll(async () => (await logs()).length).toBe(1)
  expect((await logs())[0]).toMatchObject({ rating: 4, hintLevel: 0, wrongNotes: 0 })

  // A late run: every chord 120 ms after its change.
  await playRun(page, 140, 120)
  await expect(page.getByTestId('along-result')).toHaveText(
    '0 of 8 changes clean. You came in late on every change, about 120 ms: with no Rhythm chosen, only beat 1 is timed, so land there.',
    { timeout: 25_000 },
  )
  await expect(lane).toHaveAttribute('data-marks', Array(8).fill('late').join(' '))
  await expect.poll(async () => (await logs()).length).toBe(2)
  expect((await logs())[1]).toMatchObject({ rating: 2, hintLevel: 0, wrongNotes: 0 })
  // the misses, for a screen reader: the lane is a canvas
  const misses = page.getByRole('list', { name: 'Changes not clean' }).getByRole('listitem')
  await expect(misses).toHaveCount(8)
  await expect(misses.first()).toHaveText('Bar 1, Dm7: late.')

  // The longest result there is still fits the head row's two lines at both sizes, so the lane
  // keeps its place (the head's height is its min-height, as it is with the chord in it).
  await result.evaluate((p) => {
    p.firstChild!.textContent = '15 of 16 changes clean.'
    p.lastChild!.textContent =
      ' You came in early on 10 of 16 changes, about 120 ms: with no Rhythm chosen, only beat 1 is timed, so wait for it. Help on the keys was on, so it comes back sooner. Stays at 76 BPM until a cleaner run.'
  })
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    const [height, min] = await page
      .locator('.along-head')
      .evaluate((h) => [
        h.getBoundingClientRect().height,
        parseFloat(getComputedStyle(h).minHeight),
      ])
    expect(height, `the head row at ${size.width}×${size.height}`).toBeCloseTo(min!, 0)
    // the run row stays one line with Again in the next key at its end
    const again = page.getByRole('button', { name: 'Again in E♭ minor' })
    await expect(again).toBeVisible()
    const row = await page.locator('.along-run').boundingBox()
    expect(row!.height, `the run row at ${size.width}×${size.height}`).toBeLessThan(44)
  }
  await page.setViewportSize(FIT_SIZES[0])
  await page.screenshot({ path: test.info().outputPath('comp-again.png') })

  // Again in the next key: the next in the curriculum's order (D, E♭, D♭…), started at once
  await page.getByRole('button', { name: 'Again in E♭ minor' }).click()
  await expect(card(page).locator('.transport-play')).toHaveAttribute('data-on', 'true')
  await expect(page.getByTestId('along-now')).toHaveText('E♭m7', { timeout: 10_000 })
  await expect(page.getByRole('button', { name: /^Again in/ })).toHaveCount(0)
  await page.keyboard.press('Enter') // stops it: Enter kept Play's job
  await expect(card(page).locator('.transport-play')).toHaveAttribute('data-on', 'false')

  // Leaving Comp brings the groove's own chords back.
  await page.evaluate(() => (location.hash = '#/jam'))
  await expect(page.getByTestId('chord-along')).toHaveCount(0)
  await page.evaluate(() => (location.hash = '#/comp'))
  await expect(page.getByRole('combobox', { name: 'Chords' })).toHaveValue('')
  await expect(page.getByTestId('along-now')).toBeVisible() // a new choice clears the result
})

// P8-T4: a slash chord is scored on its bass and its triad: C/D in D needs D under C E G.
test('a run over a slash chord wants its bass lowest, and says so', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await help(page, 'Off')
  await card(page).getByLabel('Tempo').fill('140')
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'I–♭VII/1 vamp' })
  await inTime(page)
  await expect(page.getByTestId('along-now')).toHaveText(/^Dmaj7/)
  const result = page.getByTestId('along-result')
  const logs = () =>
    page.evaluate(() => (window as RunWindow).__keyflow!.items.logs('prog:slash-vamp:D'))
  // Dmaj7 as C♯ F♯ A, then C/D as D3 under C E G
  await playRun(page, 140, 0, [0], false, (i) => (i % 2 ? [50, 60, 64, 67] : [61, 66, 69]))
  await expect(result).toHaveText('All 8 changes clean. Try it a few BPM faster.', {
    timeout: 20_000,
  })
  await expect.poll(async () => (await logs()).length).toBe(1)
  expect((await logs())[0]).toMatchObject({ rating: 4, wrongNotes: 0 })
  // the triad alone is not C/D
  await playRun(page, 140, 0, [0], false, (i) => (i % 2 ? [60, 64, 67] : [61, 66, 69]))
  await expect(result).toHaveText('4 of 8 changes clean. Check C/D: it needs D at the bottom.', {
    timeout: 25_000,
  })
})

// P10-T5: a run in shells wants each chord as its root under its 3rd and 7th; a close-position
// chord has every tone but not the shape, and the line says which keys make it one.
test('a run in shells takes shells and names the shape when a chord isn’t one', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await help(page, 'Off')
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'ii–V–I in shells' })
  // a shaped run leaves the funk vamp for a walking swing, in the transport's key (P10-T7 audit)
  await expect(page.getByRole('combobox', { name: 'Groove' })).toHaveValue('medium-swing')
  await card(page).getByLabel('Tempo').fill('140')
  await inTime(page)
  await expect(page.getByTestId('along-now')).toHaveText(/^Em7/)
  const result = page.getByTestId('along-result')
  // Em7 E G D, A7 A G C♯ (root, 7th, 3rd), Dmaj7 D F♯ C♯: three passes, nine bars
  const shells = [
    [52, 55, 62],
    [45, 55, 61],
    [50, 54, 61],
  ]
  await playRun(page, 140, 0, [0], false, (i) => shells[i % 3]!, 9)
  await expect(result).toHaveText('All 9 changes clean. Try it a few BPM faster.', {
    timeout: 20_000,
  })
  // Em7 in close position, E G B D: its tones, not a shell
  await playRun(page, 140, 0, [0], false, (i) => (i % 3 ? shells[i % 3]! : [52, 55, 59, 62]), 9)
  await expect(result).toHaveText(
    '6 of 9 changes clean. Play Em7 in bars 1, 4 and 7 as a shell: E at the bottom, then G and D, nothing else.',
    { timeout: 25_000 },
  )
})

// P10-T5: a jazz shape is graded whole, so Chord tones only ghosts all of it, not its 3rd and 7th
test('a shaped run ghosts the whole shape at Chord tones only, and says so', async ({ page }) => {
  await open(page)
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'ii–V–I rootless' })
  await inTime(page)
  await expect(page.getByTestId('along-now')).toHaveText(/^Em9/)
  await help(page, 'Chord tones only')
  const notes = async () =>
    ((await ghost(page).getAttribute('data-ghost')) ?? '').split(' ').filter(Boolean).map(Number)
  // Em9 rootless: G B D F♯
  await expect
    .poll(async () => (await notes()).map((n) => n % 12).sort((a, b) => a - b))
    .toEqual([2, 6, 7, 11])
  // P10-T9: the help line says what the keys show, on a shaped run and on a plain one
  await expect(page.locator('#help-text')).toHaveText(/whole rootless shape/)
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'ii–V–I in shells' })
  await inTime(page)
  await expect(page.locator('#help-text')).toHaveText(
    'The whole shell on the keys: root, 3rd and 7th.',
  )
  await expect.poll(async () => (await notes()).length).toBe(3)
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await inTime(page)
  await expect(page.locator('#help-text')).toHaveText(
    'Only the voicing’s guide tones, the 3rd and the 7th.',
  )
  await expect.poll(async () => (await notes()).length).toBe(2)
})

// P3-T5: a run to a rhythm pattern. Soul hold strikes on 1 and the and of 3 (both 8ths, so the
// vamp's swing doesn't move them); the lane draws them, and a run on the changes only misses one.
test('a run to a rhythm pattern shows its hits on the lane and scores them', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await help(page, 'Off')
  await card(page).getByLabel('Tempo').fill('140')
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await inTime(page)
  const lane = page.locator('.along-lane canvas')
  const stabs = () => page.evaluate(() => (window as RunWindow).__keyflow!.groove.chordHits())
  expect(await stabs()).toBeGreaterThan(0)
  await expect(lane).not.toHaveAttribute('data-onsets')
  await page.getByRole('combobox', { name: 'Rhythm' }).selectOption({ label: 'Soul hold' })
  expect(await stabs()).toBe(0) // you are the chord part: the backing's stabs drop out
  // stopped, 16 beats from 2 before the first chord: a hit on 1 and the and of 3 in each bar
  await expect(lane).toHaveAttribute('data-onsets', '0 480 768 1248 1536 2016 2304')

  await playRun(page, 140, 0, [0, 2.5])
  await expect(page.getByTestId('along-result')).toHaveText(
    'All 8 changes clean. Try it a few BPM faster.',
    { timeout: 20_000 },
  )
  await expect(lane).toHaveAttribute('data-marks', Array(8).fill('good').join(' '))

  // On the changes only: every and of 3 goes by.
  await playRun(page, 140, 0)
  await expect(page.getByTestId('along-result')).toHaveText(
    '0 of 8 changes clean. Catch the hit on the “and” of 3: it went by 8 times.',
    { timeout: 25_000 },
  )

  // Leaving Comp puts the rhythm back to the changes, so Jam's backing has its chords.
  await page.evaluate(() => (location.hash = '#/jam'))
  await page.evaluate(() => (location.hash = '#/comp'))
  await expect(page.getByRole('combobox', { name: 'Rhythm' })).toHaveValue('')
  expect(await stabs()).toBeGreaterThan(0)
})

// P3-T6: the tempo ramp starts the vamp (108 BPM) at 70%, and a passing run moves it up 5% of it.
test('the tempo ramp starts a progression slow and speeds up after a clean run', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await help(page, 'Off')
  const ramp = page.getByRole('checkbox', { name: 'Ramp tempo' })
  const tempo = card(page).locator('.tempo output')
  await expect(ramp).toBeDisabled() // only a progression's runs ramp
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await inTime(page)
  await ramp.check()
  await expect(tempo).toHaveText('76 BPM')

  // about 28 s at 76 BPM, count-in included
  await playRun(page, 76, 0)
  await expect(page.getByTestId('along-result')).toHaveText(
    'All 8 changes clean. Next run 81 BPM.',
    {
      timeout: 40_000,
    },
  )
  await expect(tempo).toHaveText('81 BPM')
  await expect
    .poll(() => page.evaluate(() => (window as DevWindow).__keyflow!.groove.heldCount()))
    .toBe(0)

  // Another progression starts the ramp again; another groove starts at its own 70% (84 → 59).
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'ii–V–I' })
  await inTime(page)
  await expect(tempo).toHaveText('76 BPM')
  await card(page).getByRole('combobox', { name: 'Groove' }).selectOption({ label: 'Soul groove' })
  await expect(tempo).toHaveText('59 BPM')
  await card(page)
    .getByRole('combobox', { name: 'Groove' })
    .selectOption({ label: 'Electro-funk vamp' })

  // Off, the groove's own tempo; leaving Comp with it on does the same.
  await ramp.uncheck()
  await expect(tempo).toHaveText('108 BPM')
  await ramp.check()
  await page.evaluate(() => (location.hash = '#/jam'))
  await page.evaluate(() => (location.hash = '#/comp'))
  await expect(tempo).toHaveText('108 BPM')
  await expect(ramp).not.toBeChecked()
})

// P3-T7: two hands. The left zone (under the split, G3) is the bass: the backing's bass drops out,
// the root shows on the keys, and a run scores it under each change.
test('two hands mute the backing bass, show the root and score it', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await card(page).getByLabel('Tempo').fill('140')
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await inTime(page)
  const hands = page.getByRole('checkbox', { name: 'Two hands' })
  const bassNotes = () => page.evaluate(() => (window as RunWindow).__keyflow!.groove.bassNotes())
  expect(await bassNotes()).toBeGreaterThan(0)
  await expect(ghost(page)).not.toHaveAttribute('data-ghost', /(^| )50( |$)/)
  await hands.check()
  expect(await bassNotes()).toBe(0)
  await expect(ghost(page)).toHaveAttribute('data-ghost', /^50 /) // D3, the root under Dm7
  await help(page, 'Off')

  await playRun(page, 140, 0, [0], true)
  await expect(page.getByTestId('along-result')).toHaveText(
    'All 8 changes clean. Try it a few BPM faster.',
    { timeout: 20_000 },
  )
  const lane = page.locator('.along-lane canvas')
  await expect(lane).toHaveAttribute('data-marks', Array(8).fill('good').join(' '))

  // The same voicings with no bass: no chord is whole.
  await playRun(page, 140, 0)
  await expect(page.getByTestId('along-result')).toHaveText(
    '0 of 8 changes clean. Put D under Dm7 with your left hand, on the change.',
    { timeout: 25_000 },
  )
  await expect(lane).toHaveAttribute('data-marks', Array(8).fill('wrong').join(' '))

  // Leaving Comp gives the backing its bass back.
  await page.evaluate(() => (location.hash = '#/jam'))
  await page.evaluate(() => (location.hash = '#/comp'))
  await expect(hands).not.toBeChecked()
  expect(await bassNotes()).toBeGreaterThan(0)
})

// P3-T13: a "?" beside Comp and each of the run row's options says what it is, on hover and on
// keyboard focus, and a disabled option says why it's off.
test('a "?" beside each run row option says what it is, and why one is off', async ({ page }) => {
  await open(page)
  const about = (name: string) => page.getByRole('button', { name: `About ${name}` })
  const shown = page.getByRole('tooltip')

  await about('Comp').hover()
  await expect(shown).toHaveText(/^Comping is playing the chords behind a groove/)

  // Ramp tempo is off without a progression: dimmed, and its "?" says why first.
  const ramp = page.locator('.check', { has: page.getByRole('checkbox', { name: 'Ramp tempo' }) })
  await expect(ramp).toHaveCSS('opacity', '0.55')
  await expect(about('Ramp tempo')).toHaveAccessibleDescription(
    /^Choose a progression in Chords to use this\. Starts a progression at 70% .* 5% faster/,
  )

  // The Rhythm "?" says the rhythm chosen, since a menu's options can't carry one.
  await expect(about('Rhythm')).toHaveAccessibleDescription(/^When to strike each chord/)
  await page.getByRole('combobox', { name: 'Rhythm' }).selectOption({ label: 'Soul hold' })
  await expect(about('Rhythm')).toHaveAccessibleDescription(
    'Soul hold: Strike on 1 and hold, then again softer on the “and” of 3.',
  )
  await page.getByRole('combobox', { name: 'Rhythm' }).selectOption({ label: 'On the changes' })

  // Tab from Chords reaches its "?", which shows its sentence; Escape hides it.
  await page.mouse.move(640, 700) // off the Comp tip
  await page.getByRole('combobox', { name: 'Chords' }).focus()
  await page.keyboard.press('Tab')
  await expect(about('Chords')).toBeFocused()
  await expect(shown).toHaveText(/^The groove’s own chords/)
  await page.keyboard.press('Escape')
  await expect(shown).toHaveCount(0)

  // A pointer click lets go of focus (Space keeps bending, Enter playing); hover still shows it.
  await about('Two hands').click()
  await expect(about('Two hands')).not.toBeFocused()
  await expect(shown).toHaveText(/^Your left hand plays each chord’s root/)
  await expectViewFitsEverywhere(page, 'in Comp with a tip open')
})

// P14-T6: suits.test.ts has each groove's groups; here, the menus follow the groove, not a run.
test('Chords and Rhythm list what suits the groove first, and offer the rest', async ({ page }) => {
  await open(page)
  const chords = page.getByRole('combobox', { name: 'Chords' })
  const rhythm = page.getByRole('combobox', { name: 'Rhythm' })
  const group = (menu: Locator, label: string) => menu.locator(`optgroup[label="${label}"] option`)
  const FIRST = 'For this groove'
  await expect(chords.locator('> option')).toHaveText(['The groove’s own'])
  await expect(rhythm.locator('> option')).toHaveText(['On the changes'])
  await expect(group(chords, FIRST)).toHaveText(['Dorian funk vamp'])
  await expect(group(rhythm, FIRST)).toHaveText(['Funk stabs', 'Funk ghosts', 'Funk pushes'])

  // a run in another key and mode leaves the groove's choices where they were
  await chords.selectOption({ label: 'Neo-soul descent' })
  await rhythm.selectOption({ label: 'Soul hold' })
  await expect(page.getByTestId('along-now')).toHaveText('Gmaj7')
  await expect(group(chords, FIRST)).toHaveText(['Dorian funk vamp'])
  await expect(group(chords, 'More')).toHaveCount(15)
  await expect(group(rhythm, 'More')).toHaveText(['Soul hold', 'Soul pushes'])

  await chords.selectOption({ label: 'Dorian funk vamp' })
  const groove = page.getByRole('combobox', { name: 'Groove' })
  await groove.selectOption({ label: 'Soul groove' })
  await expect(group(chords, FIRST)).toHaveText(['I–vi–ii–V turnaround', 'ii–V–I'])
  await expect(chords).toHaveValue('dorian-vamp') // still the one chosen, now under More
  await expect(group(rhythm, FIRST)).toHaveText(['Soul hold', 'Soul pushes'])
  await expect(rhythm).toHaveValue('soul-hold') // still the one chosen, in its new group

  // Jam's chart (Dm7 G7 Cmaj7 A7), then in minor, whose progressions its chords don't play
  await groove.selectOption({ label: 'Your chart' })
  await expect(group(chords, FIRST)).toHaveText(['I–VI7–ii–V', 'ii–V–I'])
  await page.getByRole('combobox', { name: 'Key' }).selectOption({ label: 'C minor' })
  await expect(chords.locator('optgroup')).toHaveCount(0)
  await expect(chords.locator('option')).toHaveCount(17)
})

// The lane's key (the P3-T10 audit): one line under the lane says what its marks and the rhythm
// strip's pills mean, only while either can show, and the view still fits with it.
test('the lane’s key shows its marks with a run and its hits with a rhythm', async ({ page }) => {
  await open(page)
  const key = page.getByTestId('lane-key')
  await expect(key).toHaveCount(0) // the groove's own chords on the changes: nothing to explain
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await inTime(page)
  await expect(key).toHaveText(
    /Right on the change.*Right, but early, late or off the rhythm.*Not the chord, or missed/,
  )
  await expect(key).not.toContainText('Accent')
  await page.getByRole('combobox', { name: 'Rhythm' }).selectOption({ label: 'Soul hold' })
  await expect(key).toContainText('Accent')
  await expect(key).toContainText('Hit, as long as it’s held')
  await expectViewFitsEverywhere(page, 'with the lane’s key')
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'The groove’s own' })
  await expect(key).not.toContainText('Right on the change')
})

// P11-T3: Comp's ladder. A new progression opens at Roots, where the backing waits on each chord's
// last beat until its root is played; a pass with no wait offers the next step; only In time is
// recorded, and a progression rated once opens at In time.
test('the ladder waits on each chord until it’s played, then offers the next step', async ({
  page,
}) => {
  test.setTimeout(120_000)
  type Ladder = Window & {
    __keyflow?: { groove: { ticks(): number | null; heldCount(): number } }
  }
  // frozen within a float's error of the hold's tick
  const ticks = () =>
    page.evaluate(() => Math.round((window as Ladder).__keyflow!.groove.ticks() ?? NaN))
  const press = (notes: number[]) =>
    page.evaluate(
      (notes) =>
        void (window as RunWindow).__keyflow!.inject(
          notes.flatMap((note) => [
            { kind: 'noteOn', note, velocity: 0.6, at: 0 },
            { kind: 'noteOff', note, at: 300 },
          ]),
        ),
      notes,
    )
  const step = (name: string) => page.getByRole('radio', { name, exact: true })
  const logs = () =>
    page.evaluate(() => (window as RunWindow).__keyflow!.items.logs('prog:dorian-vamp:D'))
  const result = page.getByTestId('along-result')
  const playing = card(page).locator('.transport-play')
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await card(page).getByLabel('Tempo').fill('140')
  await expect(page.getByRole('radiogroup', { name: 'Steps' })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await expect(step('Roots')).toBeChecked()
  await expect(page.getByRole('radiogroup', { name: 'Steps' }).locator('label')).toHaveText([
    'Roots',
    'Shells',
    'Full voicing',
    'In time',
  ])
  await expect(page.getByTestId('lane-key')).toHaveCount(0) // no marks to explain

  // Nothing played: the backing stops on Dm7's last beat, and stays there.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('jam-line')).toHaveText('Roots: comp Dorian funk vamp in D minor.')
  await expect.poll(ticks, { timeout: 10_000 }).toBe(3 * 192)
  await expect(page.getByTestId('along-beats')).toHaveText('once you play Dm7’s root')
  await page.waitForTimeout(1000)
  expect(await ticks()).toBe(3 * 192)
  await press([65]) // F, not the root
  await page.waitForTimeout(500)
  expect(await ticks()).toBe(3 * 192)
  // its root goes on: G7 comes a beat later
  await press([50])
  await expect.poll(ticks, { timeout: 5000 }).toBeGreaterThan(4 * 192)
  await expect(page.getByTestId('along-now')).toHaveText('G7')
  // stopped while it waits on G7: unrated, and no backing note left sounding
  await expect.poll(ticks, { timeout: 10_000 }).toBe(7 * 192)
  await page.keyboard.press('Enter')
  await expect(playing).toHaveAttribute('data-on', 'false')
  await expect
    .poll(() => page.evaluate(() => (window as Ladder).__keyflow!.groove.heldCount()))
    .toBe(0)
  await expect(result).toHaveText('')

  // Seven roots on time, the last missed: it waits on the last chord too, then says where it
  // waited and stays at Roots.
  await playRun(page, 140, 0, [0], false, (i) => [i % 2 ? 43 : 50], 7)
  await expect.poll(ticks, { timeout: 20_000 }).toBe(31 * 192)
  await expect(page.getByTestId('along-beats')).toHaveText('once you play G7’s root')
  await press([43])
  await expect(result).toHaveText(
    '7 of 8 chords with no wait. The backing waited most on G7: play its root, G, on the change.',
    { timeout: 10_000 },
  )
  await expect(step('Roots')).toBeChecked()

  // A pass with every root on its change: no wait, so it offers Shells. Nothing is recorded.
  await playRun(page, 140, 0, [0], false, (i) => [i % 2 ? 43 : 50])
  await expect(result).toHaveText(
    'All 8 chords, no waiting. Next step: shells, the root with its 3rd and 7th.',
    { timeout: 20_000 },
  )
  await expect(step('Shells')).toBeChecked()
  expect(await logs()).toHaveLength(0)

  // Shells: the root alone isn't enough; the root, 3rd and 7th go on.
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('jam-line')).toHaveText('Shells: comp Dorian funk vamp in D minor.')
  await expect.poll(ticks, { timeout: 10_000 }).toBe(3 * 192)
  await expect(page.getByTestId('along-beats')).toHaveText('once you play Dm7’s shell')
  await press([50])
  await page.waitForTimeout(500)
  expect(await ticks()).toBe(3 * 192)
  await press([50, 53, 60])
  await expect.poll(ticks, { timeout: 5000 }).toBeGreaterThan(4 * 192)
  await page.keyboard.press('Enter')
  await expect(playing).toHaveAttribute('data-on', 'false')

  // In time is the scored run: it alone is recorded.
  await help(page, 'Off')
  await step('In time').check()
  await expect(page.getByTestId('lane-key')).toBeVisible()
  await playRun(page, 140, 0)
  await expect(result).toHaveText(/^All 8 changes clean\./, { timeout: 20_000 })
  await expect.poll(async () => (await logs()).length).toBe(1)

  // Rated once, the progression opens at In time; a new one at Roots.
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Minor i–iv' })
  await expect(step('Roots')).toBeChecked()
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await expect(step('In time')).toBeChecked()
})

// P12-T4: Hear it plays the run's comp for you once round, in the chosen rhythm, on the groove's
// chords part (its event log), unscored; then the learner's run starts. Stop during it stops all.
test('Hear it plays the run in its rhythm, then your run starts, and logs nothing', async ({
  page,
}) => {
  test.setTimeout(120_000)
  type HearWindow = Window & {
    __keyflow?: {
      groove: {
        runOrigin(): number | null
        heldCount(): number
        ticks(): number | null
        startedAt(): number | null
        chordLog(): { id: string; tick: number; note: number }[]
      }
      items: { logs(id: string): Promise<unknown[]> }
    }
  }
  const origin = () => page.evaluate(() => (window as HearWindow).__keyflow!.groove.runOrigin())
  const hearTicks = () =>
    page.evaluate(() => [
      ...new Set(
        (window as HearWindow)
          .__keyflow!.groove.chordLog()
          .filter((e) => e.id.startsWith('hear:'))
          .map((e) => e.tick),
      ),
    ])
  await open(page)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await card(page).getByLabel('Tempo').fill('140')
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await inTime(page)
  await page.getByRole('combobox', { name: 'Rhythm' }).selectOption({ label: 'Funk pushes' })
  const hear = page.getByRole('button', { name: 'Hear it first' })
  await expect(hear).toBeVisible()

  // Stopped during Hear it: nothing sounds on, and no run starts.
  await hear.click()
  await expect(page.getByTestId('jam-line')).toHaveText(
    'Listen, then comp Dorian funk vamp in D minor.',
  )
  await expect
    .poll(() => page.evaluate(() => (window as HearWindow).__keyflow!.groove.ticks() ?? -1e9))
    .toBeGreaterThan(192)
  expect(await origin()).toBeNull() // not a run
  await page.keyboard.press('Enter')
  await expect(card(page).locator('.transport-play')).toHaveAttribute('data-on', 'false')
  await expect
    .poll(() => page.evaluate(() => (window as HearWindow).__keyflow!.groove.heldCount()))
    .toBe(0)
  await page.waitForTimeout(500)
  expect(await origin()).toBeNull()

  // Played through: every onset of Funk pushes over the eight bars (the pickup push in the
  // count-in, none into the end), then the learner's run starts.
  const startedAt = () => page.evaluate(() => (window as HearWindow).__keyflow!.groove.startedAt())
  await page.getByRole('button', { name: /^Hear it/ }).click()
  const heard = await startedAt()
  await expect.poll(origin, { timeout: 30_000 }).not.toBeNull()
  // in time: its count-in and eight bars at 140 BPM, then a beat's rest before the run's count-in
  expect((await startedAt())! - heard!).toBeCloseTo((37 * 60) / 140, 2)
  await expect(page.getByTestId('jam-line')).toHaveText(
    'Scored run: comp Dorian funk vamp in D minor.',
  )
  // as the lane draws them and the run scores them
  const g = GROOVES[0]! // the run's groove: its drums and swing
  const end = 8 * 4 * 192 // eight bars, a chord each
  const pattern = rhythmPattern(rhythmOf('funk-push')!, g.swing, g.swingUnit)
  // laneOnsets' (its module loads the take's MIDI library, which Node can't): a pickup push up to
  // half a beat into the count-in, none within half a beat of the end
  const expected = [-1, 0, 1, 2, 3, 4, 5, 6, 7]
    .flatMap((b) => pattern.onsets.map((o) => b * pattern.length + o.tick))
    .filter((t) => t >= -96 && t < end - 96)
  expect(expected[0]).toBeLessThan(0) // the pickup push, in the count-in
  expect((await hearTicks()).sort((a, b) => a - b)).toEqual(expected)
  // the run started counts as this rung's first: Hear it is now on request
  await expect(page.getByRole('button', { name: 'Hear it', exact: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(card(page).locator('.transport-play')).toHaveAttribute('data-on', 'false')
  expect(
    await page.evaluate(() => (window as HearWindow).__keyflow!.items.logs('prog:dorian-vamp:D')),
  ).toHaveLength(0)
})

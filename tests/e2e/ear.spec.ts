import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

// Scale-degree hearing (P4-T4) end to end: the prompt plays on its own EP keys (never the input
// bus), stops a groove, ignores keys played along with it, takes the answer in any octave, and
// stops when the drill closes. Its pure parts are unit-tested in src/practice/ear/.

type SimEvent = Record<string, unknown> & { kind: string; at?: number }
interface DevApi {
  inject(events: SimEvent[]): Promise<void>
  drill(
    item: string,
    opts?: { tonic?: number; length?: number },
  ): { cue: { note: number }[]; askAt: number; solution: string }
  audio: { heldCount(): number; cueHeld(): number }
  pianoKey(note: number): { x: number } | null
  groove: { ticks(): number | null }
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

const cueHeld = (page: Page) =>
  page.evaluate(() => (window as DevWindow).__keyflow!.audio.cueHeld())
const ticks = (page: Page) => page.evaluate(() => (window as DevWindow).__keyflow!.groove.ticks())
const tap = (page: Page, note: number, at: number) =>
  page.evaluate(
    ([note, at]) =>
      (window as DevWindow).__keyflow!.inject([
        { kind: 'noteOn', note, velocity: 0.8, at },
        { kind: 'noteOff', note, at: at + 50 },
      ]),
    [note, at],
  )

test('a degree prompt plays on its own keys, then takes the note in any octave', async ({
  page,
}) => {
  // a groove playing in Jam: the first Enter starts sound, the second plays
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.keyboard.press('Enter')
  await expect.poll(() => ticks(page)).not.toBeNull()

  await page.goto('/#/practice')
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('ear:degree:5', { tonic: 2 })) // A in D major
  await expect(page.getByTestId('drill-prompt')).toHaveText('Play the note you hear')
  await expect(page.locator('.drill-detail')).toContainText('In D major')
  await expect.poll(() => ticks(page)).toBeNull() // the groove stopped
  await expect.poll(() => cueHeld(page), { timeout: 10_000 }).toBeGreaterThan(0) // the cadence sounds…
  // …not on your keys
  expect(await page.evaluate(() => (window as DevWindow).__keyflow!.audio.heldCount())).toBe(0)

  // the answer played along with the cadence doesn't count; after the question, a slip then A3
  await tap(page, 69, 0)
  await expect(page.getByTestId('drill-result')).not.toContainText('Right')
  await tap(page, 66, 3200)
  // a direction first, what was played under it, and no key marked: that would answer it
  await expect(page.locator('.drill-act')).toHaveText('Higher than that.')
  await expect(page.getByTestId('drill-played')).toHaveText('You played 3, F♯.')
  await expect(page.getByTestId('drill-result')).not.toHaveAttribute('data-fix')
  await expectViewFitsEverywhere(page, 'with an ear miss’s two lines')
  await tap(page, 57, 0)
  await expect(page.getByTestId('drill-result')).toContainText('Right')
  await expect(page.getByTestId('drill-result')).toContainText('5, A')
  await expect.poll(() => cueHeld(page), { timeout: 5000 }).toBe(0) // every note let go

  // Hear it again plays it from the top; leaving stops it at once
  await page.getByRole('button', { name: 'Hear it again' }).click()
  await expect.poll(() => cueHeld(page)).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect.poll(() => cueHeld(page)).toBe(0)
})

test('the page’s first click can start a session on an ear item, and its prompt plays', async ({
  page,
}) => {
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.evaluate(
    async (at) => {
      const api = (window as DevWindow).__keyflow!.items
      await api.record('ear:degree:1', 1, { ms: null, hintLevel: 0, wrongNotes: 0 }, at) // due
      for (const n of ['C', 'D', 'E', 'F', 'G', 'A', 'B'])
        // open, not due, not yet stable
        await api.record(`geo:${n}`, 3, { ms: 800, hintLevel: 0, wrongNotes: 0 })
    },
    Date.now() - 2 * 86_400_000,
  )
  await page.reload()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'off')
  // the page's first click: it loads the engine while the session's one drill, the ear item, opens
  await page.getByRole('button', { name: 'Start today’s session' }).click()
  await expect(page.getByTestId('session-count')).toHaveText('Session: 1 of 1')
  await expect(page.getByTestId('drill-prompt')).toHaveText('Play the note you hear')
  await expect.poll(() => cueHeld(page), { timeout: 10_000 }).toBeGreaterThan(0)
})

test('ear ratings don’t pace the drills’ new items', async ({ page }) => {
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  // ten Easy note names (all right: 4 new items, the vamp's set's first), then three ear misses, which would bring the
  // rate to 10 of 13 (3 new items) if they counted
  await page.evaluate(async () => {
    const api = (window as DevWindow).__keyflow!.items
    const easy = { ms: 500, hintLevel: 0, wrongNotes: 0 }
    for (const n of ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C', 'D', 'E'])
      await api.record(`geo:${n}`, 4, easy)
    for (let i = 0; i < 3; i++)
      await api.record('ear:degree:1', 1, { ms: null, hintLevel: 0, wrongNotes: 0 })
  })
  await page.reload()
  await page.getByRole('button', { name: 'Start today’s session' }).click()
  const seen: string[] = []
  const card = page.getByTestId('drills')
  while (!(await page.getByTestId('session-done').isVisible())) {
    const id = await card.locator('[data-item]').getAttribute('data-item')
    if (id && !seen.includes(id)) seen.push(id)
    await card.getByRole('button', { name: 'Skip this one' }).click()
    await expect(card.locator('[data-item]').or(page.getByTestId('session-done'))).toBeVisible()
  }
  expect(seen.filter((id) => !id.startsWith('ear:')).sort()).toEqual([
    'chord:D:m7:any',
    'chord:D:min:root',
    'chord:G:maj:root',
    'scale:D:minPent:asc1',
  ])
})

test('a phrase plays on its own keys, then takes it back an octave down (P4-T3)', async ({
  page,
}) => {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.goto('/#/practice')
  const d = await page.evaluate(() =>
    (window as DevWindow).__keyflow!.drill('ear:phrase:major', { tonic: 2, length: 3 }),
  )
  const notes = d.cue.slice(-3).map((n) => n.note - 12)
  await expect(page.getByTestId('drill-prompt')).toHaveText('Play back the phrase you hear')
  await expect(page.locator('.drill-detail')).toContainText('In D major')
  await expect.poll(() => cueHeld(page), { timeout: 10_000 }).toBeGreaterThan(0)
  expect(await page.evaluate(() => (window as DevWindow).__keyflow!.audio.heldCount())).toBe(0)
  // the phrase back, after its last note
  await page.evaluate(
    ([notes, at]) =>
      (window as DevWindow).__keyflow!.inject(
        notes.flatMap((note, i) => [
          { kind: 'noteOn', note, velocity: 0.8, at: at + i * 300 },
          { kind: 'noteOff', note, at: at + i * 300 + 150 },
        ]),
      ),
    [notes, d.askAt * 1000 + 500] as const,
  )
  await expect(page.getByTestId('drill-result')).toContainText('Right')
  await expect(page.getByTestId('drill-result')).toContainText(d.solution)
  await expect.poll(() => cueHeld(page), { timeout: 5000 }).toBe(0)
})

test('a session sizes a phrase by its attempts (P4-T3)', async ({ page }) => {
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.evaluate(
    async (at) => {
      const api = (window as DevWindow).__keyflow!.items
      const good = { ms: 3000, hintLevel: 0, wrongNotes: 0 }
      // eight right (2 → 4 notes), then an Again (3), which also makes it due
      for (let i = 0; i < 8; i++) await api.record('ear:phrase:home', 3, good, at + i)
      await api.record('ear:phrase:home', 1, { ms: null, hintLevel: 0, wrongNotes: 0 }, at + 9)
      for (const n of ['C', 'D', 'E', 'F', 'G', 'A', 'B'])
        await api.record(`geo:${n}`, 3, { ms: 800, hintLevel: 0, wrongNotes: 0 }) // open, not due
    },
    Date.now() - 2 * 86_400_000,
  )
  await page.reload()
  await page.getByRole('button', { name: 'Start today’s session' }).click()
  await expect(page.getByTestId('session-count')).toHaveText('Session: 1 of 1')
  await expect(page.locator('.drill-detail')).toContainText('then 3 notes play')
})

test('a chord’s quality is answered on another root, and a wrong one named (P4-T6)', async ({
  page,
}) => {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.goto('/#/practice')
  const d = await page.evaluate(() =>
    (window as DevWindow).__keyflow!.drill('ear:chord:m7', { tonic: 2 }),
  )
  await expect(page.getByTestId('drill-prompt')).toHaveText('Play a chord of the kind you hear')
  await expect.poll(() => cueHeld(page), { timeout: 10_000 }).toBeGreaterThan(0)
  const chord = (notes: number[], at: number) =>
    page.evaluate(
      ([notes, at]) =>
        (window as DevWindow).__keyflow!.inject([
          ...notes.map((note) => ({ kind: 'noteOn', note, velocity: 0.8, at })),
          ...notes.map((note) => ({ kind: 'noteOff', note, at: at + 200 })),
        ]),
      [notes, at] as const,
    )
  await chord([50, 54, 57, 60], d.askAt * 1000 + 300) // D7, after the broken chord
  await expect(page.locator('.drill-act')).toHaveText(
    'Darker than that: listen to the second note.',
  )
  await expect(page.getByTestId('drill-played')).toHaveText('You played a dominant 7th.')
  await expect(page.getByTestId('drill-result')).not.toHaveAttribute('data-fix')
  await chord([57, 60, 64, 67], 0) // Am7: same kind, another root
  await expect(page.getByTestId('drill-result')).toContainText('Right')
  await expect(page.getByTestId('drill-result')).toContainText('a minor 7th, on D')
  await expect.poll(() => cueHeld(page), { timeout: 5000 }).toBe(0)
})

test('finding home loops a groove in the key, counts tries, and stops with the drill (P4-T5)', async ({
  page,
}) => {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.goto('/#/practice')
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('ear:key:minor', { tonic: 2 }))
  await expect(page.getByTestId('drill-prompt')).toHaveText('Find home in this groove')
  await expect.poll(() => ticks(page)).not.toBeNull() // the groove loops…
  expect(await cueHeld(page)).toBe(0) // …on the groove's own parts…
  expect(await page.evaluate(() => (window as DevWindow).__keyflow!.audio.heldCount())).toBe(0) // …not your keys

  await tap(page, 64, 0) // the hunt: free
  await tap(page, 60, 200)
  await tap(page, 60, 400) // C twice: a try
  await expect(page.locator('.drill-act')).toHaveText('Keep hunting.')
  await expect(page.getByTestId('drill-played')).toHaveText('C twice isn’t home: 1 try so far.')
  await tap(page, 62, 0)
  await tap(page, 50, 200) // D twice, an octave apart
  await expect(page.getByTestId('drill-result')).toContainText('Right')
  await expect(page.getByTestId('drill-result')).toContainText('D is home, D minor')
  await expect(page.getByTestId('drill-result')).toContainText('2 tries.')
  expect(await ticks(page)).not.toBeNull() // it grooves on until you move on

  await page.keyboard.press('Escape')
  await expect.poll(() => ticks(page)).toBeNull()
})

test('finding home holds its first hint for the hunt’s target (P4-T5)', async ({ page }) => {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.goto('/#/practice')
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('ear:key:major', { tonic: 0 }))
  await expect.poll(() => ticks(page)).not.toBeNull()
  // a new item's first hint would come at about 6 s; the hunt gets its 15 s target first
  await page.waitForTimeout(8000)
  await expect(page.getByTestId('drill-hint')).toBeEmpty()
  await page.keyboard.press('Escape')
})

// P4-T12 (from P4-T9): an ear game's hint keys wear the degree colours, as chord quality's do.
test('a degree hint marks home in the root’s colour', async ({ page }) => {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.keyboard.press('Enter') // starts sound
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.goto('/#/practice')
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('ear:degree:5', { tonic: 2 }))
  await expect(page.getByTestId('drill-hint')).toHaveAttribute('data-level', '1', {
    timeout: 20_000,
  })
  const colours = () =>
    page.evaluate(() => {
      const hex = getComputedStyle(document.documentElement).getPropertyValue('--deg-r').trim()
      const canvas = document.querySelector<HTMLCanvasElement>('canvas.piano-canvas')!
      const rect = canvas.getBoundingClientRect()
      const w = rect.width / 36 // white keys, C2 to C7
      // home, D4: its tag sits 40px over the white key's foot; 10px left of centre clears the 1
      const x = (window as DevWindow).__keyflow!.pianoKey(62)!.x - rect.left + 0.3 * w - 10
      const dpr = canvas.width / rect.width
      const px = canvas.getContext('2d')!.getImageData(x * dpr, (rect.height - 40) * dpr, 1, 1)
      return {
        root: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
        tag: [...px.data.slice(0, 3)],
      }
    })
  await expect
    .poll(async () => {
      const c = await colours()
      return c.tag.join() === c.root.join()
    })
    .toBe(true)
  // a miss and a hint never stack past two lines (checklist rule 4): the miss hides the hint…
  await expect(page.locator('.drill-act')).toHaveText('')
  await tap(page, 66, 0)
  await expect(page.locator('.drill-act')).toHaveText('Higher than that.')
  await expect(page.getByTestId('drill-hint')).toBeEmpty()
  // …and the next hint clears the miss
  await expect(page.getByTestId('drill-hint')).toHaveAttribute('data-level', '2', {
    timeout: 20_000,
  })
  await expect(page.getByTestId('drill-hint')).not.toBeEmpty()
  await expect(page.locator('.drill-act')).toHaveText('')
  await expect(page.getByTestId('drill-played')).toHaveCount(0)
  // a quiet event (the pedal) doesn't bring the old miss back over the hint
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject([
      { kind: 'pedal', down: true },
      { kind: 'pedal', down: false },
    ]),
  )
  await expect(page.getByTestId('drill-hint')).not.toBeEmpty()
  await expect(page.locator('.drill-act')).toHaveText('')
  await page.keyboard.press('Escape')
})

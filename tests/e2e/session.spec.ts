import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

// The session builder (P2-T6) end to end: a new learner's first session, and due reviews first
// with the jam offered after. Composition (interleaving, due-first, the new-item cap) is
// unit-tested in src/practice/session.test.ts.

type SimEvent = Record<string, unknown> & { kind: string; at?: number }
interface DevApi {
  inject(events: SimEvent[]): Promise<void>
  items: {
    record(
      id: string,
      rating: number,
      attempt: { ms: number | null; hintLevel: number; wrongNotes: number },
      now?: number,
    ): Promise<unknown>
    get(id: string): Promise<unknown>
    logs(id: string): Promise<unknown[]>
  }
}
type DevWindow = Window & { __keyflow?: DevApi }

test.beforeEach(async ({ page }) => {
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
})

const card = (page: Page) => page.getByTestId('drills')
const item = (page: Page) => card(page).locator('[data-item]')
const tap = (page: Page, note: number) =>
  page.evaluate(
    (note) =>
      (window as DevWindow).__keyflow!.inject([
        { kind: 'noteOn', note, velocity: 0.8 },
        { kind: 'noteOff', note, at: 50 },
      ]),
    note,
  )

test('a new learner’s first session: the first white keys, then done', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Start today’s session' }).click()
  for (const [i, [id, note]] of (
    [
      ['geo:C', 60],
      ['geo:D', 62],
      ['geo:E', 64],
    ] as const
  ).entries()) {
    await expect(page.getByTestId('session-count')).toHaveText(`Session: ${i + 1} of 3`)
    await expect(item(page)).toHaveAttribute('data-item', id)
    await tap(page, note)
    await expect(page.getByTestId('drill-result')).toContainText('Right')
  }
  await expect(page.getByTestId('session-done')).toContainText('That’s today’s session.')
  await expect(page.getByRole('button', { name: /^Jam/ })).toHaveCount(0) // no scale yet
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => (window as DevWindow).__keyflow!.items.logs('geo:E'))).length,
    )
    .toBe(1)
})

// P4-T19 audit: the end names what was new and answered (checklist rule 12), not what was skipped
test('the session’s end names the new items answered, not the one given up', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Start today’s session' }).click()
  for (const [i, note] of [60, 62].entries()) {
    await expect(page.getByTestId('session-count')).toHaveText(`Session: ${i + 1} of 3`)
    await tap(page, note)
    await expect(page.getByTestId('drill-result')).toContainText('Right')
  }
  await expect(page.getByTestId('session-count')).toHaveText('Session: 3 of 3')
  await card(page).getByRole('button', { name: 'Skip this one' }).click()
  await expect(page.getByTestId('session-new')).toHaveText('New today: the note C and the note D.')
  await expect(page.getByTestId('session-summary')).toHaveText(
    '3 drills: 2 right on your own, 1 skipped.',
  )
  await expectViewFitsEverywhere(page, 'on the session’s end with what was new')
})

test('with the white keys known, the next session serves note names, and an ear item', async ({
  page,
}) => {
  // P2-T40: each white key rated Easy is stable past 7 days, which P2-T5 took as the cue to open
  // scales and triads; staged, the black keys come first. The ear track (P4-T4) runs beside the
  // stages and waits only for the white keys, so its first item comes too.
  const stability = await page.evaluate(async () => {
    const api = (window as DevWindow).__keyflow!.items
    const easy = { ms: 500, hintLevel: 0, wrongNotes: 0 }
    for (const n of ['C', 'D', 'E', 'F', 'G', 'A', 'B']) await api.record(`geo:${n}`, 4, easy)
    const item = (await api.get('geo:B')) as { card: { stability: number } }
    return item.card.stability
  })
  expect(stability).toBeGreaterThanOrEqual(7)
  await page.reload()

  await card(page).getByRole('button', { name: 'Start today’s session' }).click()
  for (const id of ['geo:C#', 'ear:degree:1', 'geo:Db', 'geo:D#']) {
    await expect(page.getByTestId('session-count')).toHaveText(/of 4$/)
    await expect(item(page)).toHaveAttribute('data-item', id)
    await card(page).getByRole('button', { name: 'Skip this one' }).click()
  }
  await expect(page.getByTestId('session-done')).toBeVisible()
})

test('due reviews come first; after the session, jam with its scale', async ({ page }) => {
  const twoDaysAgo = Date.now() - 2 * 86_400_000
  await page.evaluate(async (at) => {
    const api = (window as DevWindow).__keyflow!.items
    const miss = { ms: null, hintLevel: 0, wrongNotes: 0 }
    await api.record('scale:D:minPent:asc1', 1, miss, at) // Again: due minutes later
    await api.record('geo:C', 3, { ms: 800, hintLevel: 0, wrongNotes: 0 }) // Good now: not due
  }, twoDaysAgo)

  await card(page).getByRole('button', { name: 'Start today’s session' }).click()
  // then the 3 new white keys, not D straight after the D scale; geo:C isn't due
  for (const [i, id] of ['scale:D:minPent:asc1', 'geo:E', 'geo:D', 'geo:F'].entries()) {
    await expect(page.getByTestId('session-count')).toHaveText(`Session: ${i + 1} of 4`)
    await expect(item(page)).toHaveAttribute('data-item', id)
    await card(page).getByRole('button', { name: 'Skip this one' }).click()
  }
  await expect(page.getByTestId('session-done')).toBeVisible()
  // the new white keys were given up on, so the end names nothing as learned
  await expect(page.getByTestId('session-new')).toHaveCount(0)

  await page
    .getByRole('button', { name: 'Jam: D minor pentatonic over the electro-funk vamp' })
    .click()
  const groove = page.getByTestId('groove')
  await expect(groove.getByRole('combobox', { name: 'Groove' })).toHaveValue('electro-funk-vamp')
  await expect(groove.getByRole('combobox', { name: /^Key/ })).toHaveValue('2')
  await groove.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))
  await expect(groove.getByRole('combobox', { name: 'Scale' })).toHaveValue('minor pentatonic')
  await expect(page.getByTestId('session-done')).toHaveCount(0)
})

test('two sessions in a row: once nothing is due, the second is Practice more', async ({
  page,
}) => {
  // every white key unlocked, so nothing new opens yet (the next units need 7-day stability)
  const twoDaysAgo = Date.now() - 2 * 86_400_000
  await page.evaluate(async (at) => {
    const api = (window as DevWindow).__keyflow!.items
    const good = { ms: 800, hintLevel: 0, wrongNotes: 0 }
    for (const n of ['C', 'D', 'E', 'F', 'G', 'A']) await api.record(`geo:${n}`, 3, good)
    await api.record('geo:B', 1, { ms: null, hintLevel: 0, wrongNotes: 0 }, at) // due now
  }, twoDaysAgo)
  await page.reload() // the start row reads the items on load

  await card(page).getByRole('button', { name: 'Start today’s session' }).click()
  await expect(page.getByTestId('session-count')).toHaveText('Session: 1 of 1')
  await expect(item(page)).toHaveAttribute('data-item', 'geo:B')
  await tap(page, 71)
  await expect(page.getByTestId('session-done')).toContainText('That’s today’s session.')
  await page.getByRole('button', { name: 'Back to progress' }).click()

  // the day (P7-T2) ends on its line, and nothing due makes the next Start Practice more
  await expect(card(page)).toContainText('That’s today. The next review is')
  await card(page).getByRole('button', { name: 'Practice more' }).click()
  await expect(page.getByTestId('session-count')).toHaveText(/^Session: 1 of [1-9]/)
  await expect(item(page)).toHaveAttribute('data-item', /^geo:/)
})

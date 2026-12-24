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

/** From the drills' end screen: past the day's one block, unplayed. */
async function endDay(page: Page) {
  await page.getByRole('button', { name: 'Back to progress' }).click()
  await card(page).getByRole('button', { name: 'Skip it' }).click()
}

/** The groove sets' chords (P13-T2): with their scales known too, the 12-key stages come next. */
const SET_CHORDS = [
  ...['D:min:root', 'G:maj:root', 'D:m7:any', 'G:7:any', 'D:m7:guide', 'G:7:guide'],
  ...['Eb:maj:root', 'C:min:root', 'F:min:root', 'Bb:maj:root'],
  ...['Eb:maj7:any', 'C:m7:any', 'F:m7:any', 'Bb:7:any'],
].map((c) => `chord:${c}`)

test('a new learner’s first session: the first white keys, then done', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  for (const [i, [id, note]] of (
    [
      ['geo:C', 60],
      ['geo:D', 62],
      ['geo:E', 64],
    ] as const
  ).entries()) {
    await expect(page.getByTestId('session-count')).toHaveText(`Drill ${i + 1} of 3`)
    await expect(item(page)).toHaveAttribute('data-item', id)
    await tap(page, note)
    await expect(page.getByTestId('drill-result')).toContainText('Right')
  }
  await expect(page.getByTestId('session-done')).toContainText('Drills done.')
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
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  for (const [i, note] of [60, 62].entries()) {
    await expect(page.getByTestId('session-count')).toHaveText(`Drill ${i + 1} of 3`)
    await tap(page, note)
    await expect(page.getByTestId('drill-result')).toContainText('Right')
  }
  await expect(page.getByTestId('session-count')).toHaveText('Drill 3 of 3')
  await card(page).getByRole('button', { name: 'Skip this one' }).click()
  await expect(page.getByTestId('session-new')).toHaveText('New today: the note C and the note D.')
  await expect(page.getByTestId('session-summary')).toHaveText(
    '3 drills: 2 right on your own, 1 skipped.',
  )
  await expectViewFitsEverywhere(page, 'on the session’s end with what was new')
})

test('with the white keys known, the next session starts the first groove, and an ear item', async ({
  page,
}) => {
  // each white key rated Easy is stable past 7 days, so the vamp's set opens (P13-T2), ahead of
  // the black keys' names. The ear track (P4-T4) runs beside it and waits only for the white
  // keys, so its first item comes too.
  const stability = await page.evaluate(async () => {
    const api = (window as DevWindow).__keyflow!.items
    const easy = { ms: 500, hintLevel: 0, wrongNotes: 0 }
    for (const n of ['C', 'D', 'E', 'F', 'G', 'A', 'B']) await api.record(`geo:${n}`, 4, easy)
    const item = (await api.get('geo:B')) as { card: { stability: number } }
    return item.card.stability
  })
  expect(stability).toBeGreaterThanOrEqual(7)
  await page.reload()

  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  for (const id of [
    'chord:D:min:root',
    'scale:D:minPent:asc1',
    'chord:G:maj:root',
    'ear:degree:1',
  ]) {
    await expect(page.getByTestId('session-count')).toHaveText(/of 4$/)
    await expect(item(page)).toHaveAttribute('data-item', id)
    await card(page).getByRole('button', { name: 'Skip this one' }).click()
  }
  await expect(page.getByTestId('session-done')).toBeVisible()
})

test('due reviews come first; after an extra round, jam with its scale', async ({ page }) => {
  const twoDaysAgo = Date.now() - 2 * 86_400_000
  await page.evaluate(async (at) => {
    const api = (window as DevWindow).__keyflow!.items
    const miss = { ms: null, hintLevel: 0, wrongNotes: 0 }
    await api.record('scale:D:minPent:asc1', 1, miss, at) // Again: due minutes later
    await api.record('geo:C', 3, { ms: 800, hintLevel: 0, wrongNotes: 0 }) // Good now: not due
  }, twoDaysAgo)

  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  // then the 3 new white keys, not D straight after the D scale; geo:C isn't due
  for (const [i, id] of ['scale:D:minPent:asc1', 'geo:E', 'geo:D', 'geo:F'].entries()) {
    await expect(page.getByTestId('session-count')).toHaveText(`Drill ${i + 1} of 4`)
    await expect(item(page)).toHaveAttribute('data-item', id)
    await card(page).getByRole('button', { name: 'Skip this one' }).click()
  }
  await expect(page.getByTestId('session-done')).toBeVisible()
  // the new white keys were given up on, so the end names nothing as learned
  await expect(page.getByTestId('session-new')).toHaveCount(0)

  // the day's block comes before a jam; with the day over, an extra round offers it
  await expect(page.getByRole('button', { name: /^Next: Three-note solo/ })).toHaveClass(/primary/)
  await expect(page.getByRole('button', { name: /^Jam/ })).toHaveCount(0)
  await endDay(page)
  await card(page).getByRole('button', { name: 'Practice more' }).click()
  const skip = card(page).getByRole('button', { name: 'Skip this one' })
  // the two items known; the white keys given up on are still new
  for (const i of [1, 2]) {
    await expect(page.getByTestId('session-count')).toHaveText(`Drill ${i} of 2`)
    await skip.click()
  }
  await expect(page.getByTestId('session-done')).toContainText('That’s the extra round.')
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

  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  await expect(page.getByTestId('session-count')).toHaveText('Drill 1 of 1')
  await expect(item(page)).toHaveAttribute('data-item', 'geo:B')
  await tap(page, 71)
  await expect(page.getByTestId('session-done')).toContainText('Drills done.')
  await endDay(page)

  // the day (P7-T2) ends on its line, and nothing due makes the next Start Practice more
  await expect(card(page)).toContainText('That’s today. The next review is')
  await card(page).getByRole('button', { name: 'Practice more' }).click()
  await expect(page.getByTestId('session-count')).toHaveText(/^Drill 1 of [1-9]/)
  await expect(item(page)).toHaveAttribute('data-item', /^geo:/)
})

// P11-T2: a new chord answered wrong comes back after two other drills, only its first try rated
test('a new chord missed comes back later in the session until it’s played right', async ({
  page,
}) => {
  // the note names, the groove sets and the scales known, so the triads stage opens its first chords
  const roots = ['D', 'Eb', 'Db', 'F', 'A', 'E', 'G', 'C', 'Bb', 'Ab', 'B', 'F#']
  const known = [
    ...['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C#', 'Db', 'D#', 'Eb', 'F#', 'Gb', 'G#', 'Ab', 'A#']
      .concat('Bb')
      .map((n) => `geo:${n}`),
    ...['major', 'minor', 'minPent', 'blues', 'dorian', 'majPent', 'mixolydian'].flatMap((q) =>
      roots.map((r) => `scale:${r}:${q}:asc1`),
    ),
    ...SET_CHORDS,
  ]
  await page.evaluate(async (ids) => {
    const api = (window as DevWindow).__keyflow!.items
    for (const id of ids) await api.record(id, 4, { ms: 300, hintLevel: 0, wrongNotes: 0 })
  }, known)
  await page.reload()
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()

  const count = page.getByTestId('session-count')
  const skip = () => card(page).getByRole('button', { name: 'Skip this one' }).click()
  const shown: string[] = []
  let missed: string | null = null
  let total = 0
  const done = page.getByTestId('session-done')
  // the next drill, or the end: a right answer moves on by itself after a beat
  const moved = () =>
    expect(done.or(count.filter({ hasText: `Drill ${shown.length + 1} of` }))).toBeVisible()
  for (await moved(); !(await done.isVisible()); await moved()) {
    const id = (await item(page).getAttribute('data-item'))!
    total = Number((await count.textContent())!.split(' of ')[1])
    shown.push(id)
    if (!missed && id.startsWith('chord:')) {
      missed = id
      await tap(page, 61) // a wrong key, then Skip: rated Again
      await skip()
      await expect(count).toHaveText(`Drill ${shown.length + 1} of ${total + 1}`)
      continue
    } else if (id === missed) {
      // back after at least two others; now played right, so it doesn't come back again
      expect(shown.lastIndexOf(id) - shown.indexOf(id)).toBeGreaterThanOrEqual(3)
      const root =
        60 +
        ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].indexOf(id.split(':')[1]!)
      const notes = [root, root + 3, root + 7] // the stage's first chords are minor triads
      await page.evaluate(
        (notes) =>
          (window as DevWindow).__keyflow!.inject([
            ...notes.map((note) => ({ kind: 'noteOn', note, velocity: 0.8 })),
            ...notes.map((note) => ({ kind: 'noteOff', note, at: 50 })),
          ]),
        notes,
      )
      await expect(page.getByTestId('drill-result')).toContainText('Right')
    } else await skip() // nothing tried: it doesn't come back
  }
  expect(missed).not.toBeNull()
  expect(shown.filter((id) => id === missed)).toHaveLength(2)
  expect(shown).toHaveLength(total)
  // the end counts each item once, by its first try, and says the repeat apart (P11-T5 audit)
  await expect(page.getByTestId('session-summary')).toHaveText(
    new RegExp(
      `^${total - 1} drills: ${total - 1} skipped\\. .+ came back, the last time played on your own\\.$`,
    ),
  )
  // the first try is the rated one; the repeat is logged as practice and moved no card
  const logs = (await page.evaluate(
    (id) => (window as DevWindow).__keyflow!.items.logs(id),
    missed!,
  )) as { rating: number; repeat?: boolean }[]
  expect(logs.map((l) => [l.rating, l.repeat ?? false])).toEqual([
    [1, false],
    [expect.any(Number), true],
  ])
  const stored = (await page.evaluate(
    (id) => (window as DevWindow).__keyflow!.items.get(id),
    missed!,
  )) as { card: { reps: number; lapses: number } }
  expect(stored.card.reps).toBe(1)
})

// P11-T2 review: a skip starts the repeat at once, and the skipped try is still the rated one
test('a missed last item comes straight back, its skipped first try still rated', async ({
  page,
}) => {
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  const count = page.getByTestId('session-count')
  for (const [i, note] of [60, 62].entries()) {
    await expect(count).toHaveText(`Drill ${i + 1} of 3`)
    await tap(page, note)
    await expect(page.getByTestId('drill-result')).toContainText('Right')
  }
  await expect(count).toHaveText('Drill 3 of 3')
  await expect(item(page)).toHaveAttribute('data-item', 'geo:E')
  await tap(page, 61) // a wrong key, then Skip
  await card(page).getByRole('button', { name: 'Skip this one' }).click()
  await expect(count).toHaveText('Drill 4 of 4')
  await expect(item(page)).toHaveAttribute('data-item', 'geo:E')
  await tap(page, 64)
  await expect(page.getByTestId('session-done')).toBeVisible()
  await expect(page.getByTestId('session-summary')).toHaveText(
    '3 drills: 2 right on your own, 1 skipped. The note E came back, the last time played on your own.',
  )
  const logs = () =>
    page.evaluate(() => (window as DevWindow).__keyflow!.items.logs('geo:E')) as Promise<
      { rating: number; repeat?: boolean }[]
    >
  await expect.poll(async () => (await logs()).length).toBe(2)
  expect((await logs()).map((l) => [l.rating, l.repeat ?? false])).toEqual([
    [1, false],
    [expect.any(Number), true],
  ])
  const stored = (await page.evaluate(() =>
    (window as DevWindow).__keyflow!.items.get('geo:E'),
  )) as { card: { reps: number } }
  expect(stored.card.reps).toBe(1)
})

// P11-T4: a new chord's unaided retry and its repeat ask for the names aloud, the repeat's with no
// names, in the hint line's place (two lines at most); a known scale's repeat never does.
// P11-T6: a repeat says it's back, and a right try that brings its item back says so
test('a new chord’s retry and repeat ask for the names aloud; a known scale’s never', async ({
  page,
}) => {
  const roots = ['D', 'Eb', 'Db', 'F', 'A', 'E', 'G', 'C', 'Bb', 'Ab', 'B', 'F#']
  const due = 'scale:D:minor:asc1'
  const known = [
    ...['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C#', 'Db', 'D#', 'Eb', 'F#', 'Gb', 'G#', 'Ab', 'A#']
      .concat('Bb')
      .map((n) => `geo:${n}`),
    ...['major', 'minor', 'minPent', 'blues', 'dorian', 'majPent', 'mixolydian'].flatMap((q) =>
      roots.map((r) => `scale:${r}:${q}:asc1`),
    ),
    ...SET_CHORDS,
  ].filter((id) => id !== due)
  await page.evaluate(
    async ([ids, due, at]) => {
      const api = (window as DevWindow).__keyflow!.items
      for (const id of ids) await api.record(id, 4, { ms: 300, hintLevel: 0, wrongNotes: 0 })
      await api.record(due, 1, { ms: null, hintLevel: 0, wrongNotes: 0 }, at) // Again: due now
    },
    [known, due, Date.now() - 2 * 86_400_000] as const,
  )
  await page.clock.install()
  // Dexie keeps a stored date whole only if its constructor is the page's Date, which the fake clock
  // replaces: Progress then threw on a broken copy and the page went blank
  await page.addInitScript(() => {
    Date.prototype.constructor = Date
  })
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  // Progress reads the stored dates: shown before Start, or it broke only when it loaded in time
  await expect(page.getByTestId('progress')).toContainText('Scales')
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()

  const count = page.getByTestId('session-count')
  const result = page.getByTestId('drill-result')
  const hint = page.getByTestId('drill-hint')
  const cue = page.getByTestId('drill-cue')
  const backLine = page.getByTestId('drill-back')
  const SOON = 'It comes back soon.'
  const skip = () => card(page).getByRole('button', { name: 'Skip this one' }).click()
  const play = (notes: number[]) =>
    page.evaluate(
      (notes) =>
        (window as DevWindow).__keyflow!.inject([
          ...notes.map((note) => ({ kind: 'noteOn', note, velocity: 0.8 })),
          ...notes.map((note) => ({ kind: 'noteOff', note, at: 50 })),
        ]),
      notes,
    )
  const minor = (id: string) => {
    const root =
      60 +
      ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].indexOf(id.split(':')[1]!)
    return [root, root + 3, root + 7] // the stage's first chords are minor triads
  }
  const shown: string[] = []
  let chord: string | null = null
  let clean: string | null = null // another new chord, played right at once
  const done = page.getByTestId('session-done')
  // the beat, or the why's, in small steps, so the next drill's clock starts near its prompt
  const onward = () =>
    expect(async () => {
      await page.clock.runFor(250)
      await expect(done.or(count.filter({ hasText: `Drill ${shown.length + 1} of` }))).toBeVisible({
        timeout: 100,
      })
    }).toPass()
  const moved = () =>
    expect(done.or(count.filter({ hasText: `Drill ${shown.length + 1} of` }))).toBeVisible()
  for (await moved(); !(await done.isVisible()); await moved()) {
    const id = (await item(page).getAttribute('data-item'))!
    const again = shown.includes(id)
    shown.push(id)
    // a repeat says it's back, in the top row; a first try doesn't
    if (again) await expect(backLine).toHaveText('Back for a try on your own')
    else await expect(backLine).toHaveCount(0)
    if (id === due) {
      await expect(cue).toHaveCount(0) // a known item's first try and its repeat alike
      if (again) await skip()
      else {
        await play([61]) // a wrong key, then Skip: rated Again, so it comes back
        await skip()
      }
    } else if (!chord && id.startsWith('chord:')) {
      chord = id
      await expect(cue).toHaveCount(0) // a first try carries no cue
      // the ladder to the answer step, then the answer: the unaided retry asks for the names
      await expect(async () => {
        await page.clock.runFor(2000)
        await expect(hint).toHaveAttribute('data-level', '3', { timeout: 100 })
      }).toPass()
      await play(minor(id))
      await expect(result).toHaveText('Right. Play it again, saying the names.')
      await expect(hint).toHaveText('')
      await play(minor(id))
      await expect(result).toContainText('Right,')
      await expect(result).toContainText(SOON) // rated Again at the answer step: it's back
      await onward()
    } else if (id === chord && shown.filter((s) => s === id).length === 2) {
      // the repeat: the cue with no names, in the hint's line
      await expect(cue).toHaveText('Say the names as you play.')
      await play([61, 64, 67]) // a wrong chord: the miss's action, then the cue, two lines
      await expect(page.locator('.drill-act')).not.toHaveText(' ')
      await expect(page.getByTestId('drill-played')).toHaveCount(0)
      await expect(cue).toBeVisible()
      await expectViewFitsEverywhere(page, 'on a repeat after a miss, with the back line')
      await play(minor(id))
      // right after a marked key: Hard, so it's back once more, and the result says so
      await expect(result).toContainText(SOON)
      await expect(cue).toHaveCount(0)
      await onward()
    } else if (id === chord) {
      // its last try, through the answer step: the retry no longer says it's back (P11-T6)
      await expect(async () => {
        await page.clock.runFor(2000)
        await expect(hint).toHaveAttribute('data-level', '3', { timeout: 100 })
      }).toPass()
      await play(minor(id))
      await expect(result).toHaveText('Right. Play it again, saying the names.')
      await play(minor(id))
      await expect(result).toContainText('Right,')
      // read once: retried, it would pass when the next drill clears the line
      expect(await result.textContent()).not.toContain(SOON)
      await onward()
    } else if (!clean && id.startsWith('chord:')) {
      clean = id
      await play(minor(id)) // a first try right at once: neither line
      await expect(result).toContainText('Right,')
      // read once: retried, it would pass when the next drill clears the line
      expect(await result.textContent()).not.toContain(SOON)
      await onward()
    } else await skip()
  }
  expect(shown.filter((id) => id === due)).toHaveLength(2)
  // below Good each time, so back until its third try (P11-T2); a Good repeat's rule is unit-tested
  expect(shown.filter((id) => id === chord)).toHaveLength(3)
  expect(shown.filter((id) => id === clean)).toHaveLength(1)
})

// the browser is asked to keep the data once there is some, not on load or mid-run; refused here
test('the session’s end asks the browser to keep the learner’s data', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as Window & { __asked?: number }
    navigator.storage.persisted = async () => false
    navigator.storage.persist = async () => {
      w.__asked = (w.__asked ?? 0) + 1
      return false
    }
  })
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const asked = () => page.evaluate(() => (window as Window & { __asked?: number }).__asked ?? 0)
  // skipped from end to end: nothing was saved, so there is nothing to ask for
  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByTestId('session-count')).toHaveText(`Drill ${i} of 3`)
    await card(page).getByRole('button', { name: 'Skip this one' }).click()
  }
  await expect(page.getByTestId('session-done')).toBeVisible()
  expect(await asked()).toBe(0)
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)

  await card(page).getByRole('button', { name: 'Start today’s practice' }).click()
  for (const [i, note] of [60, 62, 64].entries()) {
    await expect(page.getByTestId('session-count')).toHaveText(`Drill ${i + 1} of 3`)
    expect(await asked()).toBe(0)
    await tap(page, note)
  }
  await expect(page.getByTestId('session-done')).toContainText('Drills done.')
  await expect.poll(asked).toBe(1)
})

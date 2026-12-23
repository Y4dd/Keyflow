import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere, FIT_SIZES } from './fit.ts'

// Saving a lick from your own take (P6-T5): bars of a take, chosen on the roll or by the row's
// controls, become a lick in Licks, learned and rated in any key, kept over a reload, and deleted.
// Cutting and the stored row's checks are unit-tested (src/analysis/phrase.test.ts). Browsers are
// muted.

interface DevApi {
  inject(events: unknown[], start?: number): Promise<void>
  groove: { runOrigin(): number | null }
  dump(): Promise<{ licks: { id: string; name: string; notes: { semis: number }[] }[] }>
  items: { logs(id: string): Promise<{ rating: number }[]> }
}
type DevWindow = Window & { __keyflow?: DevApi }

// Pocket pickup's line in D minor over the electro-funk vamp (108 BPM, swing 0.15), played in the
// take's second bar: A C D, A C D, C A
const KEYS = [69, 72, 74, 69, 72, 74, 72, 69]
const STEPS = [0, 1, 2, 6, 7, 8, 12, 14]
const BPM = 108
const tick = (step: number) =>
  768 + Math.round(Math.floor(step / 2) * 96 + (step % 2 ? 96 * (0.5 + 0.15 / 6) : 0))
const ms = (t: number) => (t * 60_000) / (BPM * 192)
const at = (step: number, bar = 0) => ms(tick(step) + bar * 768)

const dump = (page: Page) => page.evaluate(() => (window as DevWindow).__keyflow!.dump())

// Pinned to the time CI failed on as 1px short; on Windows Firefox it is 0.00003px (selectClips).
const CREATED = new Date(2026, 11, 8, 2, 33).getTime() // "Dec 8, 02:33 AM", local time

async function seedTake(
  page: Page,
  more: { exercise?: string; tonic?: number; lengthMs?: number } = {},
) {
  const events = KEYS.flatMap((note, i) => [
    { kind: 'noteOn', note, velocity: 0.7, at: at(STEPS[i]!, 1) + 4 },
    { kind: 'noteOff', note, at: at(STEPS[i]! + 1, 1) - 30 },
  ])
  await page.evaluate(
    ({ events, createdAt, more }) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('keyflow')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const tx = req.result.transaction('takes', 'readwrite')
          tx.objectStore('takes').add({
            format: 1,
            createdAt,
            grooveId: 'electro-funk-vamp',
            tonic: 2,
            bpm: 108,
            scale: 'minor pentatonic',
            countIn: true,
            lengthMs: 4 * ((4 * 60_000) / 108),
            events,
            offsetMs: null,
            offsetLeadMs: null,
            leadMs: null,
            ...more,
          })
          tx.oncomplete = () => {
            req.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    { events, createdAt: CREATED, more },
  )
}

/** How many pixels the take's select is short of showing its longest label whole: its width beside a
 *  copy at its natural width, in the same place and font. Whole pixels, after a 0.01px allowance: on
 *  "Tue 02:33 AM" Windows Firefox put the copy 0.00003px wider than the select it matches, which
 *  rounded up to a 1px clip. */
const selectClips = (page: Page) =>
  page
    .getByTestId('takes')
    .locator('.take-pick select')
    .evaluate((s: HTMLSelectElement) => {
      const one = s.cloneNode(true) as HTMLSelectElement
      Object.assign(one.style, { position: 'absolute', maxWidth: 'none', visibility: 'hidden' })
      s.parentElement!.append(one)
      const short = Math.ceil(
        one.getBoundingClientRect().width - s.getBoundingClientRect().width - 0.01,
      )
      one.remove()
      return short
    })

test('the save row, then the saved line, is the one line under the roll, and the card fits', async ({
  page,
}) => {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  // the longest labels: an exercise's run, and ten minutes in C♯ minor
  await seedTake(page, { exercise: 'answer' })
  await seedTake(page, { tonic: 1, lengthMs: 600_000 })
  await seedTake(page) // no exercise, so it leads the list
  await page.reload()
  const takesCard = page.getByTestId('takes')
  const tip = takesCard.locator('.take-tip:not(.take-why)')
  await expect(tip).toBeVisible() // the run's one suggestion
  const roll = takesCard.locator('.roll-canvas')
  const before = (await roll.boundingBox())!.height

  await takesCard.getByRole('button', { name: 'Save as lick' }).click()
  await expect(tip).toBeHidden()
  expect((await roll.boundingBox())!.height, 'the roll keeps its size').toBe(before)
  await expectViewFitsEverywhere(page, 'with the save row open')
  for (const size of [...FIT_SIZES].reverse()) {
    await page.setViewportSize(size)
    expect(
      await selectClips(page),
      `the take's select clips its label at ${size.width}`,
    ).toBeLessThanOrEqual(0)
  }
  // the longest name, so the saved line wraps
  const name = 'W'.repeat(40)
  await takesCard.getByRole('textbox', { name: 'Name' }).fill(name)
  await takesCard.getByRole('button', { name: 'Save lick' }).click()
  const said = takesCard.locator('.lick-said')
  await expect(said).toHaveText(new RegExp(`^Saved “${name}”`))
  await expect(tip).toHaveCount(1) // the saved line, in the suggestion's place
  await expectViewFitsEverywhere(page, 'with the saved line')

  // Another take's showing, or the row opened again, ends the saved line; the suggestion returns.
  await takesCard.getByRole('button', { name: 'Save as lick' }).click()
  await expect(said).toHaveCount(0)
  await takesCard.getByRole('button', { name: 'Cancel' }).click()
  await expect(tip).toBeVisible()
  await expect(tip).not.toHaveClass(/lick-said/)
})

test('bars of a take become a lick, learned in another key, kept, then deleted', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await seedTake(page)
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)

  // Choose the bars: the row opens on bar 2; a press on the roll's first bar moves it there, and
  // the row's controls choose them by keyboard.
  const takesCard = page.getByTestId('takes')
  await takesCard.getByRole('button', { name: 'Save as lick' }).click()
  const row = takesCard.getByRole('form', { name: 'Save bars as a lick' })
  const from = row.getByRole('combobox', { name: 'From bar' })
  await expect(from).toHaveValue('1')
  const roll = takesCard.locator('.roll-canvas')
  const box = (await roll.boundingBox())!
  // the roll spans the take from its count-in; its first bar after that is the second quarter
  await page.mouse.click(box.x + 34 + (box.width - 34) * 0.375, box.y + box.height / 2)
  await expect(from).toHaveValue('0')
  await expectViewFitsEverywhere(page, 'with the save row open')
  // a length chosen first stays when the bar changes
  await row.getByRole('radio', { name: '2 bars' }).check()
  await from.selectOption({ label: '2' }) // bars are numbered from 1
  await expect(row.getByRole('radio', { name: '2 bars' })).toBeChecked()
  await row.getByRole('radio', { name: '1 bar' }).check()
  await row.getByRole('textbox', { name: 'Name' }).fill('  Pickup\nof mine ')
  await row.getByRole('button', { name: 'Save lick' }).click()
  await expect(takesCard.locator('.lick-said')).toHaveText(
    'Saved “Pickup of mine”: learn it in Licks, in any key, over Electro-funk vamp and Neo-soul drift.',
  )
  await expect(row).toHaveCount(0)
  const [mine] = (await dump(page)).licks
  expect(mine!.name).toBe('Pickup of mine')
  expect(mine!.notes.map((n) => n.semis)).toEqual([7, 10, 12, 7, 10, 12, 10, 7])

  // Licks opens on it, in another key: E minor.
  await page.getByTestId('groove').getByRole('combobox', { name: /^Key/ }).selectOption({
    label: 'E minor',
  })
  await page.getByRole('radio', { name: 'Licks' }).check()
  const panel = page.getByTestId('licks')
  const picker = panel.getByRole('combobox', { name: 'Lick' })
  await expect(picker).toHaveValue(mine!.id)
  await expect(picker.locator('optgroup[label="Yours"] option')).toHaveText(['Pickup of mine'])
  await expect(panel).toContainText('Yours, from a take.')
  await expect(panel.getByRole('radio', { name: 'Listen' })).toBeChecked()

  // From memory in E, played clean: rated on its E item.
  await panel.locator('.lick-about').click() // starts sound, as any press does
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await panel.getByRole('radio', { name: 'From memory' }).check()
  await panel.getByRole('button', { name: /^Play from memory/ }).click()
  const origin = await page
    .waitForFunction(() => (window as DevWindow).__keyflow!.groove.runOrigin())
    .then((h) => h.jsonValue())
  const events = KEYS.flatMap((note, i) => [
    { kind: 'noteOn', note: note + 2, velocity: 0.7, at: at(STEPS[i]!) + 5 },
    { kind: 'noteOff', note: note + 2, at: at(STEPS[i]!) + 90 },
  ])
  await page.evaluate(
    ([events, origin]) => void (window as DevWindow).__keyflow!.inject(events, origin),
    [events, origin!] as const,
  )
  // the pass ends (count-in and its bar), then it's graded and saved
  await expect(panel.getByTestId('lick-line')).toHaveText(/^Clean\./, { timeout: 15_000 })
  const item = `lick:${mine!.id}:E`
  await expect
    .poll(() => page.evaluate((id) => (window as DevWindow).__keyflow!.items.logs(id), item))
    .toHaveLength(1)

  // Kept over a reload; then deleted, after a question.
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.getByRole('radio', { name: 'Licks' }).check()
  await picker.selectOption({ label: 'Pickup of mine' })
  await panel.locator('.lick-about').click() // starts sound: the step is yellow
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const yellow = panel.locator('.lick-actions .primary')
  await expect(yellow).toHaveCount(1)
  await panel.getByRole('button', { name: 'Delete this lick' }).click()
  // the question is the next step: no yellow, and Enter is Keep, not a pass
  await expect(yellow).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Keep' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel.getByRole('button', { name: 'Keep' })).toBeHidden()
  await expect(yellow).toHaveCount(1)
  await expect(panel.getByRole('button', { name: 'Stop' })).toBeHidden()
  await panel.getByRole('button', { name: 'Delete this lick' }).click()
  await panel.getByRole('button', { name: 'Delete lick' }).click()
  await expect(picker).toHaveValue('pocket-pickup')
  await expect(picker.locator('optgroup')).toHaveCount(0)
  expect((await dump(page)).licks).toEqual([])
})

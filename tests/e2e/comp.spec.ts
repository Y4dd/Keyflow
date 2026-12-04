import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

// Comp's chord-along view (P3-T1). The lane's arithmetic and the voicings are unit-tested
// (src/grooves/lane.ts, src/music/voicing.ts); here: the view names the chord, the next and the
// beats to go in time with a playing groove, the lane scrolls, and the keyboard's suggested
// voicing follows the chord and fades with Help on the keys. Browsers are muted.

type DevWindow = Window & { __keyflow?: { groove: { heldCount(): number } } }

async function open(page: Page) {
  await page.goto('/#/comp')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const card = (page: Page) => page.getByTestId('groove')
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
  await expect(page.getByTestId('jam-line')).toHaveText(
    'Start audio, then press Play and comp the chords.',
  )
  // The electro-funk vamp in D minor: Dm7 for two bars, then G7.
  await expect(page.getByTestId('along-now')).toHaveText('Dm7')
  await expect(page.getByTestId('along-rn')).toHaveText('i7')
  await expect(page.getByTestId('along-next')).toHaveText('G7')
  await expect(page.getByTestId('along-beats')).toHaveText('in 8 beats')

  // Four voices of Dm7 at full help; its 3rd and 7th (F and C) at Chord tones only; none at Off.
  const notes = async () =>
    ((await ghost(page).getAttribute('data-ghost')) ?? '').split(' ').filter(Boolean).map(Number)
  await expect.poll(async () => (await notes()).length).toBe(4)
  expect(new Set((await notes()).map((n) => n % 12))).toEqual(new Set([2, 5, 9, 0]))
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

import { expect, type Page } from '@playwright/test'

// The view does not scroll (P2-T24, DESIGN.md Layout): at 1280×720 and 1536×730 it fits the room
// the top bar and the dock leave, with the keyboard at its one height, 220px (P2-T38, review D5).

/** 1280×720, and 1536×730 standing in for the user's 1080p laptop at 125%. */
export const FIT_SIZES = [
  { width: 1280, height: 720 },
  { width: 1536, height: 730 },
] as const

/** Waits for the bundled text face (P2-T42), failing if it never loads, so a fit is measured in
 *  the font every system shows, not in a fallback. */
export async function expectTextFont(page: Page) {
  const faces = await page.evaluate(() =>
    document.fonts.load('16px "Source Sans 3"').then((loaded) => loaded.length),
  )
  expect(faces, 'the bundled text font loads').toBeGreaterThan(0)
}

/** Fails, naming the overflow, if the view scrolls or a card's content runs past its edge, which
 *  a card of fixed height does without scrolling the view (P6-T10). */
export async function expectViewFits(page: Page, what = '') {
  await expectTextFont(page)
  const over = await page.locator('main.view').evaluate((v) => v.scrollHeight - v.clientHeight)
  expect(over, `the view overflows by ${over}px ${what}`).toBeLessThanOrEqual(0)
  const spills = await page
    .locator('main.view .card')
    .evaluateAll((cards) =>
      cards
        .map(
          (c) =>
            `${c.getAttribute('aria-label') ?? c.className} by ${c.scrollHeight - c.clientHeight}px`,
        )
        .filter((_, i) => cards[i]!.scrollHeight > cards[i]!.clientHeight),
    )
  expect(spills, `a card overflows ${what}`).toEqual([])
}

/** expectViewFits at both sizes; ends at 1280×720. */
export async function expectViewFitsEverywhere(page: Page, what = '') {
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    await expectViewFits(page, `at ${size.width}×${size.height} ${what}`)
  }
  await page.setViewportSize(FIT_SIZES[0])
}

/** Fails, naming the knob, if a slider's value text sits nearer the next knob's label than its
 *  own slider in a row of knobs (P6-T8 audit). Measures the text itself, not its grid cell. */
export async function expectValuesBesideSliders(page: Page, what = '') {
  const far = await page.locator('main.view .knobs').evaluateAll((rows) =>
    rows.flatMap((row) => {
      const knobs = [...row.querySelectorAll('.knob')]
      return knobs.flatMap((knob, i) => {
        const slider = knob.querySelector('input[type=range]')
        const value = knob.querySelector('output')
        if (!slider || !value?.firstChild) return []
        const text = document.createRange()
        text.selectNodeContents(value)
        const t = text.getBoundingClientRect()
        const own = t.left - slider.getBoundingClientRect().right
        const label = knobs[i + 1]?.querySelector('span')?.getBoundingClientRect()
        // the next knob counts only on this row
        const next =
          label && Math.abs(label.top - t.top) < t.height ? label.left - t.right : Infinity
        return own < next && own < 24 ? [] : [`${knob.textContent} (${own}px off its slider)`]
      })
    }),
  )
  expect(far, `a value sits far from its slider ${what}`).toEqual([])
}

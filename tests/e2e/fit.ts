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

/** Fails, naming the overflow, if the view scrolls. */
export async function expectViewFits(page: Page, what = '') {
  await expectTextFont(page)
  const over = await page.locator('main.view').evaluate((v) => v.scrollHeight - v.clientHeight)
  expect(over, `the view overflows by ${over}px ${what}`).toBeLessThanOrEqual(0)
}

/** expectViewFits at both sizes; ends at 1280×720. */
export async function expectViewFitsEverywhere(page: Page, what = '') {
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    await expectViewFits(page, `at ${size.width}×${size.height} ${what}`)
  }
  await page.setViewportSize(FIT_SIZES[0])
}

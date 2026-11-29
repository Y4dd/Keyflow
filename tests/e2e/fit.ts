import { expect, type Page } from '@playwright/test'

// The view does not scroll (P2-T24, DESIGN.md Layout): at 1280×720 and 1536×730 it fits the room
// the top bar and the dock leave, at each keyboard height the taste round offers.

/** 1280×720, and 1536×730 standing in for the user's 1080p laptop at 125%. */
export const FIT_SIZES = [
  { width: 1280, height: 720 },
  { width: 1536, height: 730 },
] as const

/** The taste round's keyboard heights (P2-T24); a fit must hold at the tallest. */
export const KEYS_HEIGHTS = [200, 220, 240] as const

/** Sets the keyboard's height as the taste chips do, and waits for the layout to take it. */
export async function setKeysHeight(page: Page, px: number) {
  await page.evaluate((px) => {
    document.documentElement.style.setProperty('--keys-height', `${px}px`)
  }, px)
  await expect(page.locator('canvas.piano-canvas')).toHaveCSS('height', `${px}px`)
}

/** Fails, naming the overflow, if the view scrolls. */
export async function expectViewFits(page: Page, what = '') {
  const over = await page.locator('main.view').evaluate((v) => v.scrollHeight - v.clientHeight)
  expect(over, `the view overflows by ${over}px ${what}`).toBeLessThanOrEqual(0)
}

/** expectViewFits at both sizes and every keyboard height; ends at 1280×720 and 220px. */
export async function expectViewFitsEverywhere(page: Page, what = '') {
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    for (const h of KEYS_HEIGHTS) {
      await setKeysHeight(page, h)
      await expectViewFits(page, `at ${size.width}×${size.height}, ${h}px keys ${what}`)
    }
  }
  await page.setViewportSize(FIT_SIZES[0])
  await setKeysHeight(page, 220)
}

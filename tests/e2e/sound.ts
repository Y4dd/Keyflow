import type { Page } from '@playwright/test'

/**
 * A zone's sounds, in the dock's drawer (Setup has no sound crate since P2-T27): opens the drawer
 * from its pill unless it's already open. A press outside the dock closes it, and it holds one
 * zone at a time. The pill is a click on the page, so it also starts sound.
 */
export async function sound(page: Page, title: 'Main sound' | 'Left sound') {
  const drawer = page.getByRole('region', { name: title })
  if (!(await drawer.isVisible()))
    await page
      .locator('.zone-button')
      .filter({ hasText: title === 'Main sound' ? 'Main:' : 'Left:' })
      .click()
  return drawer
}

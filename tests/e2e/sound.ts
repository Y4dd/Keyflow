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

/** The split's checkbox, in the top row of a zone's drawer (P2-T38); opens the Main drawer. */
export async function splitBox(page: Page) {
  const drawer = page.getByRole('region', { name: /^(Main|Left) sound$/ })
  return ((await drawer.isVisible()) ? drawer : await sound(page, 'Main sound')).getByRole(
    'checkbox',
    { name: /^Split/ },
  )
}

/** The pedal's drawer (P2-T38), opened from the readout's Pedal pill unless it's already open. */
export async function pedalDrawer(page: Page) {
  const drawer = page.getByRole('region', { name: 'Pedal', exact: true })
  if (!(await drawer.isVisible())) await page.locator('.pedal-button').click()
  return drawer
}

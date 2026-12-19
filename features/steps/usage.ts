import type { DataTable } from 'playwright-bdd'
import { Then, When, expect } from './world'

When('I open the usage page', async ({ world }) => {
  await world.page.goto('/platform/usage')
})

When('I open the usage page of club {string}', async ({ world }, club: string) => {
  await world.page.goto(`/platform/usage?club=${world.club(club).id}`)
})

When('I show only the page views of {string}', async ({ world }, alias: string) => {
  const email = world.email(alias)
  await world.page.getByTestId('usage-view').getByRole('link', { name: email, exact: true }).first().click()
  await expect(world.page.getByTestId('usage-filter')).toContainText(email)
})

Then('the page log shows:', async ({ world }, table: DataTable) => {
  const rows = world.page.getByTestId('usage-view')
  const expected = table.hashes()
  await expect(rows).toHaveCount(expected.length)
  for (const [i, row] of expected.entries()) {
    await expect(rows.nth(i)).toContainText(world.email(row.account))
    await expect(rows.nth(i)).toContainText(row.page)
  }
})

Then('the club {string} shows {string}', async ({ world }, club: string, text: string) => {
  await expect(world.page.locator(`[data-club="${world.club(club).id}"]`)).toContainText(text)
})

Then('the page fits 360 pixels wide without sideways scrolling', async ({ world }) => {
  const width = await world.page.evaluate(() => document.documentElement.scrollWidth)
  expect(width).toBeLessThanOrEqual(360)
})

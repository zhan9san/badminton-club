import type { DataTable } from 'playwright-bdd'
import { Then, When, expect } from './world'

When('I open the usage page', async ({ world }) => {
  await world.page.goto('/platform/usage')
})

When('I open the users page', async ({ world }) => {
  await world.page.goto('/platform/users')
})

// The site has everyone's accounts from every scenario, so each looks up its own people.
When('I search the users for {string}', async ({ world }, alias: string) => {
  await world.page.getByLabel('Search name or email').fill(world.email(alias))
  await world.page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(world.page).toHaveURL(/[?&]q=/)
})

Then('the only user shown is {string} with {string}', async ({ world }, alias: string, text: string) => {
  const rows = world.page.getByTestId('user')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText(world.email(alias))
  await expect(rows).toContainText(text)
})

When('I open the people of club {string}', async ({ world }, club: string) => {
  const id = world.club(club).id
  await world.page.locator(`[data-testid="platform-club"][href$="club=${id}"]`).click()
  await expect(world.page).toHaveURL(new RegExp(`/platform/users\\?club=${id}$`))
})

Then('the users shown are {string}', async ({ world }, list: string) => {
  const aliases = list.split(',').map((alias) => alias.trim())
  const rows = world.page.getByTestId('user')
  await expect(rows).toHaveCount(aliases.length)
  for (const alias of aliases) await expect(rows.filter({ hasText: world.email(alias) })).toHaveCount(1)
})

When('I open the page views of the user {string}', async ({ world }, alias: string) => {
  await world.page.getByTestId('user').filter({ hasText: world.email(alias) }).getByRole('link').click()
  await expect(world.page.getByTestId('usage-filter')).toContainText(world.email(alias))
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

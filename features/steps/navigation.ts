import { Then, When, expect, type World } from './world'

function clubList(world: World) {
  return world.page.locator('details').filter({ has: world.page.getByLabel('Switch club', { exact: true }) })
}

function tabBar(world: World) {
  return world.page.getByTestId('tab-bar')
}

When('I open the club list', async ({ world }) => {
  await world.page.getByLabel('Switch club', { exact: true }).click()
})

When('I tap outside the club list', async ({ world }) => {
  // In the middle of the screen, below the list and above the tab bar.
  await world.page.mouse.click(180, 600)
})

When('I press Escape', async ({ world }) => {
  await world.page.keyboard.press('Escape')
})

Then(/^the club list is (open|closed)$/, async ({ world }, state: string) => {
  const details = clubList(world)
  if (state === 'open') await expect(details).toHaveAttribute('open', '')
  else await expect(details).not.toHaveAttribute('open')
})

When('I tap {string} in the tab bar', async ({ world }, name: string) => {
  await tabBar(world).getByRole('link', { name, exact: true }).click()
  await expect(tabBar(world).getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page')
})

Then('{string} is marked in the tab bar', async ({ world }, name: string) => {
  await expect(tabBar(world).getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(tabBar(world).locator('[aria-current="page"]')).toHaveCount(1)
})

Then('there is no tab bar', async ({ world }) => {
  await expect(tabBar(world)).toHaveCount(0)
})

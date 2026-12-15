import { Then, When, expect, type World } from './world'

const LABELS = { menu: 'Menu', 'club list': 'Switch club' } as const
type Which = keyof typeof LABELS

function list(world: World, which: Which) {
  return world.page.locator('details').filter({ has: world.page.getByLabel(LABELS[which], { exact: true }) })
}

When(/^I open the (menu|club list)$/, async ({ world }, which: Which) => {
  await world.page.getByLabel(LABELS[which], { exact: true }).click()
})

When('I tap outside the menus', async ({ world }) => {
  // Near the bottom of the screen, below both lists.
  await world.page.mouse.click(180, 720)
})

When('I press Escape', async ({ world }) => {
  await world.page.keyboard.press('Escape')
})

Then(/^the (menu|club list) is (open|closed)$/, async ({ world }, which: Which, state: string) => {
  const details = list(world, which)
  if (state === 'open') await expect(details).toHaveAttribute('open', '')
  else await expect(details).not.toHaveAttribute('open')
})

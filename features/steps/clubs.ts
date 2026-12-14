import { all, get } from '../../src/lib/server/db'
import { addPlayer, requestToJoin, setAdmin, setPlayerActive } from '../../src/lib/server/clubs'
import { Given, Then, When, expect, submit } from './world'

function names(list: string): string[] {
  return list
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean)
}

Given('a club {string} with admin {string}', async ({ world }, club: string, admin: string) => {
  world.createClub(club, admin)
})

Given('{string} has created {int} clubs', async ({ world }, admin: string, count: number) => {
  for (let i = 1; i <= count; i++) world.createClub(`Club ${i}`, admin)
})

Given('the club {string} has players {string}', async ({ world }, club: string, list: string) => {
  const ctx = world.ctx()
  for (const name of names(list)) addPlayer(ctx, world.adminOf(club), world.club(club).id, { name })
})

Given('{string} is a member of club {string}', async ({ world }, alias: string, club: string) => {
  world.makeMember(alias, club)
})

Given('{string} is an admin of club {string}', async ({ world }, alias: string, club: string) => {
  world.makeMember(alias, club)
  setAdmin(world.ctx(), world.adminOf(club), world.playerId(club, alias), true)
})

Given(
  '{string} has requested to join club {string} as {string}',
  async ({ world }, alias: string, club: string, name: string) => {
    requestToJoin(world.ctx(), world.account(alias).id, world.club(club).join_code, name)
  },
)

Given('the player {string} of club {string} is deactivated', async ({ world }, name: string, club: string) => {
  setPlayerActive(world.ctx(), world.adminOf(club), world.playerId(club, name), false)
})

When('I add the player {string} to club {string}', async ({ world }, name: string, club: string) => {
  const page = world.page
  await page.goto(`/c/${world.club(club).id}/members`)
  await page.getByLabel('Name', { exact: true }).fill(name)
  await submit(page, () => page.getByRole('button', { name: 'Add player', exact: true }).click())
  await expect(page.getByText(`${name} was added.`)).toBeVisible()
})

When('I open the player {string} of club {string}', async ({ world }, name: string, club: string) => {
  await world.page.goto(`/c/${world.club(club).id}/members/${world.playerId(club, name)}`)
})

When('I open the inactive player {string} of club {string}', async ({ world }, name: string, club: string) => {
  await world.page.goto(`/c/${world.club(club).id}/members/${world.playerId(club, name, { active: false })}`)
})

When('I choose to merge into {string}', async ({ world }, target: string) => {
  const page = world.page
  await page.getByLabel(/^Merge ".+" into:$/).selectOption({ label: target })
  await page.getByRole('button', { name: 'Review merge' }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
})

Then('the players list shows {string} as {string}', async ({ world }, name: string, status: string) => {
  const row = world.page.getByTestId('player-row').filter({ has: world.page.getByText(name, { exact: true }) })
  await expect(row.first()).toContainText(status)
})

Then('the player tags show {string}', async ({ world }, tag: string) => {
  await expect(world.page.getByTestId('player-tags')).toContainText(tag)
})

Then('the player tags do not show {string}', async ({ world }, tag: string) => {
  await expect(world.page.getByTestId('player-tags')).not.toContainText(tag)
})

Then(/^club "([^"]+)" has (\d+) players? named "([^"]+)"$/, async ({ world }, club: string, count: string, name: string) => {
  const rows = all(world.ctx().db, 'SELECT id FROM players WHERE club_id = ? AND display_name = ?', world.club(club).id, name)
  expect(rows).toHaveLength(Number(count))
})

Then('club {string} has the player {string} without an account', async ({ world }, club: string, name: string) => {
  const row = get<{ account_id: string | null }>(
    world.ctx().db,
    'SELECT account_id FROM players WHERE club_id = ? AND display_name = ?',
    world.club(club).id,
    name,
  )
  expect(row).toBeDefined()
  expect(row!.account_id).toBeNull()
})

Then(/^club "([^"]+)" has (\d+) sessions?$/, async ({ world }, club: string, count: string) => {
  const rows = all(world.ctx().db, 'SELECT id FROM sessions WHERE club_id = ?', world.club(club).id)
  expect(rows).toHaveLength(Number(count))
})


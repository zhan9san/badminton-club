import { addDays, defaultDeadline } from '../../src/lib/domain/signups'
import { get } from '../../src/lib/server/db'
import { addToSignup, createSignup } from '../../src/lib/server/signups'
import { Given, Then, When, expect, type World } from './world'

const names = (list: string) =>
  list
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean)

// The only club of the scenario, for dates in its time zone.
function onlyClub(world: World): string {
  return [...world.clubs.keys()][0]
}

function dateIn(world: World, days: number): string {
  return addDays(world.today(onlyClub(world)), days)
}

function signupDate(world: World, name: string): string {
  return get<{ date: string }>(world.ctx().db, 'SELECT date FROM signups WHERE id = ?', world.signup(name).id)!.date
}

Given(
  /^club "([^"]+)" has a sign-up "([^"]+)" (?:today|in (\d+) days?) from (\d\d:\d\d) to (\d\d:\d\d)(?: at "([^"]+)")? with (\d+) spots$/,
  async ({ world }, club: string, name: string, days: string | undefined, start: string, end: string, venue: string | undefined, spots: string) => {
    const date = addDays(world.today(club), Number(days ?? 0))
    const id = createSignup(world.ctx(), world.adminOf(club), world.club(club).id, {
      date,
      start,
      end,
      venue: venue ?? '',
      spots: Number(spots),
      deadline: defaultDeadline(date, start),
    })
    world.signups.set(name, { id, clubId: world.club(club).id })
  },
)

Given('the players {string} signed up for {string}', async ({ world }, list: string, name: string) => {
  const signup = world.signup(name)
  const club = [...world.clubs.entries()].find(([, c]) => c.id === signup.clubId)![0]
  for (const player of names(list)) {
    addToSignup(world.ctx(), world.adminOf(club), signup.id, world.playerId(club, player))
  }
})

// Clubs in the tests are in Asia/Shanghai, 8 hours ahead of UTC all year.
Given('the time is {string} on the day of sign-up {string}', async ({ world }, time: string, name: string) => {
  const at = Date.parse(`${signupDate(world, name)}T${time}:00+08:00`)
  await world.setClock(at - Date.now())
})

When('I open the sign-up {string}', async ({ world }, name: string) => {
  const signup = world.signup(name)
  await world.page.goto(`/c/${signup.clubId}/signups/${signup.id}`)
})

When('I open the shared link of sign-up {string}', async ({ world }, name: string) => {
  await world.page.goto(`/s/${world.signup(name).id}`)
})

When('I choose {string} in {string}', async ({ world }, option: string, label: string) => {
  await world.page.getByLabel(label, { exact: true }).selectOption({ label: option })
})

When('I fill {string} with the date in {int} days', async ({ world }, label: string, days: number) => {
  await world.page.getByLabel(label, { exact: true }).fill(dateIn(world, days))
})

When('I remember the sign-up I am on as {string}', async ({ world }, name: string) => {
  const match = world.page.url().match(/\/c\/([^/]+)\/signups\/([^/?#]+)/)
  expect(match, 'on a sign-up page').toBeTruthy()
  world.signups.set(name, { id: match![2], clubId: match![1] })
})

Then('the {string} field is {string}', async ({ world }, label: string, value: string) => {
  await expect(world.page.getByLabel(label, { exact: true })).toHaveValue(value)
})

Then('the {string} field is the date in {int} days', async ({ world }, label: string, days: number) => {
  await expect(world.page.getByLabel(label, { exact: true })).toHaveValue(dateIn(world, days))
})

Then('the {string} field is the date in {int} days at {string}', async ({ world }, label: string, days: number, time: string) => {
  await expect(world.page.getByLabel(label, { exact: true })).toHaveValue(`${dateIn(world, days)}T${time}`)
})

Then('the {string} field is the date of sign-up {string}', async ({ world }, label: string, name: string) => {
  await expect(world.page.getByLabel(label, { exact: true })).toHaveValue(signupDate(world, name))
})

Then('I see the date in {int} days', async ({ world }, days: number) => {
  await expect(world.page.getByText(dateIn(world, days)).first()).toBeVisible()
})

Then('the sign-up list is {string}', async ({ world }, list: string) => {
  const expected = names(list).map((name, i) => `${i + 1}. ${name}`)
  await expect(world.page.getByTestId('signup-list').getByTestId('signup-name')).toHaveText(expected)
})

Then('the waiting list is {string}', async ({ world }, list: string) => {
  const expected = names(list).map((name, i) => `${i + 1}. ${name}`)
  await expect(world.page.getByTestId('signup-waiting').getByTestId('signup-name')).toHaveText(expected)
})

Then('there is no waiting list', async ({ world }) => {
  await expect(world.page.getByTestId('signup-waiting')).toHaveCount(0)
})

Then('the copied text lists {string} and links to sign-up {string}', async ({ world }, list: string, name: string) => {
  const text = await world.page.evaluate(() => navigator.clipboard.readText())
  const entries = names(list)
  expect(text).toContain(entries.map((entry, i) => `${i + 1}. ${entry}`).join('\n'))
  expect(text).toContain(`/s/${world.signup(name).id}`)
  expect(text).toContain(signupDate(world, name))
})

When('the browser may use the clipboard', async ({ world }) => {
  await world.page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: world.baseURL })
})

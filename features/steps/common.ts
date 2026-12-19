import { DataTable } from 'playwright-bdd'
import { get } from '../../src/lib/server/db'
import { Given, Then, When, clickable, expect, meLink, submit } from './world'

// ---------- Moving around ----------

When('I open the home page', async ({ world }) => {
  await world.page.goto('/')
})

When('I open the login page', async ({ world }) => {
  await world.page.goto('/login')
})

When('I open the home page of club {string}', async ({ world }, club: string) => {
  await world.page.goto(`/c/${world.club(club).id}`)
})

When(/^I open the (members|settings|sessions|sign-ups) page of club "([^"]+)"$/, async ({ world }, page: string, club: string) => {
  await world.page.goto(`/c/${world.club(club).id}/${page.replace('-', '')}`)
})

When('I open the new session page of club {string}', async ({ world }, club: string) => {
  await world.page.goto(`/c/${world.club(club).id}/sessions/new`)
})

When('I open My Matches of club {string}', async ({ world }, club: string) => {
  await world.page.goto(`/c/${world.club(club).id}/matches`)
})

When('I open My History of club {string}', async ({ world }, club: string) => {
  await world.page.goto(`/c/${world.club(club).id}/history`)
})

When('I open the session {string}', async ({ world }, title: string) => {
  const session = world.session(title)
  await world.page.goto(`/c/${session.clubId}/sessions/${session.id}`)
})

When('I open the session {string} through club {string}', async ({ world }, title: string, club: string) => {
  await world.page.goto(`/c/${world.club(club).id}/sessions/${world.session(title).id}`)
})

When('I open my account page', async ({ world }) => {
  await world.page.goto('/account')
})

When('I open the platform page', async ({ world }) => {
  await world.page.goto('/platform')
})

When('I open the create club page', async ({ world }) => {
  await world.page.goto('/clubs/new')
})

When('I open the join link of club {string}', async ({ world }, club: string) => {
  await world.page.goto(`/j/${world.club(club).join_code}`)
})

Given('I remember the join link of club {string}', async ({ world }, club: string) => {
  world.remembered.joinLink = `/j/${world.club(club).join_code}`
})

When('I open the remembered join link', async ({ world }) => {
  await world.page.goto(world.remembered.joinLink)
})

When('I switch to the club {string}', async ({ world }, club: string) => {
  await world.page.getByLabel('Switch club').click()
  await world.page.getByRole('link', { name: club, exact: true }).click()
  await expect(world.page).toHaveURL(new RegExp(`/c/${world.club(club).id}$`))
})

// ---------- Using the page ----------

When('I click {string}', async ({ world }, name: string) => {
  const target = clickable(world.page, name)
  await expect(target).toBeVisible()
  // A submit button sends the form, unless its form first asks "are you sure?".
  const sends = await target.evaluate((el) => {
    if (el.getAttribute('type') !== 'submit') return false
    const form = el.closest('form')
    return !form?.hasAttribute('data-confirm') || !!el.closest('[role="alertdialog"]')
  })
  if (sends && !world.offline) await submit(world.page, () => target.click())
  else await target.click()
})

When('the connection drops', async ({ world }) => {
  world.offline = true
  await world.page.context().setOffline(true)
})

When('the connection comes back', async ({ world }) => {
  world.offline = false
  await world.page.context().setOffline(false)
})

When('I confirm', async ({ world }) => {
  const dialog = world.page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await submit(world.page, () => dialog.getByRole('button').last().click())
})

When('I fill {string} with {string}', async ({ world }, label: string, value: string) => {
  await world.page.getByLabel(label, { exact: true }).fill(value)
})

When('I fill {string} with the email of {string}', async ({ world }, label: string, alias: string) => {
  await world.page.getByLabel(label, { exact: true }).fill(world.email(alias))
})

Then('I see {string}', async ({ world }, text: string) => {
  await expect(world.page.getByText(text, { exact: false }).first()).toBeVisible()
})

Then('I do not see {string}', async ({ world }, text: string) => {
  await expect(world.page.getByText(text, { exact: false })).toHaveCount(0)
})

Then('I do not see a {string} button', async ({ world }, name: string) => {
  await expect(world.page.getByRole('button', { name, exact: true })).toHaveCount(0)
})

Then('the {string} button is disabled', async ({ world }, name: string) => {
  await expect(world.page.getByRole('button', { name, exact: true })).toBeDisabled()
})

Then('I see the error {string}', async ({ world }, text: string) => {
  await expect(world.page.locator('main').getByRole('alert').filter({ hasText: text }).first()).toBeVisible()
})

Then('I see the login page', async ({ world }) => {
  await expect(world.page).toHaveURL(/\/login/)
})

Then('I am logged in', async ({ world }) => {
  await expect(meLink(world.page)).toBeVisible()
  await expect(world.page).not.toHaveURL(/\/login/)
})

Then('I am on the home page of {string}', async ({ world }, club: string) => {
  await expect(world.page).toHaveURL(new RegExp(`/c/${world.club(club).id}$`))
  await expect(world.page.locator('header')).toContainText(club)
})

Then('the page shows no email addresses', async ({ world }) => {
  await expect(world.page.locator('main')).not.toContainText('@')
})

Then('I see the email of {string}', async ({ world }, alias: string) => {
  await expect(world.page.getByText(world.email(alias)).first()).toBeVisible()
})

// ---------- Time ----------

When(/^(\d+) (seconds?|minutes?|hours?|days?) pass(?:es)?$/, async ({ world }, amount: string, unit: string) => {
  const ms = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit[0] as 's' | 'm' | 'h' | 'd']
  await world.setClock(world.offset + Number(amount) * ms)
})

// ---------- Phone screens ----------

Then(
  'these pages fit 360 pixels wide without sideways scrolling:',
  async ({ world }, table: DataTable) => {
    const club = world.club('Wed')
    const session = [...world.sessions.values()][0]
    const signup = [...world.signups.values()][0]
    const paths: Record<string, string> = {
      home: `/c/${club.id}`,
      'my matches': `/c/${club.id}/matches`,
      'my history': `/c/${club.id}/history`,
      sessions: `/c/${club.id}/sessions`,
      session: `/c/${club.id}/sessions/${session.id}`,
      'new session': `/c/${club.id}/sessions/new`,
      'sign-ups': `/c/${club.id}/signups`,
      'sign-up': `/c/${club.id}/signups/${signup?.id}`,
      'new sign-up': `/c/${club.id}/signups/new`,
      members: `/c/${club.id}/members`,
      settings: `/c/${club.id}/settings`,
      me: `/c/${club.id}/me`,
      account: '/account',
    }
    for (const { page } of table.hashes()) {
      await world.page.goto(paths[page])
      const width = await world.page.evaluate(() => document.documentElement.scrollWidth)
      expect(width, `${page} is ${width}px wide`).toBeLessThanOrEqual(360)
    }
  },
)

Then('{string} has the language {string}', async ({ world }, alias: string, lang: string) => {
  await expect
    .poll(() => get<{ language: string }>(world.ctx().db, 'SELECT language FROM accounts WHERE email = ?', world.email(alias))?.language)
    .toBe(lang)
})

Then('the latest email to {string} contains {string}', async ({ world }, alias: string, text: string) => {
  const mail = world.latestEmail(alias)
  expect(`${mail?.subject}\n${mail?.body}`).toContain(text)
})

// ---------- Tabs ----------

function tab(world: { page: import('@playwright/test').Page }, name: string) {
  return world.page.getByTestId('tabs').getByRole('link', { name: new RegExp(`^${name}\\b`) })
}

When('I open the {string} tab', async ({ world }, name: string) => {
  await tab(world, name).click()
  await expect(tab(world, name)).toHaveAttribute('aria-current', 'page')
})

Then('the {string} tab is open', async ({ world }, name: string) => {
  await expect(tab(world, name)).toHaveAttribute('aria-current', 'page')
})

Then('there are no tabs', async ({ world }) => {
  await expect(world.page.getByTestId('tabs')).toHaveCount(0)
})

import { requestCode } from '../../src/lib/server/auth'
import { Given, Then, When, clickable, expect, meLink, submit } from './world'

async function requestLoginCode(world: import('./world').World, alias: string) {
  const page = world.page
  await page.goto('/login')
  await page.getByLabel(/^(Email|邮箱)$/).fill(world.email(alias))
  await submit(page, () => page.getByRole('button', { name: /^(Send code|发送验证码)$/ }).click())
  await expect(page.locator('main').getByRole('alert').or(page.getByText(/We sent a 6-digit code|我们已向/)).first()).toBeVisible()
}

async function enterCode(world: import('./world').World, code: string) {
  const page = world.page
  await page.getByLabel(/^(6-digit code|6 位验证码)$/).fill(code)
  await submit(page, () => page.getByRole('button', { name: /^(Log in|登录)$/ }).click())
}

function wrongCode(code: string): string {
  return String((Number(code) + 1) % 1_000_000).padStart(6, '0')
}

Given('an account {string}', async ({ world }, alias: string) => {
  world.account(alias)
})

Given('an account {string} with the password {string}', async ({ world }, alias: string, password: string) => {
  world.account(alias, { password })
})

Given('an account {string} with the language {string}', async ({ world }, alias: string, lang: string) => {
  world.account(alias, { lang: lang as 'zh' | 'en' })
})

Given('I am logged in as {string}', async ({ world }, alias: string) => {
  await world.loginContext(world.page.context(), alias)
})

Given('I am logged in as the platform owner', async ({ world }) => {
  await world.loginContext(world.page.context(), 'the platform owner')
})

Given('{string} is also logged in on another browser', async ({ world }, alias: string) => {
  const page = await world.otherPage(alias)
  await page.goto('/account')
  await expect(meLink(page)).toBeVisible()
})

Then('the other browser of {string} is signed out', async ({ world }, alias: string) => {
  const page = await world.otherPage(alias)
  await page.goto('/account')
  await expect(page).toHaveURL(/\/login/)
})

When('I request a login code for {string}', async ({ world }, alias: string) => {
  await requestLoginCode(world, alias)
})

Then('{string} receives a login code by email', async ({ world }, alias: string) => {
  expect(world.codeFor(alias)).toMatch(/^\d{6}$/)
})

Then('{string} receives an email change code', async ({ world }, alias: string) => {
  expect(world.latestEmail(alias)?.subject).toContain('Confirm your new email')
})

When('I enter the code sent to {string}', async ({ world }, alias: string) => {
  await enterCode(world, world.codeFor(alias))
})

When('I fill {string} with the code sent to {string}', async ({ world }, label: string, alias: string) => {
  await world.page.getByLabel(label, { exact: true }).fill(world.codeFor(alias))
})

When('I remember the code sent to {string}', async ({ world }, alias: string) => {
  world.remembered.code = world.codeFor(alias)
})

When('I enter the remembered code', async ({ world }) => {
  await enterCode(world, world.remembered.code)
})

When('I enter a wrong code', async ({ world }) => {
  await enterCode(world, wrongCode(currentCode(world)))
})

When('I enter a wrong code {int} times', async ({ world }, times: number) => {
  const wrong = wrongCode(currentCode(world))
  for (let i = 0; i < times; i++) await enterCode(world, wrong)
})

// The code sent to the email shown on the code page.
function currentCode(world: import('./world').World): string {
  const email = new URL(world.page.url()).searchParams.get('email')!
  const mail = world.ctx().db
    .prepare('SELECT subject FROM dev_emails WHERE to_email = ? ORDER BY id DESC LIMIT 1')
    .get(email) as { subject: string }
  return mail.subject.match(/\d{6}/)![0]
}

Given('{int} login codes were sent to {string} today', async ({ world }, count: number, alias: string) => {
  const base = world.ctx()
  for (let i = 0; i < count; i++) {
    await requestCode(
      { ...base, now: base.now - (count - i) * 2 * 60_000 },
      { email: world.email(alias), purpose: 'login', ip: 'test', lang: 'en' },
    )
  }
})

When('I log in as {string} with the password {string}', async ({ world }, alias: string, password: string) => {
  await passwordLogin(world, alias, password)
})

When(
  'I log in as {string} with the password {string} {int} times',
  async ({ world }, alias: string, password: string, times: number) => {
    for (let i = 0; i < times; i++) await passwordLogin(world, alias, password)
  },
)

async function passwordLogin(world: import('./world').World, alias: string, password: string) {
  const page = world.page
  await page.goto('/login')
  await page.getByRole('button', { name: 'Use password instead' }).click()
  await page.getByLabel('Email', { exact: true }).fill(world.email(alias))
  await page.getByLabel('Password', { exact: true }).fill(password)
  await submit(page, () => page.getByRole('button', { name: 'Log in', exact: true }).click())
}

When('I log in as {string} with an emailed code', async ({ world }, alias: string) => {
  await world.page.context().clearCookies({ name: 'bc_session' })
  await requestLoginCode(world, alias)
  await enterCode(world, world.codeFor(alias))
  await expect(meLink(world.page)).toBeVisible()
})

// Continues from the login page a link led to, so the app decides where to go afterwards.
When('I log in as {string} with an emailed code from here', async ({ world }, alias: string) => {
  const page = world.page
  await page.getByLabel('Email', { exact: true }).fill(world.email(alias))
  await submit(page, () => page.getByRole('button', { name: 'Send code', exact: true }).click())
  await expect(page).toHaveURL(/\/login\/code/)
  await enterCode(world, world.codeFor(alias))
  await expect(meLink(page)).toBeVisible()
})

When('I sign out', async ({ world }) => {
  const page = world.page
  await page.goto('/me')
  await clickable(page, 'Sign out').click()
  await expect(page).toHaveURL(/\/login/)
})

When('I set my password to {string}', async ({ world }, password: string) => {
  const page = world.page
  await page.goto('/account')
  await page.getByLabel('New password (at least 8 characters)').fill(password)
  await submit(page, () => page.getByRole('button', { name: 'Set password' }).click())
  await expect(page.getByText('Password saved.')).toBeVisible()
})

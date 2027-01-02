import type { Page } from '@playwright/test'
import { get } from '../../src/lib/server/db'
import { expect, Given, submit, Then, When } from './world'

// Cloudflare's box puts its pass in this hidden field of the form.
function pass(page: Page) {
  return page.locator('main input[name="cf-turnstile-response"]')
}

async function waitForPass(page: Page) {
  await expect(pass(page)).toHaveValue(/\S/, { timeout: 20_000 })
}

Then('the human check passes', async ({ world }) => {
  await waitForPass(world.page)
})

When('I switch to password login and back', async ({ world }) => {
  const page = world.page
  await page.getByRole('button', { name: /^(Use password instead|改用密码登录)$/ }).click()
  await expect(page.getByLabel(/^(Password|密码)$/)).toBeVisible()
  await page.getByRole('button', { name: /^(Use an email code instead|改用邮箱验证码登录)$/ }).click()
})

// On the login page as it is: no reload, so a refused request is followed by the same box.
When('I send a login code to {string}', async ({ world }, alias: string) => {
  const page = world.page
  await page.getByLabel(/^(Email|邮箱)$/).fill(world.email(alias))
  await waitForPass(page)
  await submit(page, () => page.getByRole('button', { name: /^(Send code|发送验证码)$/ }).click())
  await expect(page.locator('main').getByRole('alert').or(page.getByText(/We sent a 6-digit code|我们已向/)).first()).toBeVisible()
})

// The server's clock moves on 61 seconds, and so does the page's countdown.
When('the resend countdown ends', async ({ world }) => {
  const page = world.page
  await world.setClock(world.offset + 61_000)
  await page.clock.install()
  const resend = page.getByRole('button', { name: /^(Resend code|重新发送验证码)$/ })
  await expect(async () => {
    await page.clock.runFor(1_000)
    await expect(resend).toBeEnabled({ timeout: 100 })
  }).toPass({ timeout: 20_000, intervals: [0] })
})

When('I resend the code', async ({ world }) => {
  const page = world.page
  await waitForPass(page)
  await submit(page, () => page.getByRole('button', { name: /^(Resend code|重新发送验证码)$/ }).click())
  await expect(page.getByRole('button', { name: /^(Resend code \(|重新发送验证码（)/ })).toBeVisible()
})

Then(/^"([^"]+)" has received (\d+) login codes? by email$/, async ({ world }, alias: string, count: string) => {
  const sent = () =>
    get<{ n: number }>(world.ctx().db, 'SELECT COUNT(*) AS n FROM dev_emails WHERE to_email = ?', world.email(alias))!.n
  await expect.poll(sent).toBe(Number(count))
})

const CLOUDFLARE = 'https://challenges.cloudflare.com/**'

function tryAgain(page: Page) {
  return page.getByRole('button', { name: /^(Try again|重试)$/ })
}

Given('Cloudflare cannot be reached', async ({ world }) => {
  await world.page.route(CLOUDFLARE, (route) => route.abort())
})

// The request stays open without an answer, as on a very slow network.
Given('Cloudflare does not answer', async ({ world }) => {
  await world.page.route(CLOUDFLARE, () => {})
})

When('Cloudflare can be reached again', async ({ world }) => {
  await world.page.unroute(CLOUDFLARE)
})

When('I enter the email of {string}', async ({ world }, alias: string) => {
  await world.page.getByLabel(/^(Email|邮箱)$/).fill(world.email(alias))
})

Then('the email of {string} is still entered', async ({ world }, alias: string) => {
  await expect(world.page.getByLabel(/^(Email|邮箱)$/)).toHaveValue(world.email(alias))
})

Then('I am not yet offered to try the human check again', async ({ world }) => {
  await world.page.waitForTimeout(3_000)
  await expect(tryAgain(world.page)).toBeHidden()
})

Then('I am offered to try the human check again', async ({ world }) => {
  await expect(tryAgain(world.page)).toBeVisible({ timeout: 15_000 })
})

When('I try the human check again', async ({ world }) => {
  await tryAgain(world.page).click()
})

Then('the offer to try again is gone', async ({ world }) => {
  await expect(tryAgain(world.page)).toBeHidden()
})

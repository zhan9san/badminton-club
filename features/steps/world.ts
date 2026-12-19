import { randomBytes } from 'node:crypto'
import { expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { createBdd, test as base } from 'playwright-bdd'
import { todayIn } from '../../src/lib/domain/format'
import { accountByEmail, createLogin, hashPassword, linkInvitations, type Viewer } from '../../src/lib/server/auth'
import { addPlayer, createClub, clubById, setPlayerEmail, type ClubRow } from '../../src/lib/server/clubs'
import { loadConfig } from '../../src/lib/server/config'
import type { Ctx } from '../../src/lib/server/context'
import { all, get, getDb, newId, run } from '../../src/lib/server/db'

export const SESSION_COOKIE = 'bc_session'
export const CLOCK_COOKIE = 'bc_test_clock'
export const LANG_COOKIE = 'bc_lang'

export interface Account {
  id: string
  email: string
}

// What one scenario knows: its accounts, clubs and sessions, other browsers, and the clock.
export class World {
  readonly runId = randomBytes(4).toString('hex')
  offset = 0
  /** The browser has no connection, so a tap sends nothing to wait for. */
  offline = false
  readonly clubs = new Map<string, { id: string; admin: string }>()
  readonly sessions = new Map<string, { id: string; clubId: string }>()
  readonly signups = new Map<string, { id: string; clubId: string }>()
  readonly others = new Map<string, Page>()
  readonly remembered: Record<string, string> = {}

  constructor(
    readonly page: Page,
    readonly browser: Browser,
    readonly baseURL: string,
  ) {}

  ctx(): Ctx {
    const config = loadConfig(process.env)
    return { db: getDb(config.databasePath), now: Date.now() + this.offset, config }
  }

  email(alias: string): string {
    if (alias === 'the platform owner') return process.env.PLATFORM_OWNER_EMAIL!
    return `${alias.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${this.runId}@example.test`
  }

  account(alias: string, options: { password?: string; lang?: 'zh' | 'en' } = {}): Account {
    const ctx = this.ctx()
    const email = this.email(alias)
    const existing = accountByEmail(ctx, email)
    if (existing) {
      if (options.password) {
        run(ctx.db, 'UPDATE accounts SET password_hash = ? WHERE id = ?', hashPassword(options.password), existing.id)
      }
      return { id: existing.id, email }
    }
    const id = newId()
    try {
      run(
        ctx.db,
        'INSERT INTO accounts (id, email, password_hash, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        id,
        email,
        options.password ? hashPassword(options.password) : null,
        options.lang ?? 'en',
        ctx.now,
        ctx.now,
      )
    } catch {
      // Another scenario created the shared platform owner account at the same moment.
      return { id: accountByEmail(ctx, email)!.id, email }
    }
    return { id, email }
  }

  viewer(alias: string): Viewer {
    const account = this.account(alias)
    return {
      accountId: account.id,
      email: account.email,
      language: 'en',
      lastClubId: null,
      hasPassword: false,
      isOwner: account.email === process.env.PLATFORM_OWNER_EMAIL,
      loginId: '',
    }
  }

  club(name: string): ClubRow & { admin: string } {
    const entry = this.clubs.get(name) ?? this.findClub(name)
    if (!entry) throw new Error(`Unknown club "${name}"`)
    return { ...clubById(this.ctx(), entry.id)!, admin: entry.admin }
  }

  // A club created through the app in this scenario: one of its players belongs to this scenario's emails.
  private findClub(name: string) {
    const row = get<{ id: string; admin: string }>(
      this.ctx().db,
      `SELECT c.id, p.display_name AS admin FROM clubs c
       JOIN players p ON p.club_id = c.id AND p.role = 'admin'
       LEFT JOIN accounts a ON a.id = p.account_id
       WHERE c.name = ? AND (a.email LIKE ? OR p.invited_email LIKE ?)
       ORDER BY c.created_at DESC LIMIT 1`,
      name,
      `%.${this.runId}@example.test`,
      `%.${this.runId}@example.test`,
    )
    if (row) this.clubs.set(name, { id: row.id, admin: row.admin })
    return row
  }

  createClub(name: string, admin: string) {
    const id = createClub(this.ctx(), this.viewer(admin), { name, timeZone: 'Asia/Shanghai', playerName: admin })
    this.clubs.set(name, { id, admin })
    return id
  }

  adminOf(clubName: string): string {
    return this.account(this.club(clubName).admin).id
  }

  playerId(clubName: string, playerName: string, options: { active?: boolean } = {}): string {
    const club = this.club(clubName)
    const rows = all<{ id: string; active: number }>(
      this.ctx().db,
      'SELECT id, active FROM players WHERE club_id = ? AND display_name = ? ORDER BY active DESC',
      club.id,
      playerName,
    )
    const row = options.active === false ? rows.find((r) => r.active === 0) : rows[0]
    if (!row) throw new Error(`No player "${playerName}" in club "${clubName}"`)
    return row.id
  }

  // Makes the alias's account a member of the club, as the player with the same name.
  makeMember(alias: string, clubName: string) {
    const ctx = this.ctx()
    const club = this.club(clubName)
    const account = this.account(alias)
    const adminId = this.adminOf(clubName)
    const existing = get<{ id: string }>(
      ctx.db,
      'SELECT id FROM players WHERE club_id = ? AND display_name = ? AND account_id IS NULL AND active = 1',
      club.id,
      alias,
    )
    if (existing) setPlayerEmail(ctx, adminId, existing.id, account.email)
    else addPlayer(ctx, adminId, club.id, { name: alias, email: account.email })
    linkInvitations(ctx, account)
  }

  session(title: string) {
    const entry = this.sessions.get(title)
    if (!entry) throw new Error(`Unknown session "${title}"`)
    return entry
  }

  signup(name: string) {
    const entry = this.signups.get(name)
    if (!entry) throw new Error(`Unknown sign-up "${name}"`)
    return entry
  }

  today(clubName: string): string {
    return todayIn(this.club(clubName).time_zone, Date.now() + this.offset)
  }

  async contexts(): Promise<BrowserContext[]> {
    return [this.page.context(), ...[...this.others.values()].map((p) => p.context())]
  }

  async setClock(offset: number) {
    this.offset = offset
    for (const context of await this.contexts()) {
      await context.addCookies([{ name: CLOCK_COOKIE, value: String(offset), url: this.baseURL }])
    }
  }

  async loginContext(context: BrowserContext, alias: string) {
    const account = this.account(alias)
    const token = createLogin(this.ctx(), account.id, 'behavior test')
    await context.clearCookies({ name: SESSION_COOKIE })
    await context.addCookies([
      { name: SESSION_COOKIE, value: token, url: this.baseURL },
      { name: CLOCK_COOKIE, value: String(this.offset), url: this.baseURL },
    ])
  }

  async otherPage(alias: string): Promise<Page> {
    let page = this.others.get(alias)
    if (!page) {
      const context = await this.browser.newContext({
        viewport: { width: 360, height: 780 },
        isMobile: true,
        hasTouch: true,
        baseURL: this.baseURL,
      })
      await context.addCookies([{ name: LANG_COOKIE, value: 'en', url: this.baseURL }])
      await this.loginContext(context, alias)
      page = await context.newPage()
      this.others.set(alias, page)
    }
    return page
  }

  latestEmail(alias: string) {
    return get<{ subject: string; body: string }>(
      this.ctx().db,
      'SELECT subject, body FROM dev_emails WHERE to_email = ? ORDER BY id DESC LIMIT 1',
      this.email(alias),
    )
  }

  codeFor(alias: string): string {
    const mail = this.latestEmail(alias)
    const code = mail?.subject.match(/\d{6}/)?.[0]
    if (!code) throw new Error(`No code was emailed to "${alias}"`)
    return code
  }
}

export const test = base.extend<{ world: World }>({
  world: async ({ page, browser, baseURL, $tags }, use) => {
    const world = new World(page, browser, baseURL!)
    if (!$tags.includes('@first-visit')) {
      await page.context().addCookies([{ name: LANG_COOKIE, value: 'en', url: baseURL! }])
    }
    await use(world)
    for (const other of world.others.values()) await other.context().close()
  },
})

export const { Given, When, Then } = createBdd(test)

// A button or link with exactly this name.
// Me, in the tab bar once the user is in a club and at the top before: shown only when logged in.
export function meLink(page: Page): Locator {
  return page.getByRole('link', { name: /^(Me|我的)$/ })
}

export function clickable(page: Page, name: string): Locator {
  return page
    .getByRole('button', { name, exact: true })
    .or(page.getByRole('link', { name, exact: true }))
    .first()
}

// Waits for a server action triggered by `act` to finish and the page to settle.
export async function submit(page: Page, act: () => Promise<void>) {
  const response = page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 15_000 })
  await act()
  await response
  await page.waitForLoadState('load')
}

export { expect }

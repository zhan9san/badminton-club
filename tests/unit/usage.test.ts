import { describe, expect, test } from 'vitest'
import { generateSchedule } from '@/lib/domain/schedule'
import { addDays, addMonths, mondayOf, startOfDayIn } from '@/lib/domain/format'
import { DAY, MINUTE, type Ctx } from '@/lib/server/context'
import { all, get, newId, run } from '@/lib/server/db'
import type { AppError } from '@/lib/server/errors'
import { confirmSession, saveResult } from '@/lib/server/sessions'
import { createSignup } from '@/lib/server/signups'
import { pageLog, purgeUsage, recordView, screenLabel, usageSummary } from '@/lib/server/usage'
import { translator } from '@/lib/i18n/messages'
import { makeAccount, makeClub, makeMember, NOW, testCtx } from './helpers'

function code(fn: () => unknown): string {
  try {
    fn()
  } catch (error) {
    return (error as AppError).code
  }
  return 'no error'
}

function views(ctx: Ctx) {
  return all<{ account_id: string; club_id: string | null; screen: string; tab: string | null; at: number }>(
    ctx.db,
    'SELECT account_id, club_id, screen, tab, at FROM page_views ORDER BY id',
  )
}

function days(ctx: Ctx) {
  return all<{ account_id: string; day: string }>(ctx.db, 'SELECT account_id, day FROM daily_activity ORDER BY day')
}

function activeOn(ctx: Ctx, accountId: string, day: string) {
  run(ctx.db, 'INSERT INTO daily_activity (account_id, day) VALUES (?, ?)', accountId, day)
}

describe('dates', () => {
  test('days and months are added to calendar dates', () => {
    expect(addDays('2026-12-15', -29)).toBe('2026-11-16')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addMonths('2026-12-15', -13)).toBe('2025-11-15')
    expect(addMonths('2026-03-31', -1)).toBe('2026-03-03')
  })

  test('weeks start on Monday', () => {
    expect(mondayOf('2026-12-15')).toBe('2026-12-14')
    expect(mondayOf('2026-12-14')).toBe('2026-12-14')
    expect(mondayOf('2026-12-20')).toBe('2026-12-14')
  })

  test('a day starts at midnight in its time zone, also when the clocks change', () => {
    expect(startOfDayIn('UTC', '2026-12-15')).toBe(Date.UTC(2026, 11, 15))
    expect(startOfDayIn('Asia/Shanghai', '2026-12-15')).toBe(Date.UTC(2026, 11, 14, 16))
    expect(startOfDayIn('America/New_York', '2026-03-08')).toBe(Date.UTC(2026, 2, 8, 5))
    expect(startOfDayIn('America/New_York', '2026-03-09')).toBe(Date.UTC(2026, 2, 9, 4))
  })
})

describe('recording page views', () => {
  test('each screen opened is recorded once a minute per screen, tab and club', () => {
    const ctx = testCtx()
    const club = makeClub(ctx)
    const amy = makeMember(ctx, club, 'Amy').viewer
    recordView(ctx, amy, { screen: 'home', clubId: club.clubId })
    recordView(ctx, amy, { screen: 'home', clubId: club.clubId })
    recordView(ctx, amy, { screen: 'session', clubId: club.clubId, tab: 'matches' })
    recordView(ctx, amy, { screen: 'session', clubId: club.clubId, tab: 'standings' })
    recordView(ctx, amy, { screen: 'account' })
    recordView(ctx, amy, { screen: 'account' })
    expect(views(ctx).map((v) => `${v.screen}:${v.tab ?? ''}`)).toEqual(['home:', 'session:matches', 'session:standings', 'account:'])
    expect(views(ctx)[0]).toMatchObject({ account_id: amy.accountId, club_id: club.clubId, at: NOW })

    ctx.now += MINUTE + 1
    recordView(ctx, amy, { screen: 'home', clubId: club.clubId })
    expect(views(ctx)).toHaveLength(5)
  })

  test('the platform owner is not recorded', () => {
    const ctx = testCtx()
    const owner = makeAccount(ctx, 'owner@example.test', { owner: true })
    recordView(ctx, owner, { screen: 'account' })
    expect(views(ctx)).toEqual([])
    expect(days(ctx)).toEqual([])
  })

  test('each day an account opens a screen is recorded once, in the platform time zone', () => {
    // 20:00 on 2026-12-15 in Shanghai.
    const ctx = testCtx({ platformTimeZone: 'Asia/Shanghai' })
    const amy = makeAccount(ctx, 'amy@example.test')
    recordView(ctx, amy, { screen: 'account' })
    recordView(ctx, amy, { screen: 'welcome' })
    // 01:00 the next morning in Shanghai, still 2026-12-15 in UTC.
    ctx.now += 5 * 60 * MINUTE
    recordView(ctx, amy, { screen: 'account' })
    expect(days(ctx).map((d) => d.day)).toEqual(['2026-12-15', '2026-12-16'])
  })

  test('page views are kept for 90 days and daily activity for 13 months', () => {
    const ctx = testCtx()
    const amy = makeAccount(ctx, 'amy@example.test')
    const insertView = (at: number) =>
      run(ctx.db, `INSERT INTO page_views (account_id, screen, at) VALUES (?, 'account', ?)`, amy.accountId, at)
    insertView(NOW - 91 * DAY)
    insertView(NOW - 89 * DAY)
    activeOn(ctx, amy.accountId, '2025-11-14')
    activeOn(ctx, amy.accountId, '2025-11-15')
    purgeUsage(ctx)
    expect(views(ctx).map((v) => v.at)).toEqual([NOW - 89 * DAY])
    expect(days(ctx).map((d) => d.day)).toEqual(['2025-11-15'])
  })

  test("the first view of someone's day clears out what is past keeping", () => {
    const ctx = testCtx()
    const amy = makeAccount(ctx, 'amy@example.test')
    run(ctx.db, `INSERT INTO page_views (account_id, screen, at) VALUES (?, 'account', ?)`, amy.accountId, NOW - 91 * DAY)
    recordView(ctx, amy, { screen: 'account' })
    expect(views(ctx).map((v) => v.at)).toEqual([NOW])
  })
})

describe('usage summary', () => {
  test('only the platform owner can see usage', () => {
    const ctx = testCtx()
    const amy = makeAccount(ctx, 'amy@example.test')
    expect(code(() => usageSummary(ctx, amy))).toBe('auth.ownerOnly')
    expect(code(() => pageLog(ctx, amy))).toBe('auth.ownerOnly')
  })

  test('counts active and new accounts, and active accounts per week', () => {
    const ctx = testCtx()
    const owner = makeAccount(ctx, 'owner@example.test', { owner: true })
    const [a, b, c, d, e] = ['a', 'b', 'c', 'd', 'e'].map((name) => makeAccount(ctx, `${name}@example.test`).accountId)
    run(ctx.db, 'UPDATE accounts SET created_at = ? WHERE id IN (?, ?)', NOW - 40 * DAY, d, e)
    // Today is Tuesday 2026-12-15.
    activeOn(ctx, a, '2026-12-15')
    activeOn(ctx, a, '2026-12-14')
    activeOn(ctx, b, '2026-12-09')
    activeOn(ctx, c, '2026-12-08')
    activeOn(ctx, d, '2026-11-16')
    activeOn(ctx, e, '2026-11-15')

    const summary = usageSummary(ctx, owner)
    expect(summary.timeZone).toBe('UTC')
    expect(summary.activeAccounts7).toBe(2)
    expect(summary.activeAccounts30).toBe(4)
    // The owner and a, b, c; d and e are older.
    expect(summary.newAccounts30).toBe(4)
    expect(summary.weeks).toHaveLength(12)
    expect(summary.weeks.slice(0, 6)).toEqual([
      { start: '2026-12-14', accounts: 1, current: true },
      { start: '2026-12-07', accounts: 2, current: false },
      { start: '2026-11-30', accounts: 0, current: false },
      { start: '2026-11-23', accounts: 0, current: false },
      { start: '2026-11-16', accounts: 1, current: false },
      { start: '2026-11-09', accounts: 1, current: false },
    ])
    expect(summary.weeks[11].start).toBe('2026-09-28')
  })

  test("shows each club's last 30 days, most recently used first", () => {
    const ctx = testCtx()
    const owner = makeAccount(ctx, 'owner@example.test', { owner: true })
    const quiet = makeClub(ctx)
    run(ctx.db, 'UPDATE clubs SET updated_at = ? WHERE id = ?', NOW - 50 * DAY, quiet.clubId)
    run(ctx.db, 'UPDATE players SET updated_at = ? WHERE club_id = ?', NOW - 50 * DAY, quiet.clubId)
    const busy = makeClub(ctx, ['Kevin', 'Tony', 'Wang', 'Zhe'])
    const amy = makeMember(ctx, busy, 'Amy')
    makeMember(ctx, busy, 'Bob')
    const visitor = makeAccount(ctx, 'visitor@example.test')

    ctx.now = NOW + MINUTE
    recordView(ctx, amy.viewer, { screen: 'home', clubId: busy.clubId })
    // Someone who is not a member opening the join link is not an active member.
    recordView(ctx, visitor, { screen: 'join', clubId: busy.clubId })
    // A page view from 31 days ago is outside the last 30 days.
    run(ctx.db, `INSERT INTO page_views (account_id, club_id, screen, at) VALUES (?, ?, 'home', ?)`,
      busy.admin.accountId, busy.clubId, NOW - 31 * DAY)
    createSignup(ctx, busy.admin.accountId, busy.clubId, {
      date: '2026-12-16', start: '19:00', end: '21:00', venue: 'Hall', spots: 5, deadline: '2026-12-16 17:00',
    })
    const jack = get<{ id: string }>(ctx.db, 'SELECT id FROM players WHERE account_id = ?', busy.admin.accountId)!.id
    const playerIds = [jack, ...Object.values(busy.ids)]
    const sessionId = confirmSession(ctx, busy.admin.accountId, busy.clubId, {
      title: 'Week 1', date: '2026-12-15', playerIds, schedule: generateSchedule(playerIds),
    })
    for (const n of [1, 2]) {
      const match = get<{ id: string; version: number }>(
        ctx.db, 'SELECT id, version FROM matches WHERE session_id = ? AND match_number = ?', sessionId, n)!
      saveResult(ctx, busy.admin.accountId, { matchId: match.id, scoreA: 21, scoreB: 15, expectedVersion: match.version })
    }

    const summary = usageSummary(ctx, owner)
    expect(summary.clubs.map((c) => c.id)).toEqual([busy.clubId, quiet.clubId])
    expect(summary.clubs[0]).toMatchObject({
      members: 3,
      activeMembers: 1,
      signups: 1,
      sessions: 1,
      scores: 2,
      lastUsed: '2026-12-15',
      active: true,
    })
    expect(summary.clubs[1]).toMatchObject({
      members: 1,
      activeMembers: 0,
      signups: 0,
      sessions: 0,
      scores: 0,
      lastUsed: '2026-10-26',
      active: false,
    })
    expect(summary.activeClubs30).toBe(1)
    expect(summary.totalClubs).toBe(2)
  })
})

describe('page log', () => {
  test('lists views newest first, 50 per page, with the player name in that club', () => {
    const ctx = testCtx({ platformTimeZone: 'Asia/Shanghai' })
    const owner = makeAccount(ctx, 'owner@example.test', { owner: true })
    const club = makeClub(ctx)
    const amy = makeMember(ctx, club, 'Amy').viewer
    recordView(ctx, amy, { screen: 'account' })
    for (let i = 0; i < 50; i++) {
      ctx.now += 2 * MINUTE
      recordView(ctx, amy, { screen: 'session', clubId: club.clubId, tab: 'matches' })
    }

    const first = pageLog(ctx, owner)
    expect(first.pages).toBe(2)
    expect(first.views).toHaveLength(50)
    expect(first.views[0]).toMatchObject({
      email: amy.email,
      clubName: 'Club',
      playerName: 'Amy',
      screen: 'session',
      tab: 'matches',
      at: '2026-12-15 21:40',
    })
    const second = pageLog(ctx, owner, { page: 2 })
    expect(second.views).toHaveLength(1)
    expect(second.views[0]).toMatchObject({ screen: 'account', clubId: null, clubName: null, playerName: null, at: '2026-12-15 20:00' })
    expect(pageLog(ctx, owner, { page: 9 }).page).toBe(2)
  })

  test('can show one account or one club; an unknown one shows everyone', () => {
    const ctx = testCtx()
    const owner = makeAccount(ctx, 'owner@example.test', { owner: true })
    const club = makeClub(ctx)
    const amy = makeMember(ctx, club, 'Amy').viewer
    const bob = makeAccount(ctx, 'bob@example.test')
    recordView(ctx, amy, { screen: 'home', clubId: club.clubId })
    recordView(ctx, amy, { screen: 'account' })
    recordView(ctx, bob, { screen: 'welcome' })

    const forAmy = pageLog(ctx, owner, { accountId: amy.accountId })
    expect(forAmy.account?.email).toBe(amy.email)
    expect(forAmy.views.map((v) => v.screen).sort()).toEqual(['account', 'home'])
    const forClub = pageLog(ctx, owner, { clubId: club.clubId })
    expect(forClub.club?.name).toBe('Club')
    expect(forClub.views.map((v) => v.screen)).toEqual(['home'])
    const unknown = pageLog(ctx, owner, { accountId: newId() })
    expect(unknown.account).toBeNull()
    expect(unknown.views).toHaveLength(3)
  })

  test('names screens and tabs in the reader’s language', () => {
    expect(screenLabel(translator('en'), 'session', 'standings')).toBe('Session Detail · Standings')
    expect(screenLabel(translator('zh'), 'signup', 'list')).toBe('报名详情 · 名单')
    expect(screenLabel(translator('en'), 'signup', null)).toBe('Sign-up')
    expect(screenLabel(translator('en'), 'account', null)).toBe('Account')
  })
})

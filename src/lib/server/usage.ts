import { addDays, addMonths, dateTimeIn, mondayOf, startOfDayIn, todayIn } from '@/lib/domain/format'
import type { MessageKey, Translate } from '@/lib/i18n/messages'
import type { Viewer } from './auth'
import { DAY, MINUTE, type Ctx } from './context'
import { all, get, run, tx } from './db'
import { AppError } from './errors'

// The screens whose opening is recorded, with the name shown for each in the page log.
export const SCREENS = {
  home: 'usage.screen.home',
  welcome: 'usage.screen.welcome',
  myMatches: 'usage.screen.myMatches',
  myHistory: 'usage.screen.myHistory',
  sessions: 'usage.screen.sessions',
  newSession: 'usage.screen.newSession',
  cloneSession: 'usage.screen.cloneSession',
  session: 'usage.screen.session',
  signups: 'usage.screen.signups',
  newSignup: 'usage.screen.newSignup',
  signup: 'usage.screen.signup',
  signupLink: 'usage.screen.signupLink',
  members: 'usage.screen.members',
  player: 'usage.screen.player',
  settings: 'usage.screen.settings',
  account: 'usage.screen.account',
  changeEmail: 'usage.screen.changeEmail',
  createClub: 'usage.screen.createClub',
  join: 'usage.screen.join',
  me: 'usage.screen.me',
} as const satisfies Record<string, MessageKey>

export type Screen = keyof typeof SCREENS

const TABS: Record<string, MessageKey> = {
  'session:matches': 'session.tabMatches',
  'session:standings': 'session.tabStandings',
  'signup:list': 'signup.tabList',
  'signup:sessions': 'signup.tabSessions',
  'signup:standings': 'signup.tabStandings',
}

export const VIEW_DAYS = 90
export const ACTIVITY_MONTHS = 13
export const WEEKS_SHOWN = 12
export const LOG_PAGE_SIZE = 50

export interface View {
  screen: Screen
  clubId?: string | null
  tab?: string | null
}

// Records that an account opened a screen, and that it used the app today. The same screen,
// tab and club opened again within a minute is one view. The platform owner is not recorded.
export function recordView(ctx: Ctx, viewer: Pick<Viewer, 'accountId' | 'isOwner'>, view: View) {
  if (viewer.isOwner) return
  const clubId = view.clubId ?? null
  const tab = view.tab ?? null
  const day = todayIn(ctx.config.platformTimeZone, ctx.now)
  tx(ctx.db, () => {
    const recent = get(
      ctx.db,
      `SELECT 1 FROM page_views
       WHERE account_id = ? AND at > ? AND screen = ? AND club_id IS ? AND tab IS ? LIMIT 1`,
      viewer.accountId,
      ctx.now - MINUTE,
      view.screen,
      clubId,
      tab,
    )
    if (!recent) {
      run(
        ctx.db,
        'INSERT INTO page_views (account_id, club_id, screen, tab, at) VALUES (?, ?, ?, ?, ?)',
        viewer.accountId,
        clubId,
        view.screen,
        tab,
        ctx.now,
      )
    }
    const firstToday = run(ctx.db, 'INSERT OR IGNORE INTO daily_activity (account_id, day) VALUES (?, ?)', viewer.accountId, day)
    // The first visit of someone's day also clears out what is past keeping.
    if (firstToday.changes > 0) purgeUsage(ctx)
  })
}

// Removes page views older than 90 days and daily activity older than 13 months.
export function purgeUsage(ctx: Ctx) {
  const today = todayIn(ctx.config.platformTimeZone, ctx.now)
  run(ctx.db, 'DELETE FROM page_views WHERE at < ?', ctx.now - VIEW_DAYS * DAY)
  run(ctx.db, 'DELETE FROM daily_activity WHERE day < ?', addMonths(today, -ACTIVITY_MONTHS))
}

function requireOwner(viewer: Viewer) {
  if (!viewer.isOwner) throw new AppError('auth.ownerOnly')
}

export interface ClubUsage {
  id: string
  name: string
  members: number
  activeMembers: number
  signups: number
  sessions: number
  scores: number
  lastUsed: string
  active: boolean
}

// The numbers at the top of Usage: active accounts and clubs, accounts per week, and each club.
export function usageSummary(ctx: Ctx, viewer: Viewer) {
  requireOwner(viewer)
  purgeUsage(ctx)
  const timeZone = ctx.config.platformTimeZone
  const today = todayIn(timeZone, ctx.now)
  const from30 = addDays(today, -29)
  const since30 = startOfDayIn(timeZone, from30)
  const activeSince = (day: string) =>
    get<{ n: number }>(ctx.db, 'SELECT COUNT(DISTINCT account_id) AS n FROM daily_activity WHERE day >= ?', day)!.n

  const thisWeek = mondayOf(today)
  const firstWeek = addDays(thisWeek, -7 * (WEEKS_SHOWN - 1))
  const days = all<{ account_id: string; day: string }>(
    ctx.db,
    'SELECT account_id, day FROM daily_activity WHERE day >= ?',
    firstWeek,
  )
  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, i) => {
    const start = addDays(thisWeek, -7 * i)
    const end = addDays(start, 6)
    const accounts = new Set(days.filter((d) => d.day >= start && d.day <= end).map((d) => d.account_id))
    return { start, accounts: accounts.size, current: i === 0 }
  })

  const rows = all<Omit<ClubUsage, 'lastUsed' | 'active'> & { last_used: number }>(
    ctx.db,
    `SELECT c.id, c.name,
       (SELECT COUNT(*) FROM players p WHERE p.club_id = c.id AND p.account_id IS NOT NULL) AS members,
       (SELECT COUNT(DISTINCT v.account_id) FROM page_views v
          JOIN players p ON p.club_id = v.club_id AND p.account_id = v.account_id
          WHERE v.club_id = c.id AND v.at >= ?1) AS activeMembers,
       (SELECT COUNT(*) FROM signups s WHERE s.club_id = c.id AND s.created_at >= ?1) AS signups,
       (SELECT COUNT(*) FROM sessions s WHERE s.club_id = c.id AND s.started_at >= ?1) AS sessions,
       (SELECT COUNT(*) FROM matches m WHERE m.club_id = c.id AND m.status = 'finished' AND m.recorded_at >= ?1) AS scores,
       MAX(
         c.updated_at,
         COALESCE((SELECT MAX(at) FROM page_views v WHERE v.club_id = c.id), 0),
         COALESCE((SELECT MAX(updated_at) FROM players p WHERE p.club_id = c.id), 0),
         COALESCE((SELECT MAX(COALESCE(decided_at, created_at)) FROM join_requests j WHERE j.club_id = c.id), 0),
         COALESCE((SELECT MAX(updated_at) FROM signups s WHERE s.club_id = c.id), 0),
         COALESCE((SELECT MAX(e.created_at) FROM signup_entries e JOIN signups s ON s.id = e.signup_id WHERE s.club_id = c.id), 0),
         COALESCE((SELECT MAX(updated_at) FROM sessions s WHERE s.club_id = c.id), 0),
         COALESCE((SELECT MAX(updated_at) FROM matches m WHERE m.club_id = c.id), 0)
       ) AS last_used
     FROM clubs c
     ORDER BY last_used DESC, c.name`,
    since30,
  )
  const clubs: ClubUsage[] = rows.map(({ last_used, ...row }) => ({
    ...row,
    lastUsed: todayIn(timeZone, last_used),
    active: row.activeMembers + row.signups + row.sessions + row.scores > 0,
  }))

  return {
    timeZone,
    activeAccounts7: activeSince(addDays(today, -6)),
    activeAccounts30: activeSince(from30),
    newAccounts30: get<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM accounts WHERE created_at >= ?', since30)!.n,
    activeClubs30: clubs.filter((c) => c.active).length,
    totalClubs: clubs.length,
    weeks,
    clubs,
  }
}

export interface LoggedView {
  id: number
  at: string
  accountId: string
  email: string
  clubId: string | null
  clubName: string | null
  playerName: string | null
  screen: string
  tab: string | null
}

// The page log, newest first, 50 per page, for one account or one club when asked.
export function pageLog(
  ctx: Ctx,
  viewer: Viewer,
  options: { page?: number; accountId?: unknown; clubId?: unknown } = {},
) {
  requireOwner(viewer)
  const account =
    typeof options.accountId === 'string'
      ? (get<{ id: string; email: string }>(ctx.db, 'SELECT id, email FROM accounts WHERE id = ?', options.accountId) ?? null)
      : null
  const club =
    typeof options.clubId === 'string'
      ? (get<{ id: string; name: string }>(ctx.db, 'SELECT id, name FROM clubs WHERE id = ?', options.clubId) ?? null)
      : null
  const where = 'WHERE (?1 IS NULL OR v.account_id = ?1) AND (?2 IS NULL OR v.club_id = ?2)'
  const total = get<{ n: number }>(ctx.db, `SELECT COUNT(*) AS n FROM page_views v ${where}`, account?.id ?? null, club?.id ?? null)!.n
  const pages = Math.max(1, Math.ceil(total / LOG_PAGE_SIZE))
  const page = Math.min(Math.max(1, Math.floor(options.page ?? 1) || 1), pages)
  const rows = all<Omit<LoggedView, 'at'> & { at: number }>(
    ctx.db,
    `SELECT v.id, v.at, v.account_id AS accountId, a.email, v.club_id AS clubId, c.name AS clubName,
       p.display_name AS playerName, v.screen, v.tab
     FROM page_views v
     JOIN accounts a ON a.id = v.account_id
     LEFT JOIN clubs c ON c.id = v.club_id
     LEFT JOIN players p ON p.club_id = v.club_id AND p.account_id = v.account_id
     ${where}
     ORDER BY v.at DESC, v.id DESC LIMIT ?3 OFFSET ?4`,
    account?.id ?? null,
    club?.id ?? null,
    LOG_PAGE_SIZE,
    (page - 1) * LOG_PAGE_SIZE,
  )
  const views: LoggedView[] = rows.map((row) => ({ ...row, at: dateTimeIn(ctx.config.platformTimeZone, row.at) }))
  return { views, page, pages, account, club }
}

// How a logged view's screen reads in the page log, such as "Session Detail · Matches".
export function screenLabel(t: Translate, screen: string, tab: string | null): string {
  const name = screen in SCREENS ? t(SCREENS[screen as Screen]) : screen
  const tabKey = tab ? TABS[`${screen}:${tab}`] : undefined
  return tabKey ? `${name} · ${t(tabKey)}` : name
}

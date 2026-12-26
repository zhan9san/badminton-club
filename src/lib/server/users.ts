import { todayIn } from '@/lib/domain/format'
import type { Viewer } from './auth'
import type { Role } from './clubs'
import type { Ctx } from './context'
import { all, get } from './db'
import { AppError } from './errors'

// stuck: in no club and not waiting for one. waiting: has asked to join a club.
export type UserStatus = 'stuck' | 'waiting' | 'member'
export type UserFilter = 'all' | 'stuck' | 'waiting'

export interface UserItem {
  id: string
  email: string
  /** The names their clubs know them by, or the name they last asked to join with. */
  names: string[]
  status: UserStatus
  clubs: { id: string; name: string; role: Role }[]
  /** Clubs they asked to join and are waiting for, oldest first. */
  waiting: { clubId: string; club: string; date: string }[]
  /** While stuck: the club that declined their last request. */
  declinedBy: string | null
  /** While stuck: the club of the shared sign-up they opened last. */
  openedSignupOf: string | null
  joined: string
  lastSeen: string
}

export const USERS_PAGE_SIZE = 50
const ORDER: Record<UserStatus, number> = { stuck: 0, waiting: 1, member: 2 }

function byAccount<T extends { account_id: string }>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const group = groups.get(row.account_id)
    if (group) group.push(row)
    else groups.set(row.account_id, [row])
  }
  return groups
}

// The numbers on Platform's tabs.
export function platformCounts(ctx: Ctx, viewer: Viewer) {
  if (!viewer.isOwner) throw new AppError('auth.ownerOnly')
  return get<{ users: number; clubs: number }>(
    ctx.db,
    'SELECT (SELECT COUNT(*) FROM accounts) AS users, (SELECT COUNT(*) FROM clubs) AS clubs',
  )!
}

// Everyone with an account, for the platform owner: people who may need help first, then
// whoever used the app last.
export function platformUsers(
  ctx: Ctx,
  viewer: Viewer,
  options: { filter?: unknown; clubId?: unknown; search?: unknown; page?: number } = {},
) {
  if (!viewer.isOwner) throw new AppError('auth.ownerOnly')
  const day = (at: number) => todayIn(ctx.config.platformTimeZone, at)
  const accounts = all<{ id: string; email: string; created_at: number; seen: number; active_day: string | null }>(
    ctx.db,
    `SELECT a.id, a.email, a.created_at,
       MAX(a.created_at,
         COALESCE((SELECT MAX(last_used_at) FROM logins l WHERE l.account_id = a.id), 0),
         COALESCE((SELECT MAX(at) FROM page_views v WHERE v.account_id = a.id), 0)) AS seen,
       (SELECT MAX(day) FROM daily_activity d WHERE d.account_id = a.id) AS active_day
     FROM accounts a`,
  )
  const players = byAccount(
    all<{ account_id: string; name: string; role: Role; club_id: string; club: string }>(
      ctx.db,
      `SELECT p.account_id, p.display_name AS name, p.role, c.id AS club_id, c.name AS club
       FROM players p JOIN clubs c ON c.id = p.club_id WHERE p.account_id IS NOT NULL
       ORDER BY c.name COLLATE NOCASE, c.created_at`,
    ),
  )
  const requests = byAccount(
    all<{ account_id: string; name: string; status: string; club_id: string; club: string; created_at: number }>(
      ctx.db,
      `SELECT r.account_id, r.requested_name AS name, r.status, r.club_id, c.name AS club, r.created_at
       FROM join_requests r JOIN clubs c ON c.id = r.club_id ORDER BY r.created_at, r.rowid`,
    ),
  )
  const opened = new Map(
    all<{ account_id: string; club: string }>(
      ctx.db,
      `SELECT v.account_id, c.name AS club FROM page_views v JOIN clubs c ON c.id = v.club_id
       WHERE v.screen = 'signupLink' ORDER BY v.at, v.id`,
    ).map((row) => [row.account_id, row.club]),
  )

  const users = accounts
    .map((account) => {
      const mine = players.get(account.id) ?? []
      const asked = requests.get(account.id) ?? []
      const waiting = asked.filter((r) => r.status === 'pending')
      const last = asked.at(-1)
      const status: UserStatus = waiting.length ? 'waiting' : mine.length ? 'member' : 'stuck'
      const names = mine.length ? [...new Set(mine.map((p) => p.name))] : last ? [last.name] : []
      const seen = day(account.seen)
      const item: UserItem = {
        id: account.id,
        email: account.email,
        names,
        status,
        clubs: mine.map((p) => ({ id: p.club_id, name: p.club, role: p.role })),
        waiting: waiting.map((r) => ({ clubId: r.club_id, club: r.club, date: day(r.created_at) })),
        declinedBy: status === 'stuck' && last?.status === 'declined' ? last.club : null,
        openedSignupOf: status === 'stuck' ? (opened.get(account.id) ?? null) : null,
        joined: day(account.created_at),
        lastSeen: account.active_day && account.active_day > seen ? account.active_day : seen,
      }
      return { item, seen: account.seen }
    })
    .sort((a, b) => ORDER[a.item.status] - ORDER[b.item.status] || b.seen - a.seen)
    .map(({ item }) => item)

  // One club's people: its members and those waiting to join it.
  const club =
    typeof options.clubId === 'string'
      ? (get<{ id: string; name: string }>(ctx.db, 'SELECT id, name FROM clubs WHERE id = ?', options.clubId) ?? null)
      : null
  const filter: UserFilter = options.filter === 'stuck' || options.filter === 'waiting' ? options.filter : 'all'
  const search = typeof options.search === 'string' ? options.search.trim() : ''
  const text = search.toLowerCase()
  const found = users.filter(
    (u) =>
      (filter === 'all' || u.status === filter) &&
      (!club || u.clubs.some((c) => c.id === club.id) || u.waiting.some((r) => r.clubId === club.id)) &&
      [u.email, ...u.names].some((value) => value.toLowerCase().includes(text)),
  )
  const pages = Math.max(1, Math.ceil(found.length / USERS_PAGE_SIZE))
  const page = Math.min(Math.max(1, Math.floor(options.page ?? 1) || 1), pages)
  return {
    users: found.slice((page - 1) * USERS_PAGE_SIZE, page * USERS_PAGE_SIZE),
    counts: {
      all: users.length,
      stuck: users.filter((u) => u.status === 'stuck').length,
      waiting: users.filter((u) => u.status === 'waiting').length,
    },
    filter,
    club,
    search,
    page,
    pages,
  }
}

import { hashPassword, linkInvitations, type Viewer } from '@/lib/server/auth'
import { addPlayer, createClub } from '@/lib/server/clubs'
import { loadConfig, type Config } from '@/lib/server/config'
import type { Ctx } from '@/lib/server/context'
import { newId, openDb, run } from '@/lib/server/db'

export const NOW = Date.UTC(2026, 11, 15, 12, 0, 0)

export function testCtx(overrides: Partial<Config> = {}): Ctx {
  const config = { ...loadConfig({ NODE_ENV: 'test', MAIL_MODE: 'dev', AUTH_SECRET: 'unit' }), ...overrides }
  return { db: openDb(':memory:'), now: NOW, config }
}

export function makeAccount(ctx: Ctx, email: string, options: { password?: string; owner?: boolean } = {}): Viewer {
  const id = newId()
  run(
    ctx.db,
    'INSERT INTO accounts (id, email, password_hash, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    email,
    options.password ? hashPassword(options.password) : null,
    'en',
    ctx.now,
    ctx.now,
  )
  return { accountId: id, email, language: 'en', lastClubId: null, hasPassword: !!options.password, isOwner: !!options.owner, loginId: '' }
}

// A club with an admin account and players without accounts.
export function makeClub(ctx: Ctx, players: string[] = []) {
  const admin = makeAccount(ctx, `admin-${newId(6)}@example.test`)
  const clubId = createClub(ctx, admin, { name: 'Club', timeZone: 'Asia/Shanghai', playerName: 'Jack' })
  const ids: Record<string, string> = {}
  for (const name of players) ids[name] = addPlayer(ctx, admin.accountId, clubId, { name }).id
  return { admin, clubId, ids }
}

// Adds an account as a member of the club, as a new player with that name.
export function makeMember(ctx: Ctx, club: { admin: Viewer; clubId: string }, name: string) {
  const viewer = makeAccount(ctx, `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${newId(6)}@example.test`)
  const player = addPlayer(ctx, club.admin.accountId, club.clubId, { name, email: viewer.email })
  linkInvitations(ctx, { id: viewer.accountId, email: viewer.email })
  return { viewer, playerId: player.id }
}

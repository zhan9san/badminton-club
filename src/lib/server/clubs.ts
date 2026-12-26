import { randomInt } from 'node:crypto'
import { isValidEmail, normalizeEmail } from '@/lib/domain/email'
import { dateTimeIn, isValidTimeZone } from '@/lib/domain/format'
import { MAX_TITLE_LENGTH, validateName } from '@/lib/domain/names'
import { linkInvitations, type Viewer } from './auth'
import type { Ctx } from './context'
import { all, get, newId, run, tx } from './db'
import { AppError } from './errors'
import { signUpFromRequest } from './signupEntries'

export type Role = 'member' | 'admin'

export interface ClubRow {
  id: string
  name: string
  time_zone: string
  join_code: string
  created_by: string
  created_at: number
  updated_at: number
}

export interface PlayerRow {
  id: string
  club_id: string
  display_name: string
  name_key: string
  active: number
  account_id: string | null
  invited_email: string | null
  role: Role
  created_at: number
  updated_at: number
}

const JOIN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function newJoinCode(ctx: Ctx): string {
  for (;;) {
    let code = ''
    for (let i = 0; i < 6; i++) code += JOIN_ALPHABET[randomInt(JOIN_ALPHABET.length)]
    if (!get(ctx.db, 'SELECT 1 FROM clubs WHERE join_code = ?', code)) return code
  }
}

export function checkPlayerName(input: unknown) {
  const check = validateName(input)
  if (!check.ok) throw new AppError(check.error)
  return check
}

export function checkClubName(input: unknown): string {
  const check = validateName(input, MAX_TITLE_LENGTH)
  if (!check.ok) throw new AppError(check.error === 'name.required' ? 'clubName.required' : 'clubName.tooLong')
  return check.name
}

function checkTimeZone(input: unknown): string {
  const value = String(input ?? '').trim()
  if (!isValidTimeZone(value)) throw new AppError('timeZone.invalid')
  return value
}

function checkOptionalEmail(input: unknown): string | null {
  const email = normalizeEmail(input)
  if (!email) return null
  if (!isValidEmail(email)) throw new AppError('email.invalid')
  return email
}

export function clubById(ctx: Ctx, clubId: string): ClubRow | undefined {
  return get<ClubRow>(ctx.db, 'SELECT * FROM clubs WHERE id = ?', clubId)
}

export function playerById(ctx: Ctx, playerId: string): PlayerRow | undefined {
  return get<PlayerRow>(ctx.db, 'SELECT * FROM players WHERE id = ?', playerId)
}

export function membership(ctx: Ctx, accountId: string, clubId: string): PlayerRow | undefined {
  return get<PlayerRow>(ctx.db, 'SELECT * FROM players WHERE club_id = ? AND account_id = ?', clubId, accountId)
}

// The caller's player in the club; anyone else is told the club does not exist.
export function requireMember(ctx: Ctx, accountId: string, clubId: string): { club: ClubRow; me: PlayerRow } {
  const club = clubById(ctx, clubId)
  const me = club ? membership(ctx, accountId, clubId) : undefined
  if (!club || !me) throw new AppError('club.notFound')
  return { club, me }
}

export function requireAdmin(ctx: Ctx, accountId: string, clubId: string): { club: ClubRow; me: PlayerRow } {
  const result = requireMember(ctx, accountId, clubId)
  if (result.me.role !== 'admin') throw new AppError('auth.adminOnly')
  return result
}

function nameTaken(ctx: Ctx, clubId: string, key: string, exceptPlayerId: string | null = null): boolean {
  return !!get(
    ctx.db,
    'SELECT 1 FROM players WHERE club_id = ? AND name_key = ? AND active = 1 AND id IS NOT ?',
    clubId,
    key,
    exceptPlayerId,
  )
}

function adminCount(ctx: Ctx, clubId: string): number {
  return get<{ n: number }>(
    ctx.db,
    `SELECT COUNT(*) AS n FROM players WHERE club_id = ? AND role = 'admin' AND account_id IS NOT NULL`,
    clubId,
  )!.n
}

function insertPlayer(
  ctx: Ctx,
  clubId: string,
  name: { name: string; key: string },
  fields: { accountId?: string | null; invitedEmail?: string | null; role?: Role },
): string {
  if (nameTaken(ctx, clubId, name.key)) throw new AppError('name.taken', { name: name.name })
  const id = newId()
  run(
    ctx.db,
    `INSERT INTO players (id, club_id, display_name, name_key, active, account_id, invited_email, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
    id,
    clubId,
    name.name,
    name.key,
    fields.accountId ?? null,
    fields.invitedEmail ?? null,
    fields.role ?? 'member',
    ctx.now,
    ctx.now,
  )
  return id
}

// ---------- Clubs ----------

export interface MyClub {
  id: string
  name: string
  role: Role
  playerName: string
}

export function myClubs(ctx: Ctx, accountId: string): MyClub[] {
  return all<MyClub>(
    ctx.db,
    `SELECT c.id, c.name, p.role, p.display_name AS playerName
     FROM players p JOIN clubs c ON c.id = p.club_id
     WHERE p.account_id = ? ORDER BY c.name COLLATE NOCASE, c.created_at`,
    accountId,
  )
}

export function createClub(
  ctx: Ctx,
  viewer: Viewer,
  input: { name: unknown; timeZone: unknown; playerName: unknown },
): string {
  const name = checkClubName(input.name)
  const timeZone = checkTimeZone(input.timeZone)
  const playerName = checkPlayerName(input.playerName)
  return tx(ctx.db, () => {
    if (!viewer.isOwner) {
      const created = get<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM clubs WHERE created_by = ?', viewer.accountId)!.n
      if (created >= ctx.config.maxClubsPerAccount) throw new AppError('club.limit', { max: ctx.config.maxClubsPerAccount })
    }
    const id = newId()
    run(
      ctx.db,
      `INSERT INTO clubs (id, name, time_zone, join_code, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      timeZone,
      newJoinCode(ctx),
      viewer.accountId,
      ctx.now,
      ctx.now,
    )
    insertPlayer(ctx, id, playerName, { accountId: viewer.accountId, role: 'admin' })
    return id
  })
}

// The platform owner creates a club whose first administrator joins by logging in with their email.
export function platformCreateClub(
  ctx: Ctx,
  viewer: Viewer,
  input: { name: unknown; timeZone: unknown; adminName: unknown; adminEmail: unknown },
): string {
  if (!viewer.isOwner) throw new AppError('auth.ownerOnly')
  const name = checkClubName(input.name)
  const timeZone = checkTimeZone(input.timeZone)
  const adminName = checkPlayerName(input.adminName)
  const adminEmail = checkOptionalEmail(input.adminEmail)
  if (!adminEmail) throw new AppError('email.invalid')
  return tx(ctx.db, () => {
    const id = newId()
    run(
      ctx.db,
      `INSERT INTO clubs (id, name, time_zone, join_code, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      timeZone,
      newJoinCode(ctx),
      viewer.accountId,
      ctx.now,
      ctx.now,
    )
    insertPlayer(ctx, id, adminName, { invitedEmail: adminEmail, role: 'admin' })
    return id
  })
}

export function platformClubs(ctx: Ctx, viewer: Viewer) {
  if (!viewer.isOwner) throw new AppError('auth.ownerOnly')
  const clubs = all<{ id: string; name: string; created_at: number; members: number }>(
    ctx.db,
    `SELECT c.id, c.name, c.created_at,
       (SELECT COUNT(*) FROM players p WHERE p.club_id = c.id AND p.account_id IS NOT NULL) AS members
     FROM clubs c ORDER BY c.created_at DESC`,
  )
  const admins = all<{ club_id: string; name: string; email: string | null; account_id: string | null }>(
    ctx.db,
    `SELECT p.club_id, p.display_name AS name, p.account_id, COALESCE(a.email, p.invited_email) AS email
     FROM players p LEFT JOIN accounts a ON a.id = p.account_id
     WHERE p.role = 'admin' AND (p.account_id IS NOT NULL OR p.invited_email IS NOT NULL)
     ORDER BY p.display_name`,
  )
  return clubs.map((club) => ({
    ...club,
    admins: admins
      .filter((a) => a.club_id === club.id)
      .map(({ name, email, account_id }) => ({ name, email, joined: account_id !== null })),
  }))
}

export function updateClub(ctx: Ctx, accountId: string, clubId: string, input: { name: unknown; timeZone: unknown }) {
  requireAdmin(ctx, accountId, clubId)
  const name = checkClubName(input.name)
  const timeZone = checkTimeZone(input.timeZone)
  run(ctx.db, 'UPDATE clubs SET name = ?, time_zone = ?, updated_at = ? WHERE id = ?', name, timeZone, ctx.now, clubId)
}

export function resetJoinCode(ctx: Ctx, accountId: string, clubId: string): string {
  requireAdmin(ctx, accountId, clubId)
  return tx(ctx.db, () => {
    const code = newJoinCode(ctx)
    run(ctx.db, 'UPDATE clubs SET join_code = ?, updated_at = ? WHERE id = ?', code, ctx.now, clubId)
    return code
  })
}

export function rememberClub(ctx: Ctx, accountId: string, clubId: string) {
  run(ctx.db, 'UPDATE accounts SET last_club_id = ? WHERE id = ? AND last_club_id IS NOT ?', clubId, accountId, clubId)
}

// ---------- Joining ----------

export interface JoinRequestRow {
  id: string
  club_id: string
  account_id: string
  requested_name: string
  status: 'pending' | 'approved' | 'declined' | 'cancelled'
  decided_by: string | null
  decided_at: number | null
  created_at: number
  /** The sign-up whose link the request was sent from, if any. */
  signup_id: string | null
}

export function clubByJoinCode(ctx: Ctx, code: string): ClubRow | undefined {
  return get<ClubRow>(ctx.db, 'SELECT * FROM clubs WHERE join_code = ?', String(code ?? '').trim().toUpperCase())
}

function latestRequest(ctx: Ctx, clubId: string, accountId: string): JoinRequestRow | undefined {
  return get<JoinRequestRow>(
    ctx.db,
    'SELECT * FROM join_requests WHERE club_id = ? AND account_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1',
    clubId,
    accountId,
  )
}

export type JoinState = 'member' | 'pending' | 'declined' | 'open'

// Where an account stands with a club, and the name to suggest when it asks to join.
export function joinState(ctx: Ctx, accountId: string, clubId: string) {
  let state: JoinState = 'open'
  let requestId: string | null = null
  let requestSignupId: string | null = null
  if (membership(ctx, accountId, clubId)) state = 'member'
  else {
    const last = latestRequest(ctx, clubId, accountId)
    if (last?.status === 'pending') {
      state = 'pending'
      requestId = last.id
      requestSignupId = last.signup_id
    } else if (last?.status === 'declined') state = 'declined'
  }
  // The name used most recently: a request to this club, else a player or request elsewhere.
  const suggestion = get<{ name: string }>(
    ctx.db,
    `SELECT name FROM (
       SELECT requested_name AS name, created_at AS at, CASE WHEN club_id = ? THEN 1 ELSE 0 END AS here
       FROM join_requests WHERE account_id = ?
       UNION ALL
       SELECT display_name, updated_at, 0 FROM players WHERE account_id = ?
     ) ORDER BY here DESC, at DESC LIMIT 1`,
    clubId,
    accountId,
    accountId,
  )
  return { state, requestId, requestSignupId, suggestedName: suggestion?.name ?? '' }
}

export function joinPage(ctx: Ctx, accountId: string, code: string) {
  const club = clubByJoinCode(ctx, code)
  return club ? { club: { id: club.id, name: club.name }, ...joinState(ctx, accountId, club.id) } : null
}

export function requestToJoin(ctx: Ctx, accountId: string, code: string, nameInput: unknown): string {
  return tx(ctx.db, () => {
    const club = clubByJoinCode(ctx, code)
    if (!club) throw new AppError('join.invalidLink')
    createJoinRequest(ctx, accountId, club.id, nameInput)
    return club.id
  })
}

export function createJoinRequest(
  ctx: Ctx,
  accountId: string,
  clubId: string,
  nameInput: unknown,
  signupId: string | null = null,
) {
  const name = checkPlayerName(nameInput)
  tx(ctx.db, () => {
    if (membership(ctx, accountId, clubId)) throw new AppError('join.alreadyMember')
    if (latestRequest(ctx, clubId, accountId)?.status === 'pending') throw new AppError('join.alreadyPending')
    const owner = get(
      ctx.db,
      'SELECT 1 FROM players WHERE club_id = ? AND name_key = ? AND active = 1 AND account_id IS NOT NULL',
      clubId,
      name.key,
    )
    if (owner) throw new AppError('join.nameTaken', { name: name.name })
    run(
      ctx.db,
      `INSERT INTO join_requests (id, club_id, account_id, requested_name, status, created_at, signup_id)
       VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
      newId(),
      clubId,
      accountId,
      name.name,
      ctx.now,
      signupId,
    )
  })
}

export function cancelJoinRequest(ctx: Ctx, accountId: string, requestId: string) {
  const changed = run(
    ctx.db,
    `UPDATE join_requests SET status = 'cancelled', decided_at = ? WHERE id = ? AND account_id = ? AND status = 'pending'`,
    ctx.now,
    requestId,
    accountId,
  )
  if (Number(changed.changes) === 0) throw new AppError('request.handled')
}

// Pending requests, and declined ones not followed by a newer request, for clubs the account is not in.
export function myJoinRequests(ctx: Ctx, accountId: string) {
  return all<{ id: string; clubId: string; clubName: string; status: 'pending' | 'declined' }>(
    ctx.db,
    `SELECT r.id, r.club_id AS clubId, c.name AS clubName, r.status
     FROM join_requests r JOIN clubs c ON c.id = r.club_id
     WHERE r.account_id = ? AND r.status IN ('pending', 'declined')
       AND NOT EXISTS (SELECT 1 FROM join_requests n WHERE n.club_id = r.club_id AND n.account_id = r.account_id
                       AND (n.created_at > r.created_at OR (n.created_at = r.created_at AND n.rowid > r.rowid)))
       AND NOT EXISTS (SELECT 1 FROM players p WHERE p.club_id = r.club_id AND p.account_id = r.account_id)
     ORDER BY r.created_at DESC`,
    accountId,
  )
}

export function pendingRequestCount(ctx: Ctx, clubId: string): number {
  return get<{ n: number }>(ctx.db, `SELECT COUNT(*) AS n FROM join_requests WHERE club_id = ? AND status = 'pending'`, clubId)!.n
}

export function listJoinRequests(ctx: Ctx, accountId: string, clubId: string) {
  requireAdmin(ctx, accountId, clubId)
  const requests = all<{
    id: string
    name: string
    email: string
    createdAt: number
    date: string | null
    start: string | null
    end: string | null
  }>(
    ctx.db,
    `SELECT r.id, r.requested_name AS name, a.email, r.created_at AS createdAt,
       s.date, s.start_time AS start, s.end_time AS end
     FROM join_requests r JOIN accounts a ON a.id = r.account_id LEFT JOIN signups s ON s.id = r.signup_id
     WHERE r.club_id = ? AND r.status = 'pending' ORDER BY r.created_at`,
    clubId,
  )
  const unlinked = all<{ id: string; name: string; key: string; active: number }>(
    ctx.db,
    `SELECT id, display_name AS name, name_key AS key, active FROM players
     WHERE club_id = ? AND account_id IS NULL ORDER BY active DESC, display_name COLLATE NOCASE`,
    clubId,
  )
  return requests.map(({ date, start, end, ...request }) => {
    const key = request.name.toLowerCase()
    const match = unlinked.find((p) => p.active && p.key === key) ?? null
    return {
      ...request,
      signup: date && start && end ? { date, start, end } : null,
      match: match ? { id: match.id, name: match.name } : null,
      candidates: unlinked,
    }
  })
}

function pendingRequest(ctx: Ctx, accountId: string, requestId: string) {
  const request = get<JoinRequestRow>(ctx.db, 'SELECT * FROM join_requests WHERE id = ?', requestId)
  if (!request) throw new AppError('request.handled')
  requireAdmin(ctx, accountId, request.club_id)
  if (request.status !== 'pending') throw new AppError('request.handled')
  return request
}

function decide(ctx: Ctx, requestId: string, accountId: string, status: 'approved' | 'declined') {
  run(
    ctx.db,
    'UPDATE join_requests SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?',
    status,
    accountId,
    ctx.now,
    requestId,
  )
}

export function approveAsNewPlayer(ctx: Ctx, accountId: string, requestId: string, nameInput: unknown) {
  const name = checkPlayerName(nameInput)
  tx(ctx.db, () => {
    const request = pendingRequest(ctx, accountId, requestId)
    if (!membership(ctx, request.account_id, request.club_id)) {
      insertPlayer(ctx, request.club_id, name, { accountId: request.account_id })
    }
    decide(ctx, requestId, accountId, 'approved')
    signUpFromRequest(ctx, request)
  })
}

export function approveAsExistingPlayer(ctx: Ctx, accountId: string, requestId: string, playerId: string) {
  tx(ctx.db, () => {
    const request = pendingRequest(ctx, accountId, requestId)
    const player = playerById(ctx, playerId)
    if (!player || player.club_id !== request.club_id) throw new AppError('player.notFound')
    if (player.account_id) throw new AppError('player.hasAccount', { name: player.display_name })
    if (!membership(ctx, request.account_id, request.club_id)) {
      run(
        ctx.db,
        `UPDATE players SET account_id = ?, invited_email = NULL, role = 'member', updated_at = ? WHERE id = ?`,
        request.account_id,
        ctx.now,
        playerId,
      )
    }
    decide(ctx, requestId, accountId, 'approved')
    signUpFromRequest(ctx, request)
  })
}

export function declineRequest(ctx: Ctx, accountId: string, requestId: string) {
  tx(ctx.db, () => {
    pendingRequest(ctx, accountId, requestId)
    decide(ctx, requestId, accountId, 'declined')
  })
}

// ---------- Players ----------

export interface PlayerListItem {
  id: string
  name: string
  active: boolean
  role: Role
  status: 'account' | 'invited' | 'none'
  email: string | null
  isMe: boolean
  matchCount: number
}

export function listPlayers(ctx: Ctx, accountId: string, clubId: string): PlayerListItem[] {
  requireAdmin(ctx, accountId, clubId)
  const rows = all<PlayerRow & { email: string | null; match_count: number }>(
    ctx.db,
    `SELECT p.*, a.email,
       (SELECT COUNT(*) FROM match_players mp WHERE mp.player_id = p.id) AS match_count
     FROM players p LEFT JOIN accounts a ON a.id = p.account_id
     WHERE p.club_id = ? ORDER BY p.active DESC, p.display_name COLLATE NOCASE`,
    clubId,
  )
  return rows.map(toListItem(accountId))
}

function toListItem(accountId: string) {
  return (row: PlayerRow & { email: string | null; match_count: number }): PlayerListItem => ({
    id: row.id,
    name: row.display_name,
    active: row.active === 1,
    role: row.role,
    status: row.account_id ? 'account' : row.invited_email ? 'invited' : 'none',
    email: row.account_id ? row.email : row.invited_email,
    isMe: row.account_id === accountId,
    matchCount: row.match_count,
  })
}

export function playerDetail(ctx: Ctx, accountId: string, playerId: string): PlayerListItem & { clubId: string } {
  const player = playerById(ctx, playerId)
  if (!player) throw new AppError('player.notFound')
  requireAdmin(ctx, accountId, player.club_id)
  const row = get<PlayerRow & { email: string | null; match_count: number }>(
    ctx.db,
    `SELECT p.*, a.email, (SELECT COUNT(*) FROM match_players mp WHERE mp.player_id = p.id) AS match_count
     FROM players p LEFT JOIN accounts a ON a.id = p.account_id WHERE p.id = ?`,
    playerId,
  )!
  return { ...toListItem(accountId)(row), clubId: player.club_id }
}

function checkInviteEmail(ctx: Ctx, clubId: string, email: string | null, exceptPlayerId: string | null) {
  if (!email) return
  const invited = get(
    ctx.db,
    'SELECT 1 FROM players WHERE club_id = ? AND invited_email = ? AND id IS NOT ?',
    clubId,
    email,
    exceptPlayerId,
  )
  if (invited) throw new AppError('email.invitedAlready')
  const member = get(
    ctx.db,
    'SELECT 1 FROM players p JOIN accounts a ON a.id = p.account_id WHERE p.club_id = ? AND a.email = ?',
    clubId,
    email,
  )
  if (member) throw new AppError('email.alreadyMember')
}

// An email that already has an account becomes a member at once, without logging in again.
function linkRegistered(ctx: Ctx, email: string | null) {
  const account = email ? get<{ id: string; email: string }>(ctx.db, 'SELECT id, email FROM accounts WHERE email = ?', email) : null
  if (account) linkInvitations(ctx, account)
}

export function addPlayer(ctx: Ctx, accountId: string, clubId: string, input: { name: unknown; email?: unknown }) {
  const name = checkPlayerName(input.name)
  const email = checkOptionalEmail(input.email)
  return tx(ctx.db, () => {
    requireAdmin(ctx, accountId, clubId)
    checkInviteEmail(ctx, clubId, email, null)
    const id = insertPlayer(ctx, clubId, name, { invitedEmail: email })
    linkRegistered(ctx, email)
    return { id, name: name.name }
  })
}

export function renamePlayer(ctx: Ctx, accountId: string, playerId: string, nameInput: unknown) {
  const name = checkPlayerName(nameInput)
  tx(ctx.db, () => {
    const player = playerById(ctx, playerId)
    if (!player) throw new AppError('player.notFound')
    const { me } = requireMember(ctx, accountId, player.club_id)
    if (me.role !== 'admin' && me.id !== player.id) throw new AppError('auth.adminOnly')
    if (player.active && nameTaken(ctx, player.club_id, name.key, player.id)) {
      throw new AppError('name.taken', { name: name.name })
    }
    run(
      ctx.db,
      'UPDATE players SET display_name = ?, name_key = ?, updated_at = ? WHERE id = ?',
      name.name,
      name.key,
      ctx.now,
      playerId,
    )
  })
}

export function setPlayerEmail(ctx: Ctx, accountId: string, playerId: string, emailInput: unknown) {
  const email = checkOptionalEmail(emailInput)
  tx(ctx.db, () => {
    const player = playerById(ctx, playerId)
    if (!player) throw new AppError('player.notFound')
    requireAdmin(ctx, accountId, player.club_id)
    if (player.account_id) throw new AppError('player.emailLocked')
    checkInviteEmail(ctx, player.club_id, email, player.id)
    run(ctx.db, 'UPDATE players SET invited_email = ?, updated_at = ? WHERE id = ?', email, ctx.now, playerId)
    linkRegistered(ctx, email)
  })
}

export function setPlayerActive(ctx: Ctx, accountId: string, playerId: string, active: boolean) {
  tx(ctx.db, () => {
    const player = playerById(ctx, playerId)
    if (!player) throw new AppError('player.notFound')
    requireAdmin(ctx, accountId, player.club_id)
    if (active && !player.active && nameTaken(ctx, player.club_id, player.name_key, player.id)) {
      throw new AppError('name.taken', { name: player.display_name })
    }
    run(ctx.db, 'UPDATE players SET active = ?, updated_at = ? WHERE id = ?', active ? 1 : 0, ctx.now, playerId)
    if (!active) dropFromUpcomingSignups(ctx, player)
  })
}

export function setAdmin(ctx: Ctx, accountId: string, playerId: string, admin: boolean) {
  tx(ctx.db, () => {
    const player = playerById(ctx, playerId)
    if (!player) throw new AppError('player.notFound')
    requireAdmin(ctx, accountId, player.club_id)
    if (!player.account_id) throw new AppError('player.noAccount')
    if (!admin && player.role === 'admin' && adminCount(ctx, player.club_id) <= 1) throw new AppError('admin.last')
    run(ctx.db, 'UPDATE players SET role = ?, updated_at = ? WHERE id = ?', admin ? 'admin' : 'member', ctx.now, playerId)
  })
}

function unlink(ctx: Ctx, player: PlayerRow) {
  if (!player.account_id) throw new AppError('player.noAccount')
  if (player.role === 'admin' && adminCount(ctx, player.club_id) <= 1) throw new AppError('admin.last')
  run(ctx.db, `UPDATE players SET account_id = NULL, role = 'member', updated_at = ? WHERE id = ?`, ctx.now, player.id)
  run(ctx.db, 'UPDATE accounts SET last_club_id = NULL WHERE id = ? AND last_club_id = ?', player.account_id, player.club_id)
  dropFromUpcomingSignups(ctx, player)
}

export function removeMember(ctx: Ctx, accountId: string, playerId: string) {
  tx(ctx.db, () => {
    const player = playerById(ctx, playerId)
    if (!player) throw new AppError('player.notFound')
    requireAdmin(ctx, accountId, player.club_id)
    unlink(ctx, player)
  })
}

export function leaveClub(ctx: Ctx, accountId: string, clubId: string) {
  tx(ctx.db, () => {
    const { me } = requireMember(ctx, accountId, clubId)
    unlink(ctx, me)
  })
}

function sharedSession(ctx: Ctx, a: string, b: string): boolean {
  return !!get(
    ctx.db,
    `SELECT 1 FROM session_players x JOIN session_players y ON y.session_id = x.session_id
     WHERE x.player_id = ? AND y.player_id = ?`,
    a,
    b,
  )
}

export function mergePreview(ctx: Ctx, accountId: string, sourceId: string, targetId: string) {
  const source = playerDetail(ctx, accountId, sourceId)
  const target = playerDetail(ctx, accountId, targetId)
  if (source.clubId !== target.clubId || source.id === target.id) throw new AppError('player.notFound')
  let problem: string | null = null
  if (source.status === 'account' && target.status === 'account') problem = 'merge.bothAccounts'
  else if (sharedSession(ctx, sourceId, targetId)) problem = 'merge.sameSession'
  return { source, target, problem, resultMatches: source.matchCount + target.matchCount }
}

// Moves the source player's account and matches to the target player, then removes the source.
export function mergePlayers(ctx: Ctx, accountId: string, sourceId: string, targetId: string) {
  tx(ctx.db, () => {
    const preview = mergePreview(ctx, accountId, sourceId, targetId)
    if (preview.problem) throw new AppError(preview.problem)
    const source = playerById(ctx, sourceId)!
    const target = playerById(ctx, targetId)!
    if (source.account_id) {
      run(ctx.db, 'UPDATE players SET account_id = NULL WHERE id = ?', source.id)
      run(
        ctx.db,
        'UPDATE players SET account_id = ?, role = ?, invited_email = NULL, updated_at = ? WHERE id = ?',
        source.account_id,
        source.role,
        ctx.now,
        target.id,
      )
    } else if (source.invited_email && !target.account_id && !target.invited_email) {
      const email = source.invited_email
      run(ctx.db, 'UPDATE players SET invited_email = NULL WHERE id = ?', source.id)
      run(ctx.db, 'UPDATE players SET invited_email = ?, updated_at = ? WHERE id = ?', email, ctx.now, target.id)
    }
    run(ctx.db, 'UPDATE session_players SET player_id = ? WHERE player_id = ?', target.id, source.id)
    run(ctx.db, 'UPDATE match_players SET player_id = ? WHERE player_id = ?', target.id, source.id)
    mergeSignupEntries(ctx, source.id, target.id)
    for (const column of ['a1', 'a2', 'b1', 'b2']) {
      run(ctx.db, `UPDATE matches SET ${column} = ? WHERE ${column} = ?`, target.id, source.id)
    }
    run(ctx.db, 'DELETE FROM players WHERE id = ?', source.id)
  })
}

export function playerNames(ctx: Ctx, clubId: string): Record<string, string> {
  const rows = all<{ id: string; display_name: string }>(
    ctx.db,
    'SELECT id, display_name FROM players WHERE club_id = ?',
    clubId,
  )
  return Object.fromEntries(rows.map((r) => [r.id, r.display_name]))
}

export function activePlayers(ctx: Ctx, accountId: string, clubId: string) {
  requireAdmin(ctx, accountId, clubId)
  return all<{ id: string; name: string }>(
    ctx.db,
    `SELECT id, display_name AS name FROM players WHERE club_id = ? AND active = 1 ORDER BY display_name COLLATE NOCASE`,
    clubId,
  )
}

// ---------- Sign-ups of players who leave or are merged ----------

// Takes a player off every sign-up of their club whose start time has not passed.
export function dropFromUpcomingSignups(ctx: Ctx, player: PlayerRow) {
  const club = clubById(ctx, player.club_id)
  if (!club) return
  run(
    ctx.db,
    `DELETE FROM signup_entries WHERE player_id = ? AND signup_id IN
       (SELECT id FROM signups WHERE club_id = ? AND (date || ' ' || start_time) > ?)`,
    player.id,
    club.id,
    dateTimeIn(club.time_zone, ctx.now),
  )
}

// Moves a merged player's sign-ups to the target; where both were on one, the earlier entry stays.
export function mergeSignupEntries(ctx: Ctx, sourceId: string, targetId: string) {
  const entries = all<{ signup_id: string; seq: number }>(
    ctx.db,
    'SELECT signup_id, seq FROM signup_entries WHERE player_id = ?',
    sourceId,
  )
  for (const entry of entries) {
    const target = get<{ seq: number }>(
      ctx.db,
      'SELECT seq FROM signup_entries WHERE signup_id = ? AND player_id = ?',
      entry.signup_id,
      targetId,
    )
    if (target) {
      if (entry.seq < target.seq) {
        run(ctx.db, 'UPDATE signup_entries SET seq = ? WHERE signup_id = ? AND player_id = ?', entry.seq, entry.signup_id, targetId)
      }
      run(ctx.db, 'DELETE FROM signup_entries WHERE signup_id = ? AND player_id = ?', entry.signup_id, sourceId)
    } else {
      run(ctx.db, 'UPDATE signup_entries SET player_id = ? WHERE signup_id = ? AND player_id = ?', targetId, entry.signup_id, sourceId)
    }
  }
}

import { dateTimeIn, isValidDate, todayIn } from '@/lib/domain/format'
import { myNextMatch, playOrder, type MyNext } from '@/lib/domain/homeCard'
import { MAX_TITLE_LENGTH, validateName } from '@/lib/domain/names'
import { validateSchedule, formatFor, playerCountOf, type ScheduledMatch } from '@/lib/domain/schedule'
import { validateScores, type Side } from '@/lib/domain/scores'
import { computeStandings, type StandingRow } from '@/lib/domain/standings'
import { playerNames, requireAdmin, requireMember, pendingRequestCount, type PlayerRow } from './clubs'
import { MINUTE, type Ctx } from './context'
import { all, get, newId, run, tx } from './db'
import { AppError } from './errors'

export const PAGE_SIZE = 20

// How long after `Confirm and Start` a session ends by itself (see endExpiredSessions).
export const AUTO_END_AFTER = 12 * 60 * MINUTE

export interface SessionRow {
  id: string
  club_id: string
  title: string
  date: string
  format: string
  status: 'active' | 'completed'
  current_match_number: number | null
  created_by: string
  created_at: number
  updated_at: number
  ended_automatically: number
  signup_id: string | null
}

export interface MatchRow {
  id: string
  club_id: string
  session_id: string
  session_title: string
  match_date: string
  match_number: number
  a1: string
  a2: string
  b1: string
  b2: string
  score_a: number | null
  score_b: number | null
  winner: Side | null
  status: 'pending' | 'current' | 'finished'
  version: number
  recorded_by: string | null
  recorded_at: number | null
  created_at: number
  updated_at: number
}

export interface MatchView {
  id: string
  sessionId: string
  sessionTitle: string
  date: string
  number: number
  matchCount: number
  teamA: [string, string]
  teamB: [string, string]
  scoreA: number | null
  scoreB: number | null
  winner: Side | null
  status: MatchRow['status']
  /** Not played yet and moved to later: it comes right after the current match. */
  later: boolean
  version: number
}

function toView(row: MatchRow, matchCount: number, currentMatchNumber: number | null = null): MatchView {
  return {
    id: row.id,
    sessionId: row.session_id,
    sessionTitle: row.session_title,
    date: row.match_date,
    number: row.match_number,
    matchCount,
    teamA: [row.a1, row.a2],
    teamB: [row.b1, row.b2],
    scoreA: row.score_a,
    scoreB: row.score_b,
    winner: row.winner,
    status: row.status,
    later: row.status === 'pending' && currentMatchNumber !== null && row.match_number < currentMatchNumber,
    version: row.version,
  }
}

function checkTitle(input: unknown): string {
  const check = validateName(input, MAX_TITLE_LENGTH)
  if (!check.ok) throw new AppError(check.error === 'name.required' ? 'title.required' : 'title.tooLong')
  return check.name
}

function checkDate(input: unknown): string {
  const value = String(input ?? '').trim()
  if (!isValidDate(value)) throw new AppError('date.invalid')
  return value
}

function sessionById(ctx: Ctx, sessionId: string): SessionRow | undefined {
  return get<SessionRow>(ctx.db, 'SELECT * FROM sessions WHERE id = ?', sessionId)
}

function matchCountOf(ctx: Ctx, sessionId: string): number {
  return get<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM matches WHERE session_id = ?', sessionId)!.n
}

// ---------- Creating sessions ----------

// What New Session starts with: each date's session titles, for the suggested title; for
// Play Again the players of an earlier session of the club who are still in it; and for
// Start Session the date of a sign-up and the active players on its list, not those waiting.
// The new session belongs to the sign-up it starts from, and Play Again on the date of the
// earlier session's sign-up keeps it in that sign-up.
export function newSessionStart(
  ctx: Ctx,
  accountId: string,
  clubId: string,
  fromSessionId?: string,
  fromSignupId?: string,
): { titlesByDate: Record<string, string[]>; selected: string[]; date?: string; signupId?: string } {
  const { club } = requireAdmin(ctx, accountId, clubId)
  const signup = fromSignupId
    ? get<{ id: string; date: string; spots: number }>(
        ctx.db,
        'SELECT id, date, spots FROM signups WHERE id = ? AND club_id = ?',
        fromSignupId,
        clubId,
      )
    : undefined
  const titlesByDate: Record<string, string[]> = {}
  for (const row of all<{ date: string; title: string }>(ctx.db, 'SELECT date, title FROM sessions WHERE club_id = ?', clubId)) {
    titlesByDate[row.date] ??= []
    titlesByDate[row.date].push(row.title)
  }
  if (signup) {
    const listed = all<{ player_id: string }>(
      ctx.db,
      `SELECT e.player_id FROM (SELECT player_id FROM signup_entries WHERE signup_id = ? ORDER BY seq LIMIT ?) e
       JOIN players p ON p.id = e.player_id WHERE p.active = 1`,
      signup.id,
      signup.spots,
    ).map((r) => r.player_id)
    return { titlesByDate, selected: listed, date: signup.date, signupId: signup.id }
  }
  const selected = fromSessionId
    ? all<{ player_id: string }>(
        ctx.db,
        `SELECT sp.player_id FROM session_players sp JOIN sessions s ON s.id = sp.session_id
         JOIN players p ON p.id = sp.player_id
         WHERE s.id = ? AND s.club_id = ? AND p.active = 1 ORDER BY sp.position`,
        fromSessionId,
        clubId,
      ).map((r) => r.player_id)
    : []
  const sameDay = fromSessionId
    ? get<{ id: string }>(
        ctx.db,
        `SELECT g.id FROM sessions s JOIN signups g ON g.id = s.signup_id
         WHERE s.id = ? AND s.club_id = ? AND g.date = ?`,
        fromSessionId,
        clubId,
        todayIn(club.time_zone, ctx.now),
      )
    : undefined
  return { titlesByDate, selected, signupId: sameDay?.id }
}

export function confirmSession(
  ctx: Ctx,
  accountId: string,
  clubId: string,
  input: { title: unknown; date: unknown; playerIds: unknown; schedule: unknown; signupId?: unknown },
): string {
  const title = checkTitle(input.title)
  const date = checkDate(input.date)
  const playerIds = Array.isArray(input.playerIds) ? input.playerIds.map(String) : []
  const format = formatFor(playerIds.length)
  if (!format || new Set(playerIds).size !== playerIds.length) throw new AppError('session.playerCount')
  const check = validateSchedule(playerIds, input.schedule)
  if (!check.ok) throw new AppError('session.invalidSchedule')
  const schedule = input.schedule as ScheduledMatch[]

  return tx(ctx.db, () => {
    requireAdmin(ctx, accountId, clubId)
    const placeholders = playerIds.map(() => '?').join(',')
    const players = all<PlayerRow>(
      ctx.db,
      `SELECT * FROM players WHERE club_id = ? AND active = 1 AND id IN (${placeholders})`,
      clubId,
      ...playerIds,
    )
    if (players.length !== playerIds.length) throw new AppError('session.playersChanged')
    const signupId = signupToJoin(ctx, clubId, input.signupId)

    const sessionId = newId()
    run(
      ctx.db,
      `INSERT INTO sessions (id, club_id, title, date, format, status, current_match_number, signup_id, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'active', 1, ?, ?, ?, ?)`,
      sessionId,
      clubId,
      title,
      date,
      format.id,
      signupId,
      accountId,
      ctx.now,
      ctx.now,
    )
    playerIds.forEach((playerId, index) => {
      run(ctx.db, 'INSERT INTO session_players (session_id, player_id, position) VALUES (?, ?, ?)', sessionId, playerId, index)
    })
    schedule.forEach((match, index) => {
      const matchId = newId()
      run(
        ctx.db,
        `INSERT INTO matches (id, club_id, session_id, session_title, match_date, match_number, a1, a2, b1, b2, status, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        matchId,
        clubId,
        sessionId,
        title,
        date,
        index + 1,
        match.teamA[0],
        match.teamA[1],
        match.teamB[0],
        match.teamB[1],
        index === 0 ? 'current' : 'pending',
        ctx.now,
        ctx.now,
      )
      for (const [side, team] of [
        ['A', match.teamA],
        ['B', match.teamB],
      ] as const) {
        for (const playerId of team) {
          run(ctx.db, 'INSERT INTO match_players (match_id, player_id, side) VALUES (?, ?, ?)', matchId, playerId, side)
        }
      }
    })
    return sessionId
  })
}

// The sign-up a new session belongs to. One deleted in the meantime is left out, as if it had
// been deleted just after: the session is independent. A sign-up has one active session at a
// time, so a second administrator starting one at the same moment is refused.
function signupToJoin(ctx: Ctx, clubId: string, input: unknown): string | null {
  const id = typeof input === 'string' ? input : ''
  if (!id || !get(ctx.db, 'SELECT 1 FROM signups WHERE id = ? AND club_id = ?', id, clubId)) return null
  if (get(ctx.db, `SELECT 1 FROM sessions WHERE signup_id = ? AND status = 'active'`, id)) {
    throw new AppError('session.signupLive')
  }
  return id
}

export function editSession(ctx: Ctx, accountId: string, sessionId: string, input: { title: unknown; date: unknown }) {
  const title = checkTitle(input.title)
  const date = checkDate(input.date)
  tx(ctx.db, () => {
    const session = sessionById(ctx, sessionId)
    if (!session) throw new AppError('session.notFound')
    requireAdmin(ctx, accountId, session.club_id)
    run(ctx.db, 'UPDATE sessions SET title = ?, date = ?, updated_at = ? WHERE id = ?', title, date, ctx.now, sessionId)
    run(ctx.db, 'UPDATE matches SET session_title = ?, match_date = ? WHERE session_id = ?', title, date, sessionId)
  })
}

// ---------- Scores ----------

function loadMatchForAdmin(ctx: Ctx, accountId: string, matchId: string) {
  const match = get<MatchRow>(ctx.db, 'SELECT * FROM matches WHERE id = ?', matchId)
  // Unplayed matches are removed only when their session ends. The data keeps the message
  // on screen while the page refreshes to show the ended session.
  if (!match) throw new AppError('match.sessionEnded', {}, {})
  requireAdmin(ctx, accountId, match.club_id)
  return match
}

function staleError(ctx: Ctx, match: MatchRow): AppError {
  return new AppError('match.stale', {}, toView(match, matchCountOf(ctx, match.session_id)))
}

// A page that still shows a match as current after it was moved to later.
function notCurrentError(): AppError {
  return new AppError('match.notCurrent', {}, {})
}

// Saves the current match's final score and opens the next match, all or nothing. The next
// match is the earliest unplayed one, so a match moved to later is played right after this one.
export function saveResult(
  ctx: Ctx,
  accountId: string,
  input: { matchId: string; scoreA: unknown; scoreB: unknown; expectedVersion: number },
) {
  const scores = validateScores(input.scoreA, input.scoreB)
  return tx(ctx.db, () => {
    const match = loadMatchForAdmin(ctx, accountId, input.matchId)
    if (match.status === 'pending') throw notCurrentError()
    if (match.version !== input.expectedVersion) throw staleError(ctx, match)
    if (match.status !== 'current') throw notCurrentError()
    if (!scores.ok) throw new AppError(scores.error)
    run(
      ctx.db,
      `UPDATE matches SET score_a = ?, score_b = ?, winner = ?, status = 'finished', version = version + 1,
       recorded_by = ?, recorded_at = ?, updated_at = ? WHERE id = ?`,
      scores.scoreA,
      scores.scoreB,
      scores.winner,
      accountId,
      ctx.now,
      ctx.now,
      match.id,
    )
    const next = get<{ id: string; match_number: number }>(
      ctx.db,
      `SELECT id, match_number FROM matches WHERE session_id = ? AND status = 'pending' ORDER BY match_number LIMIT 1`,
      match.session_id,
    )
    if (next) {
      run(ctx.db, `UPDATE matches SET status = 'current', updated_at = ? WHERE id = ?`, ctx.now, next.id)
      run(
        ctx.db,
        'UPDATE sessions SET current_match_number = ?, updated_at = ? WHERE id = ?',
        next.match_number,
        ctx.now,
        match.session_id,
      )
    } else {
      run(
        ctx.db,
        `UPDATE sessions SET status = 'completed', current_match_number = NULL, updated_at = ? WHERE id = ?`,
        ctx.now,
        match.session_id,
      )
    }
    return { sessionId: match.session_id, completed: !next }
  })
}

// Plays the current match later, for example while one of its players is on a call. The next
// unplayed match becomes current (after the last one, the earliest unplayed). The moved match
// comes back as soon as the new current match is scored.
export function postponeMatch(ctx: Ctx, accountId: string, input: { matchId: string }) {
  return tx(ctx.db, () => {
    const match = loadMatchForAdmin(ctx, accountId, input.matchId)
    if (match.status !== 'current') throw notCurrentError()
    const next = get<{ id: string; match_number: number }>(
      ctx.db,
      `SELECT id, match_number FROM matches WHERE session_id = ? AND status = 'pending'
       ORDER BY match_number > ? DESC, match_number LIMIT 1`,
      match.session_id,
      match.match_number,
    )
    if (!next) throw new AppError('match.lastUnplayed')
    run(ctx.db, `UPDATE matches SET status = 'pending', updated_at = ? WHERE id = ?`, ctx.now, match.id)
    run(ctx.db, `UPDATE matches SET status = 'current', updated_at = ? WHERE id = ?`, ctx.now, next.id)
    run(
      ctx.db,
      'UPDATE sessions SET current_match_number = ?, updated_at = ? WHERE id = ?',
      next.match_number,
      ctx.now,
      match.session_id,
    )
    return { sessionId: match.session_id, matchNumber: match.match_number, nextMatchNumber: next.match_number }
  })
}

export function correctResult(
  ctx: Ctx,
  accountId: string,
  input: { matchId: string; scoreA: unknown; scoreB: unknown; expectedVersion: number },
) {
  const scores = validateScores(input.scoreA, input.scoreB)
  return tx(ctx.db, () => {
    const match = loadMatchForAdmin(ctx, accountId, input.matchId)
    if (match.version !== input.expectedVersion) throw staleError(ctx, match)
    if (match.status !== 'finished') throw new AppError('match.notFinished')
    if (!scores.ok) throw new AppError(scores.error)
    run(
      ctx.db,
      `UPDATE matches SET score_a = ?, score_b = ?, winner = ?, version = version + 1,
       recorded_by = ?, updated_at = ? WHERE id = ?`,
      scores.scoreA,
      scores.scoreB,
      scores.winner,
      accountId,
      ctx.now,
      match.id,
    )
    return { sessionId: match.session_id }
  })
}

function finishedCount(ctx: Ctx, sessionId: string): number {
  return get<{ n: number }>(
    ctx.db,
    `SELECT COUNT(*) AS n FROM matches WHERE session_id = ? AND status = 'finished'`,
    sessionId,
  )!.n
}

// Removes the unplayed matches and completes the session; finished matches still count.
function completeSession(ctx: Ctx, sessionId: string, automatically: boolean) {
  run(ctx.db, `DELETE FROM matches WHERE session_id = ? AND status <> 'finished'`, sessionId)
  run(
    ctx.db,
    `UPDATE sessions SET status = 'completed', current_match_number = NULL, ended_automatically = ?, updated_at = ?
     WHERE id = ?`,
    automatically ? 1 : 0,
    ctx.now,
    sessionId,
  )
}

export function endSession(ctx: Ctx, accountId: string, sessionId: string) {
  tx(ctx.db, () => {
    const session = sessionById(ctx, sessionId)
    if (!session) throw new AppError('session.notFound')
    requireAdmin(ctx, accountId, session.club_id)
    if (session.status !== 'active') throw new AppError('session.notActive')
    if (finishedCount(ctx, sessionId) === 0) throw new AppError('session.noFinished')
    completeSession(ctx, sessionId, false)
  })
}

// Ends the sessions of the account's clubs that are still active 12 hours after they started,
// for nights when court time ran out and nobody tapped End Session. Each ends like End Session;
// one with no finished match is deleted instead, as nothing was played. Runs whenever a member
// uses the app, before they see any session, so no background job is needed.
export function endExpiredSessions(ctx: Ctx, accountId: string): number {
  const due = all<{ id: string }>(
    ctx.db,
    `SELECT s.id FROM sessions s JOIN players p ON p.club_id = s.club_id
     WHERE p.account_id = ? AND s.status = 'active' AND s.created_at <= ?`,
    accountId,
    ctx.now - AUTO_END_AFTER,
  )
  for (const { id } of due) {
    tx(ctx.db, () => {
      // Another request may have ended it in the meantime.
      if (sessionById(ctx, id)?.status !== 'active') return
      if (finishedCount(ctx, id) === 0) run(ctx.db, 'DELETE FROM sessions WHERE id = ?', id)
      else completeSession(ctx, id, true)
    })
  }
  return due.length
}

export function deleteSession(ctx: Ctx, accountId: string, sessionId: string): string {
  return tx(ctx.db, () => {
    const session = sessionById(ctx, sessionId)
    if (!session) throw new AppError('session.notFound')
    requireAdmin(ctx, accountId, session.club_id)
    if (session.status !== 'active') throw new AppError('session.notActive')
    if (finishedCount(ctx, sessionId) > 0) throw new AppError('session.hasFinished')
    run(ctx.db, 'DELETE FROM sessions WHERE id = ?', sessionId)
    return session.club_id
  })
}

// ---------- Reading ----------

export function listSessions(ctx: Ctx, accountId: string, clubId: string, page: number) {
  requireMember(ctx, accountId, clubId)
  const total = get<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM sessions WHERE club_id = ?', clubId)!.n
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages)
  const rows = all<SessionRow & { match_count: number; finished: number }>(
    ctx.db,
    `SELECT s.*,
       (SELECT COUNT(*) FROM matches m WHERE m.session_id = s.id) AS match_count,
       (SELECT COUNT(*) FROM matches m WHERE m.session_id = s.id AND m.status = 'finished') AS finished
     FROM sessions s WHERE s.club_id = ?
     ORDER BY s.status = 'active' DESC, s.date DESC, s.created_at DESC LIMIT ? OFFSET ?`,
    clubId,
    PAGE_SIZE,
    (current - 1) * PAGE_SIZE,
  )
  return {
    page: current,
    pages,
    sessions: rows.map((row) => ({
      id: row.id,
      title: row.title,
      date: row.date,
      status: row.status,
      currentMatchNumber: row.current_match_number,
      matchCount: row.match_count,
      finished: row.finished,
      playerCount: playerCountOf(row.format),
    })),
  }
}

export interface SessionDetail {
  session: {
    id: string
    clubId: string
    title: string
    date: string
    status: SessionRow['status']
    playerCount: number
    matchCount: number
    currentMatchNumber: number | null
    /** While active: when it ends by itself, as YYYY-MM-DD HH:mm in the club's time zone. */
    endsAt: string | null
    endedAutomatically: boolean
    /** The sign-up the session belongs to, if any. */
    signup: { id: string; date: string; start: string; end: string; venue: string } | null
  }
  names: Record<string, string>
  players: string[]
  matches: MatchView[]
  standings: StandingRow[]
  standingsAfter: number | null
  isAdmin: boolean
  myPlayerId: string
}

export function sessionDetail(ctx: Ctx, accountId: string, sessionId: string): SessionDetail {
  const session = sessionById(ctx, sessionId)
  if (!session) throw new AppError('session.notFound')
  let me: PlayerRow
  let timeZone: string
  try {
    const member = requireMember(ctx, accountId, session.club_id)
    me = member.me
    timeZone = member.club.time_zone
  } catch {
    throw new AppError('session.notFound')
  }
  const players = all<{ player_id: string }>(
    ctx.db,
    'SELECT player_id FROM session_players WHERE session_id = ? ORDER BY position',
    sessionId,
  ).map((r) => r.player_id)
  const rows = all<MatchRow>(ctx.db, 'SELECT * FROM matches WHERE session_id = ? ORDER BY match_number', sessionId)
  const matches = rows.map((row) => toView(row, rows.length, session.current_match_number))
  const finished = matches.filter((m) => m.status === 'finished')
  const signup = session.signup_id
    ? get<{ id: string; date: string; start: string; end: string; venue: string }>(
        ctx.db,
        'SELECT id, date, start_time AS start, end_time AS "end", venue FROM signups WHERE id = ?',
        session.signup_id,
      )
    : undefined
  return {
    session: {
      id: session.id,
      clubId: session.club_id,
      title: session.title,
      date: session.date,
      status: session.status,
      playerCount: players.length,
      matchCount: rows.length,
      currentMatchNumber: session.current_match_number,
      endsAt: session.status === 'active' ? dateTimeIn(timeZone, session.created_at + AUTO_END_AFTER) : null,
      endedAutomatically: session.ended_automatically === 1,
      signup: signup ? { ...signup } : null,
    },
    names: playerNames(ctx, session.club_id),
    players,
    matches,
    standings: computeStandings(players, matches),
    standingsAfter: finished.length ? Math.max(...finished.map((m) => m.number)) : null,
    isAdmin: me.role === 'admin',
    myPlayerId: me.id,
  }
}

export function myMatches(ctx: Ctx, accountId: string, clubId: string) {
  const { me } = requireMember(ctx, accountId, clubId)
  // In the order they will be played: the current match first, then the others by number.
  const rows = all<MatchRow & { match_count: number; current_match_number: number | null }>(
    ctx.db,
    `SELECT m.*, s.current_match_number,
       (SELECT COUNT(*) FROM matches x WHERE x.session_id = m.session_id) AS match_count
     FROM match_players mp JOIN matches m ON m.id = mp.match_id JOIN sessions s ON s.id = m.session_id
     WHERE mp.player_id = ? AND m.status IN ('pending', 'current')
     ORDER BY m.match_date, s.created_at, m.status = 'current' DESC, m.match_number`,
    me.id,
  )
  return {
    myPlayerId: me.id,
    names: playerNames(ctx, clubId),
    matches: rows.map((r) => toView(r, r.match_count, r.current_match_number)),
  }
}

export function myHistory(ctx: Ctx, accountId: string, clubId: string, offset = 0) {
  const { me } = requireMember(ctx, accountId, clubId)
  const start = Math.max(0, Math.floor(offset) || 0)
  const rows = all<MatchRow & { match_count: number }>(
    ctx.db,
    `SELECT m.*, (SELECT COUNT(*) FROM matches x WHERE x.session_id = m.session_id) AS match_count
     FROM match_players mp JOIN matches m ON m.id = mp.match_id JOIN sessions s ON s.id = m.session_id
     WHERE mp.player_id = ? AND m.status = 'finished'
     ORDER BY m.match_date DESC, s.created_at DESC, m.match_number DESC LIMIT ? OFFSET ?`,
    me.id,
    PAGE_SIZE + 1,
    start,
  )
  const totals = get<{ total: number; wins: number }>(
    ctx.db,
    `SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN m.winner = mp.side THEN 1 ELSE 0 END), 0) AS wins
     FROM match_players mp JOIN matches m ON m.id = mp.match_id
     WHERE mp.player_id = ? AND m.status = 'finished'`,
    me.id,
  )!
  return {
    myPlayerId: me.id,
    names: playerNames(ctx, clubId),
    matches: rows.slice(0, PAGE_SIZE).map((r) => toView(r, r.match_count)),
    hasMore: rows.length > PAGE_SIZE,
    nextOffset: start + PAGE_SIZE,
    totals: { matches: totals.total, wins: totals.wins, losses: totals.total - totals.wins },
  }
}

export interface HomeCard {
  sessionId: string
  title: string
  currentMatchNumber: number
  matchCount: number
  mine: MyNext | null
}

export function clubHome(ctx: Ctx, accountId: string, clubId: string) {
  const { club, me } = requireMember(ctx, accountId, clubId)
  const active = all<SessionRow & { match_count: number }>(
    ctx.db,
    `SELECT s.*, (SELECT COUNT(*) FROM matches m WHERE m.session_id = s.id) AS match_count
     FROM sessions s WHERE s.club_id = ? AND s.status = 'active' ORDER BY s.date DESC, s.created_at DESC`,
    clubId,
  )
  const cards: HomeCard[] = active.map((session) => {
    const unplayed = all<{ match_number: number }>(
      ctx.db,
      `SELECT match_number FROM matches WHERE session_id = ? AND status <> 'finished'`,
      session.id,
    ).map((r) => r.match_number)
    const mine = all<{ match_number: number }>(
      ctx.db,
      `SELECT m.match_number FROM match_players mp JOIN matches m ON m.id = mp.match_id
       WHERE m.session_id = ? AND mp.player_id = ? AND m.status <> 'finished'`,
      session.id,
      me.id,
    ).map((r) => r.match_number)
    const inSession = !!get(
      ctx.db,
      'SELECT 1 FROM session_players WHERE session_id = ? AND player_id = ?',
      session.id,
      me.id,
    )
    const current = session.current_match_number ?? 1
    return {
      sessionId: session.id,
      title: session.title,
      currentMatchNumber: current,
      matchCount: session.match_count,
      mine: inSession ? myNextMatch(playOrder(current, unplayed), mine) : null,
    }
  })
  return {
    club: { id: club.id, name: club.name, timeZone: club.time_zone },
    me: { id: me.id, name: me.display_name, role: me.role },
    cards,
    pendingRequests: me.role === 'admin' ? pendingRequestCount(ctx, clubId) : 0,
  }
}

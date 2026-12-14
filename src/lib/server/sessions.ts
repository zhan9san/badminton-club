import { isValidDate } from '@/lib/domain/format'
import { myNextMatch, type MyNext } from '@/lib/domain/homeCard'
import { MAX_TITLE_LENGTH, validateName } from '@/lib/domain/names'
import { validateSchedule, formatFor, type ScheduledMatch } from '@/lib/domain/schedule'
import { validateScores, type Side } from '@/lib/domain/scores'
import { computeStandings, type StandingRow } from '@/lib/domain/standings'
import { playerNames, requireAdmin, requireMember, pendingRequestCount, type PlayerRow } from './clubs'
import type { Ctx } from './context'
import { all, get, newId, run, tx } from './db'
import { AppError } from './errors'

export const PAGE_SIZE = 20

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
  version: number
}

function toView(row: MatchRow, matchCount: number): MatchView {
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

export function confirmSession(
  ctx: Ctx,
  accountId: string,
  clubId: string,
  input: { title: unknown; date: unknown; playerIds: unknown; schedule: unknown },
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

    const sessionId = newId()
    run(
      ctx.db,
      `INSERT INTO sessions (id, club_id, title, date, format, status, current_match_number, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'active', 1, ?, ?, ?)`,
      sessionId,
      clubId,
      title,
      date,
      format.id,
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
  if (!match) throw new AppError('match.notFound')
  requireAdmin(ctx, accountId, match.club_id)
  return match
}

function staleError(ctx: Ctx, match: MatchRow): AppError {
  return new AppError('match.stale', {}, toView(match, matchCountOf(ctx, match.session_id)))
}

// Saves the current match's final score and opens the next match, all or nothing.
export function saveResult(
  ctx: Ctx,
  accountId: string,
  input: { matchId: string; scoreA: unknown; scoreB: unknown; expectedVersion: number },
) {
  const scores = validateScores(input.scoreA, input.scoreB)
  return tx(ctx.db, () => {
    const match = loadMatchForAdmin(ctx, accountId, input.matchId)
    if (match.version !== input.expectedVersion) throw staleError(ctx, match)
    if (match.status !== 'current') throw new AppError('match.notCurrent')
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

export function endSession(ctx: Ctx, accountId: string, sessionId: string) {
  tx(ctx.db, () => {
    const session = sessionById(ctx, sessionId)
    if (!session) throw new AppError('session.notFound')
    requireAdmin(ctx, accountId, session.club_id)
    if (session.status !== 'active') throw new AppError('session.notActive')
    if (finishedCount(ctx, sessionId) === 0) throw new AppError('session.noFinished')
    run(ctx.db, `DELETE FROM matches WHERE session_id = ? AND status <> 'finished'`, sessionId)
    run(
      ctx.db,
      `UPDATE sessions SET status = 'completed', current_match_number = NULL, updated_at = ? WHERE id = ?`,
      ctx.now,
      sessionId,
    )
  })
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
      playerCount: row.format.startsWith('five') ? 5 : 6,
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
  try {
    me = requireMember(ctx, accountId, session.club_id).me
  } catch {
    throw new AppError('session.notFound')
  }
  const players = all<{ player_id: string }>(
    ctx.db,
    'SELECT player_id FROM session_players WHERE session_id = ? ORDER BY position',
    sessionId,
  ).map((r) => r.player_id)
  const rows = all<MatchRow>(ctx.db, 'SELECT * FROM matches WHERE session_id = ? ORDER BY match_number', sessionId)
  const matches = rows.map((row) => toView(row, rows.length))
  const finished = matches.filter((m) => m.status === 'finished')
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
  const rows = all<MatchRow & { match_count: number }>(
    ctx.db,
    `SELECT m.*, (SELECT COUNT(*) FROM matches x WHERE x.session_id = m.session_id) AS match_count
     FROM match_players mp JOIN matches m ON m.id = mp.match_id JOIN sessions s ON s.id = m.session_id
     WHERE mp.player_id = ? AND m.status IN ('pending', 'current')
     ORDER BY m.match_date, s.created_at, m.match_number`,
    me.id,
  )
  return { myPlayerId: me.id, names: playerNames(ctx, clubId), matches: rows.map((r) => toView(r, r.match_count)) }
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
      mine: inSession ? myNextMatch(current, mine) : null,
    }
  })
  return {
    club: { id: club.id, name: club.name, timeZone: club.time_zone },
    me: { id: me.id, name: me.display_name, role: me.role },
    cards,
    pendingRequests: me.role === 'admin' ? pendingRequestCount(ctx, clubId) : 0,
  }
}

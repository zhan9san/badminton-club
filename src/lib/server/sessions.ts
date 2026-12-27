import { dateTimeIn, isValidDate, todayIn } from '@/lib/domain/format'
import { myNextMatch, playOrder, type MyNext } from '@/lib/domain/homeCard'
import { MAX_TITLE_LENGTH, validateName } from '@/lib/domain/names'
import { generateSchedule, validateSchedule, formatFor, playerCountOf, rotationOf, type Rotation, type ScheduledMatch } from '@/lib/domain/schedule'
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
  /** waiting: up next, behind the sessions ahead of it in its line that are being played. */
  status: 'waiting' | 'active' | 'completed'
  current_match_number: number | null
  created_by: string
  created_at: number
  updated_at: number
  ended_automatically: number
  signup_id: string | null
  /** The first session of its line: sessions that wait for each other unless started at once. */
  line_id: string | null
  started_at: number | null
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
  /** When the score was first saved; a correction does not change it. */
  recordedAt: number | null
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
    recordedAt: row.recorded_at,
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

function playersOf(ctx: Ctx, sessionId: string): string[] {
  return all<{ player_id: string }>(
    ctx.db,
    'SELECT player_id FROM session_players WHERE session_id = ? ORDER BY position',
    sessionId,
  ).map((r) => r.player_id)
}

// ---------- Creating sessions ----------

// Each date's session titles, for the suggested title of a new session.
function titlesByDate(ctx: Ctx, clubId: string): Record<string, string[]> {
  const titles: Record<string, string[]> = {}
  for (const row of all<{ date: string; title: string }>(ctx.db, 'SELECT date, title FROM sessions WHERE club_id = ?', clubId)) {
    titles[row.date] ??= []
    titles[row.date].push(row.title)
  }
  return titles
}

// What New Session starts with. For Start Session on a sign-up: its date and the active
// players on its list, not those waiting; the new session belongs to that sign-up.
export function newSessionStart(
  ctx: Ctx,
  accountId: string,
  clubId: string,
  fromSignupId?: string,
): { titlesByDate: Record<string, string[]>; selected: string[]; date?: string; signupId?: string } {
  requireAdmin(ctx, accountId, clubId)
  const titles = titlesByDate(ctx, clubId)
  const signup = fromSignupId
    ? get<{ id: string; date: string; spots: number }>(
        ctx.db,
        'SELECT id, date, spots FROM signups WHERE id = ? AND club_id = ?',
        fromSignupId,
        clubId,
      )
    : undefined
  if (!signup) return { titlesByDate: titles, selected: [] }
  const listed = all<{ player_id: string }>(
    ctx.db,
    `SELECT e.player_id FROM (SELECT player_id FROM signup_entries WHERE signup_id = ? ORDER BY seq LIMIT ?) e
     JOIN players p ON p.id = e.player_id WHERE p.active = 1`,
    signup.id,
    signup.spots,
  ).map((r) => r.player_id)
  return { titlesByDate: titles, selected: listed, date: signup.date, signupId: signup.id }
}

export function confirmSession(
  ctx: Ctx,
  accountId: string,
  clubId: string,
  input: { title: unknown; date: unknown; playerIds: unknown; schedule: unknown; rotation?: unknown; signupId?: unknown },
): string {
  const title = checkTitle(input.title)
  const date = checkDate(input.date)
  const { playerIds, schedule, format } = checkPlayers(input)

  return tx(ctx.db, () => {
    requireAdmin(ctx, accountId, clubId)
    checkActivePlayers(ctx, clubId, playerIds)
    const signupId = signupToJoin(ctx, clubId, input.signupId)
    return insertSession(ctx, accountId, clubId, { title, date, playerIds, schedule, format, signupId, lineId: signupLine(ctx, signupId) })
      .id
  })
}

function checkPlayers(input: { playerIds: unknown; schedule: unknown; rotation?: unknown }): {
  playerIds: string[]
  schedule: ScheduledMatch[]
  format: string
} {
  const playerIds = Array.isArray(input.playerIds) ? input.playerIds.map(String) : []
  // A page opened before the choice existed sends no rotation; its schedules are steady.
  const rotation: Rotation = input.rotation === 'mixed' ? 'mixed' : 'steady'
  const format = formatFor(playerIds.length, rotation)
  if (!format || new Set(playerIds).size !== playerIds.length) throw new AppError('session.playerCount')
  if (!validateSchedule(playerIds, input.schedule, rotation).ok) throw new AppError('session.invalidSchedule')
  return { playerIds, schedule: input.schedule as ScheduledMatch[], format: format.id }
}

function checkActivePlayers(ctx: Ctx, clubId: string, playerIds: string[]) {
  const placeholders = playerIds.map(() => '?').join(',')
  const players = all<PlayerRow>(
    ctx.db,
    `SELECT * FROM players WHERE club_id = ? AND active = 1 AND id IN (${placeholders})`,
    clubId,
    ...playerIds,
  )
  if (players.length !== playerIds.length) throw new AppError('session.playersChanged')
}

// The line a session of a sign-up joins: that of the sign-up's earlier sessions, if any.
function signupLine(ctx: Ctx, signupId: string | null): string | null {
  if (!signupId) return null
  return (
    get<{ line_id: string }>(
      ctx.db,
      'SELECT line_id FROM sessions WHERE signup_id = ? AND line_id IS NOT NULL ORDER BY created_at, rowid LIMIT 1',
      signupId,
    )?.line_id ?? null
  )
}

// Whether a session of the line is being played or waiting, so a new one has to wait.
function lineBusy(ctx: Ctx, lineId: string | null): boolean {
  return !!lineId && !!get(ctx.db, `SELECT 1 FROM sessions WHERE line_id = ? AND status IN ('active', 'waiting')`, lineId)
}

function insertMatches(ctx: Ctx, clubId: string, sessionId: string, title: string, date: string, schedule: ScheduledMatch[], firstCurrent: boolean) {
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
      firstCurrent && index === 0 ? 'current' : 'pending',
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
}

function insertPlayers(ctx: Ctx, sessionId: string, playerIds: string[]) {
  playerIds.forEach((playerId, index) => {
    run(ctx.db, 'INSERT INTO session_players (session_id, player_id, position) VALUES (?, ?, ?)', sessionId, playerId, index)
  })
}

// Saves a session with its schedule. It starts at once, unless another session of its line is
// being played or waiting: then it waits, up next, and starts when the ones before it end. With
// `startNow` it does not wait, and is played at the same time as the others.
function insertSession(
  ctx: Ctx,
  accountId: string,
  clubId: string,
  input: { title: string; date: string; playerIds: string[]; schedule: ScheduledMatch[]; format: string; signupId: string | null; lineId: string | null; startNow?: boolean },
): { id: string; status: 'waiting' | 'active' } {
  const id = newId()
  const waiting = !input.startNow && lineBusy(ctx, input.lineId)
  run(
    ctx.db,
    `INSERT INTO sessions (id, club_id, title, date, format, status, current_match_number, signup_id, line_id, started_at,
       created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    clubId,
    input.title,
    input.date,
    input.format,
    waiting ? 'waiting' : 'active',
    waiting ? null : 1,
    input.signupId,
    input.lineId ?? id,
    waiting ? null : ctx.now,
    accountId,
    ctx.now,
    ctx.now,
  )
  insertPlayers(ctx, id, input.playerIds)
  insertMatches(ctx, clubId, id, input.title, input.date, input.schedule, !waiting)
  return { id, status: waiting ? 'waiting' : 'active' }
}

// The sign-up a new session belongs to. One deleted in the meantime is left out, as if it had
// been deleted just after: the session is independent.
function signupToJoin(ctx: Ctx, clubId: string, input: unknown): string | null {
  const id = typeof input === 'string' ? input : ''
  if (!id || !get(ctx.db, 'SELECT 1 FROM signups WHERE id = ? AND club_id = ?', id, clubId)) return null
  return id
}

export interface PlayingSession {
  id: string
  title: string
  finished: number
  matchCount: number
  players: string[]
}

function loadToClone(ctx: Ctx, accountId: string, sessionId: string) {
  const source = sessionById(ctx, sessionId)
  if (!source) throw new AppError('session.notFound')
  const { club } = requireAdmin(ctx, accountId, source.club_id)
  const today = todayIn(club.time_zone, ctx.now)
  // On the same day a clone keeps the sign-up and the line; a session of an earlier day is
  // cloned to today, on its own.
  const sameDay = source.date >= today
  const line = source.line_id ?? source.id
  return { source, line, date: sameDay ? source.date : today, signupId: sameDay ? source.signup_id : null, lineId: sameDay ? line : null }
}

// What the review screen of Clone Session starts with: the session's players still in the
// club, the sessions of its line being played, and whether the clone can wait behind them.
export function cloneStart(ctx: Ctx, accountId: string, sessionId: string) {
  const { source, line, date, lineId } = loadToClone(ctx, accountId, sessionId)
  const playing: PlayingSession[] = all<{ id: string; title: string }>(
    ctx.db,
    `SELECT id, title FROM sessions WHERE line_id = ? AND status = 'active' ORDER BY created_at, rowid`,
    line,
  ).map(({ id, title }) => ({
    id,
    title,
    finished: finishedCount(ctx, id),
    matchCount: matchCountOf(ctx, id),
    players: playersOf(ctx, id),
  }))
  return {
    clubId: source.club_id,
    date,
    titlesByDate: titlesByDate(ctx, source.club_id),
    selected: all<{ player_id: string }>(
      ctx.db,
      `SELECT sp.player_id FROM session_players sp JOIN players p ON p.id = sp.player_id
       WHERE sp.session_id = ? AND p.active = 1 ORDER BY sp.position`,
      sessionId,
    ).map((r) => r.player_id),
    rotation: rotationOf(source.format),
    playing,
    canWait: lineBusy(ctx, lineId),
  }
}

// Saves a reviewed clone. It starts now, at the same time as any session being played, or
// (`later`) waits behind the sessions of its line; if those ended meanwhile, it starts.
export function cloneSession(
  ctx: Ctx,
  accountId: string,
  sessionId: string,
  input: { title: unknown; date: unknown; playerIds: unknown; schedule: unknown; rotation?: unknown; later: boolean },
): { id: string; clubId: string; status: 'waiting' | 'active' } {
  const title = checkTitle(input.title)
  const date = checkDate(input.date)
  const { playerIds, schedule, format } = checkPlayers(input)
  return tx(ctx.db, () => {
    const { source, signupId, lineId } = loadToClone(ctx, accountId, sessionId)
    checkActivePlayers(ctx, source.club_id, playerIds)
    const made = insertSession(ctx, accountId, source.club_id, {
      title,
      date,
      playerIds,
      schedule,
      format,
      signupId,
      lineId,
      startNow: !input.later,
    })
    return { ...made, clubId: source.club_id }
  })
}

function loadWaitingForAdmin(ctx: Ctx, accountId: string, sessionId: string): SessionRow {
  const session = sessionById(ctx, sessionId)
  if (!session) throw new AppError('session.notFound')
  requireAdmin(ctx, accountId, session.club_id)
  if (session.status !== 'waiting') throw new AppError('session.alreadyStarted')
  return session
}

// Gives a session that is up next other players or a new schedule. Refused once it started.
export function replaceWaitingSession(
  ctx: Ctx,
  accountId: string,
  sessionId: string,
  input: { title: unknown; date: unknown; playerIds: unknown; schedule: unknown; rotation?: unknown },
): string {
  const title = checkTitle(input.title)
  const date = checkDate(input.date)
  const { playerIds, schedule, format } = checkPlayers(input)
  return tx(ctx.db, () => {
    const session = loadWaitingForAdmin(ctx, accountId, sessionId)
    checkActivePlayers(ctx, session.club_id, playerIds)
    run(ctx.db, 'DELETE FROM matches WHERE session_id = ?', sessionId)
    run(ctx.db, 'DELETE FROM session_players WHERE session_id = ?', sessionId)
    run(
      ctx.db,
      'UPDATE sessions SET title = ?, date = ?, format = ?, updated_at = ? WHERE id = ?',
      title,
      date,
      format,
      ctx.now,
      sessionId,
    )
    insertPlayers(ctx, sessionId, playerIds)
    insertMatches(ctx, session.club_id, sessionId, title, date, schedule, false)
    return session.club_id
  })
}

// What Change Players starts with for a session that is up next.
export function waitingSessionDraft(ctx: Ctx, accountId: string, sessionId: string) {
  const session = loadWaitingForAdmin(ctx, accountId, sessionId)
  const players = playersOf(ctx, sessionId)
  return { id: session.id, clubId: session.club_id, title: session.title, date: session.date, players, rotation: rotationOf(session.format) }
}

// A new schedule for a session that is up next, with the same players and rotation.
export function regenerateWaitingSession(ctx: Ctx, accountId: string, sessionId: string) {
  const session = sessionById(ctx, sessionId)
  if (!session) throw new AppError('session.notFound')
  const players = playersOf(ctx, sessionId)
  const rotation = rotationOf(session.format)
  replaceWaitingSession(ctx, accountId, sessionId, {
    title: session.title,
    date: session.date,
    playerIds: players,
    schedule: generateSchedule(players, Math.random, rotation),
    rotation,
  })
}

function begin(ctx: Ctx, sessionId: string) {
  run(
    ctx.db,
    `UPDATE sessions SET status = 'active', current_match_number = 1, started_at = ?, updated_at = ? WHERE id = ?`,
    ctx.now,
    ctx.now,
    sessionId,
  )
  run(ctx.db, `UPDATE matches SET status = 'current', updated_at = ? WHERE session_id = ? AND match_number = 1`, ctx.now, sessionId)
}

// Starts a session that is up next without waiting for the ones ahead of it, which go on.
export function startWaitingSession(ctx: Ctx, accountId: string, sessionId: string): string {
  return tx(ctx.db, () => {
    const session = loadWaitingForAdmin(ctx, accountId, sessionId)
    begin(ctx, sessionId)
    return session.club_id
  })
}

// Starts the first session waiting in the line, once none ahead of it is being played. Returns it.
function startNext(ctx: Ctx, lineId: string | null): string | null {
  if (!lineId) return null
  const next = get<{ id: string }>(
    ctx.db,
    `SELECT id FROM sessions WHERE line_id = ? AND status = 'waiting' ORDER BY created_at, rowid LIMIT 1`,
    lineId,
  )
  if (!next || sessionsAhead(ctx, { id: next.id, line_id: lineId }).length > 0) return null
  begin(ctx, next.id)
  return next.id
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
      return { sessionId: match.session_id, clubId: match.club_id, completed: false, nextSessionId: null }
    }
    run(
      ctx.db,
      `UPDATE sessions SET status = 'completed', current_match_number = NULL, updated_at = ? WHERE id = ?`,
      ctx.now,
      match.session_id,
    )
    // The session up next behind it starts at once.
    const nextSessionId = startNext(ctx, sessionById(ctx, match.session_id)!.line_id)
    return { sessionId: match.session_id, clubId: match.club_id, completed: true, nextSessionId }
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

// Ends the session early; the session up next behind it starts.
export function endSession(ctx: Ctx, accountId: string, sessionId: string): { clubId: string; nextSessionId: string | null } {
  return tx(ctx.db, () => {
    const session = sessionById(ctx, sessionId)
    if (!session) throw new AppError('session.notFound')
    requireAdmin(ctx, accountId, session.club_id)
    if (session.status !== 'active') throw new AppError('session.notActive')
    if (finishedCount(ctx, sessionId) === 0) throw new AppError('session.noFinished')
    completeSession(ctx, sessionId, false)
    return { clubId: session.club_id, nextSessionId: startNext(ctx, session.line_id) }
  })
}

// Ends the sessions of the account's clubs that are still active 12 hours after they started,
// for nights when court time ran out and nobody tapped End Session. Each ends like End Session;
// one with no finished match is deleted instead, as nothing was played. When nothing else of
// its line is being played, that also ends the evening: the sessions up next behind it are
// deleted, as is a session that has waited 12 hours without starting. Runs whenever a member
// uses the app, before they see any session, so no background job is needed.
export function endExpiredSessions(ctx: Ctx, accountId: string): number {
  const due = all<{ id: string; line_id: string | null }>(
    ctx.db,
    `SELECT s.id, s.line_id FROM sessions s JOIN players p ON p.club_id = s.club_id
     WHERE p.account_id = ? AND s.status = 'active' AND COALESCE(s.started_at, s.created_at) <= ?`,
    accountId,
    ctx.now - AUTO_END_AFTER,
  )
  if (due.length > 0) {
    tx(ctx.db, () => {
      const lines = new Set<string>()
      for (const { id, line_id } of due) {
        // Another request may have ended it in the meantime.
        if (sessionById(ctx, id)?.status !== 'active') continue
        if (finishedCount(ctx, id) === 0) run(ctx.db, 'DELETE FROM sessions WHERE id = ?', id)
        else completeSession(ctx, id, true)
        if (line_id) lines.add(line_id)
      }
      for (const line of lines) {
        if (get(ctx.db, `SELECT 1 FROM sessions WHERE line_id = ? AND status = 'active'`, line)) startNext(ctx, line)
        else run(ctx.db, `DELETE FROM sessions WHERE line_id = ? AND status = 'waiting'`, line)
      }
    })
  }
  const stale = run(
    ctx.db,
    `DELETE FROM sessions WHERE status = 'waiting' AND created_at <= ?
       AND club_id IN (SELECT club_id FROM players WHERE account_id = ?)`,
    ctx.now - AUTO_END_AFTER,
    accountId,
  )
  return due.length + Number(stale.changes ?? 0)
}

// Deletes a session that is up next, or one being played with no finished match; then the
// session up next behind it starts. Returns where to go next.
export function deleteSession(
  ctx: Ctx,
  accountId: string,
  sessionId: string,
): { clubId: string; signupId: string | null; nextSessionId: string | null } {
  return tx(ctx.db, () => {
    const session = sessionById(ctx, sessionId)
    if (!session) throw new AppError('session.notFound')
    requireAdmin(ctx, accountId, session.club_id)
    if (session.status === 'completed') throw new AppError('session.notActive')
    if (finishedCount(ctx, sessionId) > 0) throw new AppError('session.hasFinished')
    run(ctx.db, 'DELETE FROM sessions WHERE id = ?', sessionId)
    return {
      clubId: session.club_id,
      // A session up next was deleted from its sign-up's list, which it goes back to.
      signupId: session.status === 'waiting' ? session.signup_id : null,
      nextSessionId: session.status === 'active' ? startNext(ctx, session.line_id) : null,
    }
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
     ORDER BY s.status = 'active' DESC, s.status = 'waiting' DESC, s.date DESC, s.created_at DESC, s.rowid DESC
     LIMIT ? OFFSET ?`,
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
    /** While it is up next: the titles of the sessions it starts after. */
    after: string[]
  }
  names: Record<string, string>
  players: string[]
  matches: MatchView[]
  standings: StandingRow[]
  standingsAfter: number | null
  isAdmin: boolean
  myPlayerId: string
}

// The titles of the sessions a waiting one starts after: those ahead of it in its line being
// played, back to the nearest one that is waiting too, whose own turn comes first.
export function sessionsAhead(ctx: Ctx, session: Pick<SessionRow, 'id' | 'line_id'>): string[] {
  if (!session.line_id) return []
  const ahead = all<{ title: string; status: string }>(
    ctx.db,
    `SELECT s.title, s.status FROM sessions s, sessions me
     WHERE me.id = ? AND s.line_id = ? AND s.status IN ('active', 'waiting')
       AND (s.created_at < me.created_at OR (s.created_at = me.created_at AND s.rowid < me.rowid))
     ORDER BY s.created_at DESC, s.rowid DESC`,
    session.id,
    session.line_id,
  )
  const nearestWaiting = ahead.findIndex((s) => s.status === 'waiting')
  return (nearestWaiting === -1 ? ahead : ahead.slice(0, nearestWaiting + 1)).map((s) => s.title).reverse()
}

// A clone of the club that is still up next, for the note on the session it was cloned from.
export function queuedClone(ctx: Ctx, accountId: string, clubId: string, sessionId: unknown): { id: string; title: string } | null {
  if (typeof sessionId !== 'string' || !sessionId) return null
  requireMember(ctx, accountId, clubId)
  return (
    get<{ id: string; title: string }>(
      ctx.db,
      `SELECT id, title FROM sessions WHERE id = ? AND club_id = ? AND status = 'waiting'`,
      sessionId,
      clubId,
    ) ?? null
  )
}

// The title of a session of the club that was just completed, for the note on the next one.
export function completedTitle(ctx: Ctx, accountId: string, clubId: string, sessionId: unknown): string | null {
  if (typeof sessionId !== 'string' || !sessionId) return null
  requireMember(ctx, accountId, clubId)
  return (
    get<{ title: string }>(ctx.db, `SELECT title FROM sessions WHERE id = ? AND club_id = ? AND status = 'completed'`, sessionId, clubId)
      ?.title ?? null
  )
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
  const players = playersOf(ctx, sessionId)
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
      endsAt:
        session.status === 'active'
          ? dateTimeIn(timeZone, (session.started_at ?? session.created_at) + AUTO_END_AFTER)
          : null,
      endedAutomatically: session.ended_automatically === 1,
      signup: signup ? { ...signup } : null,
      after: session.status === 'waiting' ? sessionsAhead(ctx, session) : [],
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
  /** Matches with a saved score. */
  finished: number
  /** The pairs of the match being played, as player ids. */
  current: { teamA: [string, string]; teamB: [string, string] } | null
  mine: MyNext | null
}

export interface NextCard {
  sessionId: string
  title: string
  firstMatchNumber: number
  matchCount: number
}

export function clubHome(ctx: Ctx, accountId: string, clubId: string) {
  const { club, me } = requireMember(ctx, accountId, clubId)
  const active = all<SessionRow & { match_count: number }>(
    ctx.db,
    `SELECT s.*, (SELECT COUNT(*) FROM matches m WHERE m.session_id = s.id) AS match_count
     FROM sessions s WHERE s.club_id = ? AND s.status = 'active' ORDER BY s.date DESC, s.created_at DESC, s.rowid DESC`,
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
    const pairs = get<{ a1: string; a2: string; b1: string; b2: string }>(
      ctx.db,
      `SELECT a1, a2, b1, b2 FROM matches WHERE session_id = ? AND match_number = ? AND status = 'current'`,
      session.id,
      current,
    )
    return {
      sessionId: session.id,
      title: session.title,
      currentMatchNumber: current,
      matchCount: session.match_count,
      finished: session.match_count - unplayed.length,
      current: pairs ? { teamA: [pairs.a1, pairs.a2], teamB: [pairs.b1, pairs.b2] } : null,
      mine: inSession ? myNextMatch(playOrder(current, unplayed), mine) : null,
    }
  })
  // Players in the session up next with no match left in those being played see their first
  // match in it.
  const next: NextCard[] = []
  for (const line of new Set(active.map((s) => s.line_id ?? s.id))) {
    const stillPlaying = active.some((s, i) => (s.line_id ?? s.id) === line && cards[i].mine && cards[i].mine.kind !== 'done')
    if (stillPlaying) continue
    const waiting = get<{ id: string; title: string }>(
      ctx.db,
      `SELECT id, title FROM sessions WHERE line_id = ? AND status = 'waiting' ORDER BY created_at, rowid LIMIT 1`,
      line,
    )
    if (!waiting) continue
    const first = get<{ n: number | null; total: number }>(
      ctx.db,
      `SELECT (SELECT MIN(m.match_number) FROM match_players mp JOIN matches m ON m.id = mp.match_id
               WHERE m.session_id = ? AND mp.player_id = ?) AS n,
              (SELECT COUNT(*) FROM matches WHERE session_id = ?) AS total`,
      waiting.id,
      me.id,
      waiting.id,
    )!
    if (first.n !== null) next.push({ sessionId: waiting.id, title: waiting.title, firstMatchNumber: first.n, matchCount: first.total })
  }
  return {
    club: { id: club.id, name: club.name, timeZone: club.time_zone },
    me: { id: me.id, name: me.display_name, role: me.role },
    names: playerNames(ctx, clubId),
    today: todayIn(club.time_zone, ctx.now),
    cards,
    next,
    pendingRequests: me.role === 'admin' ? pendingRequestCount(ctx, clubId) : 0,
  }
}

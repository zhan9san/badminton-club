import { dateTimeIn, isValidDate, todayIn } from '@/lib/domain/format'
import { cleanName } from '@/lib/domain/names'
import {
  addDays,
  cleanDateTime,
  deadlineLabel,
  DEFAULT_END,
  DEFAULT_SPOTS,
  DEFAULT_START,
  isValidTime,
  MAX_SPOTS,
  MAX_VENUE_LENGTH,
  MIN_SPOTS,
  phaseAt,
  shiftDateTime,
  splitList,
  type Phase,
  type SignupTimes,
} from '@/lib/domain/signups'
import type { Side } from '@/lib/domain/scores'
import { combineStandings, computeStandings, type SessionResults, type StandingRow } from '@/lib/domain/standings'
import {
  clubById,
  createJoinRequest,
  joinState,
  playerById,
  playerNames,
  requireAdmin,
  requireMember,
  type ClubRow,
} from './clubs'
import type { Ctx } from './context'
import { all, get, newId, run, tx } from './db'
import { AppError } from './errors'
import { sessionsAhead } from './sessions'
import { addEntry } from './signupEntries'

const PAGE_SIZE = 20
const HOME_LIMIT = 3

interface SignupRow {
  id: string
  club_id: string
  date: string
  start_time: string
  end_time: string
  venue: string
  spots: number
  deadline: string
  created_by: string
  created_at: number
  updated_at: number
}

interface EntryRow {
  player_id: string
  name: string
}

export interface SignupFields {
  date: string
  start: string
  end: string
  venue: string
  spots: number
  deadline: string
}

export interface SignupView extends SignupTimes {
  id: string
  clubId: string
  venue: string
  spots: number
  deadlineLabel: string
  phase: Phase
  isToday: boolean
  list: { playerId: string; name: string }[]
  waiting: { playerId: string; name: string }[]
  /** The newest session of the sign-up being played now, if any. */
  liveSessionId: string | null
}

export interface SignupSession {
  id: string
  title: string
  status: 'waiting' | 'active' | 'completed'
  /** While it is up next: the titles of the sessions it starts after. */
  after: string[]
  finished: number
  matchCount: number
  playerCount: number
  /** The match being played, while the session is active. */
  current: { number: number; teamA: string[]; teamB: string[] } | null
  /** The session's standings, ranked. */
  standings: StandingRow[]
}

export interface SignupStandings {
  rows: StandingRow[]
  /** Players who were not in every session of the sign-up. */
  missed: string[]
  finished: number
}

// Where the viewer stands: not on it, on the list, or waiting at a place (1 is next).
export type MyPlace = { kind: 'none' } | { kind: 'list' } | { kind: 'waiting'; place: number }

function times(row: SignupRow): SignupTimes {
  return { date: row.date, start: row.start_time, end: row.end_time, deadline: row.deadline }
}

function localNow(ctx: Ctx, club: ClubRow): string {
  return dateTimeIn(club.time_zone, ctx.now)
}

function signupById(ctx: Ctx, signupId: string): SignupRow | undefined {
  return get<SignupRow>(ctx.db, 'SELECT * FROM signups WHERE id = ?', signupId)
}

function entriesOf(ctx: Ctx, signupId: string): EntryRow[] {
  return all<EntryRow>(
    ctx.db,
    `SELECT e.player_id, p.display_name AS name FROM signup_entries e JOIN players p ON p.id = e.player_id
     WHERE e.signup_id = ? ORDER BY e.seq`,
    signupId,
  )
}

function toView(ctx: Ctx, row: SignupRow, club: ClubRow, entries = entriesOf(ctx, row.id)): SignupView {
  const now = localNow(ctx, club)
  const { list, waiting } = splitList(
    entries.map((e) => ({ playerId: e.player_id, name: e.name })),
    row.spots,
  )
  return {
    id: row.id,
    clubId: row.club_id,
    ...times(row),
    venue: row.venue,
    spots: row.spots,
    deadlineLabel: deadlineLabel(times(row)),
    phase: phaseAt(times(row), now),
    isToday: row.date === now.slice(0, 10),
    list,
    waiting,
    liveSessionId:
      get<{ id: string }>(
        ctx.db,
        `SELECT id FROM sessions WHERE signup_id = ? AND status = 'active' ORDER BY created_at DESC, rowid DESC LIMIT 1`,
        row.id,
      )?.id ?? null,
  }
}

interface SessionMatchRow {
  match_number: number
  status: 'pending' | 'current' | 'finished'
  a1: string
  a2: string
  b1: string
  b2: string
  score_a: number | null
  score_b: number | null
  winner: Side | null
}

// The sessions started from a sign-up, newest first, each with its players and matches.
function sessionsOf(ctx: Ctx, signupId: string): (SignupSession & SessionResults)[] {
  const sessions = all<{ id: string; title: string; status: SignupSession['status']; line_id: string | null }>(
    ctx.db,
    'SELECT id, title, status, line_id FROM sessions WHERE signup_id = ? ORDER BY created_at DESC, rowid DESC',
    signupId,
  )
  return sessions.map((session) => {
    const players = all<{ player_id: string }>(
      ctx.db,
      'SELECT player_id FROM session_players WHERE session_id = ? ORDER BY position',
      session.id,
    ).map((r) => r.player_id)
    const rows = all<SessionMatchRow>(
      ctx.db,
      `SELECT match_number, status, a1, a2, b1, b2, score_a, score_b, winner FROM matches
       WHERE session_id = ? ORDER BY match_number`,
      session.id,
    )
    const matches = rows.map((m) => ({
      status: m.status,
      teamA: [m.a1, m.a2],
      teamB: [m.b1, m.b2],
      scoreA: m.score_a,
      scoreB: m.score_b,
      winner: m.winner,
    }))
    const current = rows.find((m) => m.status === 'current')
    return {
      id: session.id,
      title: session.title,
      status: session.status,
      after: session.status === 'waiting' ? sessionsAhead(ctx, session) : [],
      finished: rows.filter((m) => m.status === 'finished').length,
      matchCount: rows.length,
      playerCount: players.length,
      current: current ? { number: current.match_number, teamA: [current.a1, current.a2], teamB: [current.b1, current.b2] } : null,
      standings: computeStandings(players, matches),
      players,
      matches,
    }
  })
}

function placeOf(view: SignupView, playerId: string): MyPlace {
  if (view.list.some((e) => e.playerId === playerId)) return { kind: 'list' }
  const waiting = view.waiting.findIndex((e) => e.playerId === playerId)
  return waiting === -1 ? { kind: 'none' } : { kind: 'waiting', place: waiting + 1 }
}

function checkFields(input: Record<string, unknown>): SignupFields {
  const date = String(input.date ?? '').trim()
  if (!isValidDate(date)) throw new AppError('date.invalid')
  const start = String(input.start ?? '').trim()
  const end = String(input.end ?? '').trim()
  if (!isValidTime(start) || !isValidTime(end)) throw new AppError('signup.timeInvalid')
  if (end <= start) throw new AppError('signup.endBeforeStart')
  const venue = cleanName(input.venue)
  if ([...venue].length > MAX_VENUE_LENGTH) throw new AppError('signup.venueTooLong', { max: MAX_VENUE_LENGTH })
  const spots = Number(input.spots)
  if (!Number.isInteger(spots) || spots < MIN_SPOTS || spots > MAX_SPOTS) throw new AppError('signup.spotsInvalid')
  const deadline = cleanDateTime(input.deadline)
  if (!deadline) throw new AppError('signup.deadlineInvalid')
  if (deadline > `${date} ${start}`) throw new AppError('signup.deadlineAfterStart')
  return { date, start, end, venue, spots, deadline }
}

function loadForAdmin(ctx: Ctx, accountId: string, signupId: string) {
  const signup = signupById(ctx, signupId)
  if (!signup) throw new AppError('signup.notFound')
  const { club } = requireAdmin(ctx, accountId, signup.club_id)
  return { signup, club }
}

function loadForMember(ctx: Ctx, accountId: string, signupId: string) {
  const signup = signupById(ctx, signupId)
  if (!signup) throw new AppError('signup.notFound')
  const { club, me } = requireMember(ctx, accountId, signup.club_id)
  return { signup, club, me }
}

// ---------- Administrators ----------

// What New Sign-up starts with: today, and the times, venue and spots of the club's latest one.
export function signupDefaults(ctx: Ctx, accountId: string, clubId: string) {
  const { club } = requireAdmin(ctx, accountId, clubId)
  const last = get<SignupRow>(ctx.db, 'SELECT * FROM signups WHERE club_id = ? ORDER BY created_at DESC LIMIT 1', clubId)
  return {
    date: todayIn(club.time_zone, ctx.now),
    start: last?.start_time ?? DEFAULT_START,
    end: last?.end_time ?? DEFAULT_END,
    venue: last?.venue ?? '',
    spots: last?.spots ?? DEFAULT_SPOTS,
  }
}

export function createSignup(ctx: Ctx, accountId: string, clubId: string, input: Record<string, unknown>): string {
  return tx(ctx.db, () => {
    const { club } = requireAdmin(ctx, accountId, clubId)
    const f = checkFields(input)
    if (f.date < todayIn(club.time_zone, ctx.now)) throw new AppError('signup.dateInPast')
    const id = newId()
    run(
      ctx.db,
      `INSERT INTO signups (id, club_id, date, start_time, end_time, venue, spots, deadline, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      clubId,
      f.date,
      f.start,
      f.end,
      f.venue,
      f.spots,
      f.deadline,
      accountId,
      ctx.now,
      ctx.now,
    )
    return id
  })
}

export function updateSignup(ctx: Ctx, accountId: string, signupId: string, input: Record<string, unknown>) {
  tx(ctx.db, () => {
    const { signup, club } = loadForAdmin(ctx, accountId, signupId)
    const f = checkFields(input)
    if (f.date !== signup.date && f.date < todayIn(club.time_zone, ctx.now)) throw new AppError('signup.dateInPast')
    run(
      ctx.db,
      `UPDATE signups SET date = ?, start_time = ?, end_time = ?, venue = ?, spots = ?, deadline = ?, updated_at = ?
       WHERE id = ?`,
      f.date,
      f.start,
      f.end,
      f.venue,
      f.spots,
      f.deadline,
      ctx.now,
      signupId,
    )
  })
}

// Its sessions are kept with their scores and become independent (see the sessions table).
export function deleteSignup(ctx: Ctx, accountId: string, signupId: string): string {
  return tx(ctx.db, () => {
    const { signup } = loadForAdmin(ctx, accountId, signupId)
    run(ctx.db, 'DELETE FROM signups WHERE id = ?', signupId)
    return signup.club_id
  })
}

// The same sign-up 7 days later, with the deadline moved too, and an empty list.
export function copyToNextWeek(ctx: Ctx, accountId: string, signupId: string): string {
  return tx(ctx.db, () => {
    const { signup } = loadForAdmin(ctx, accountId, signupId)
    return createSignup(ctx, accountId, signup.club_id, {
      date: addDays(signup.date, 7),
      start: signup.start_time,
      end: signup.end_time,
      venue: signup.venue,
      spots: signup.spots,
      deadline: shiftDateTime(signup.deadline, 7 * 24 * 60),
    })
  })
}

export function addToSignup(ctx: Ctx, accountId: string, signupId: string, playerId: string) {
  tx(ctx.db, () => {
    const { signup } = loadForAdmin(ctx, accountId, signupId)
    const player = playerById(ctx, playerId)
    if (!player || player.club_id !== signup.club_id || !player.active) throw new AppError('player.notFound')
    addEntry(ctx, signupId, playerId, accountId)
  })
}

export function removeFromSignup(ctx: Ctx, accountId: string, signupId: string, playerId: string) {
  tx(ctx.db, () => {
    loadForAdmin(ctx, accountId, signupId)
    run(ctx.db, 'DELETE FROM signup_entries WHERE signup_id = ? AND player_id = ?', signupId, playerId)
  })
}

// ---------- Members ----------

// Signs the member's own player up; returns whether they are on the list or waiting.
export function signUp(ctx: Ctx, accountId: string, signupId: string): MyPlace {
  return tx(ctx.db, () => {
    const { signup, club, me } = loadForMember(ctx, accountId, signupId)
    if (!me.active) throw new AppError('signup.inactive')
    if (phaseAt(times(signup), localNow(ctx, club)) !== 'open') throw new AppError('signup.closedNow')
    addEntry(ctx, signupId, me.id, accountId)
    return placeOf(toView(ctx, signup, club), me.id)
  })
}

// Until the start time a member can take their own name off; the next player waiting moves up.
export function cancelSignUp(ctx: Ctx, accountId: string, signupId: string) {
  tx(ctx.db, () => {
    const { signup, club, me } = loadForMember(ctx, accountId, signupId)
    const phase = phaseAt(times(signup), localNow(ctx, club))
    if (phase === 'started' || phase === 'ended') throw new AppError('signup.startedNow')
    run(ctx.db, 'DELETE FROM signup_entries WHERE signup_id = ? AND player_id = ?', signupId, me.id)
  })
}

// ---------- Reading ----------

export function signupDetail(ctx: Ctx, accountId: string, signupId: string) {
  const { signup, club, me } = loadForMember(ctx, accountId, signupId)
  const view = toView(ctx, signup, club)
  const isAdmin = me.role === 'admin'
  const on = new Set([...view.list, ...view.waiting].map((e) => e.playerId))
  const addable = isAdmin
    ? all<{ id: string; name: string }>(
        ctx.db,
        `SELECT id, display_name AS name FROM players WHERE club_id = ? AND active = 1 ORDER BY display_name COLLATE NOCASE`,
        club.id,
      ).filter((p) => !on.has(p.id))
    : []
  const sessions = sessionsOf(ctx, signup.id)
  // Sessions up next have no results yet and leave nobody out.
  const standings: SignupStandings = {
    ...combineStandings(sessions.filter((s) => s.status !== 'waiting')),
    finished: sessions.reduce((sum, s) => sum + s.finished, 0),
  }
  return {
    signup: view,
    clubName: club.name,
    me: { playerId: me.id, active: !!me.active, isAdmin, place: placeOf(view, me.id) },
    addable,
    sessions: sessions.map(({ players: _players, matches: _matches, ...session }): SignupSession => session),
    standings,
    names: sessions.length ? playerNames(ctx, club.id) : {},
  }
}

export interface SignupListItem extends SignupView {
  mine: MyPlace
}

// Sign-ups that have not ended, nearest first, then past ones, newest first.
export function listSignups(ctx: Ctx, accountId: string, clubId: string, page: number) {
  const { club, me } = requireMember(ctx, accountId, clubId)
  const now = localNow(ctx, club)
  const total = get<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM signups WHERE club_id = ?', clubId)!.n
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages)
  const rows = all<SignupRow>(
    ctx.db,
    `SELECT * FROM signups WHERE club_id = ?
     ORDER BY (date || ' ' || end_time) <= ?,
       CASE WHEN (date || ' ' || end_time) > ? THEN date || ' ' || start_time END,
       date || ' ' || start_time DESC, created_at DESC
     LIMIT ? OFFSET ?`,
    clubId,
    now,
    now,
    PAGE_SIZE,
    (current - 1) * PAGE_SIZE,
  )
  return {
    page: current,
    pages,
    isAdmin: me.role === 'admin',
    meActive: !!me.active,
    signups: rows.map((row): SignupListItem => {
      const view = toView(ctx, row, club)
      return { ...view, mine: placeOf(view, me.id) }
    }),
  }
}

// The sign-ups Home shows: those that have not ended, nearest first.
export function homeSignups(ctx: Ctx, accountId: string, clubId: string) {
  const { club, me } = requireMember(ctx, accountId, clubId)
  const rows = all<SignupRow>(
    ctx.db,
    `SELECT * FROM signups WHERE club_id = ? AND (date || ' ' || end_time) > ?
     ORDER BY date, start_time, created_at LIMIT ?`,
    clubId,
    localNow(ctx, club),
    HOME_LIMIT,
  )
  return {
    isAdmin: me.role === 'admin',
    meActive: !!me.active,
    signups: rows.map((row): SignupListItem => {
      const view = toView(ctx, row, club)
      return { ...view, mine: placeOf(view, me.id) }
    }),
  }
}

// For a shared link: members go to the sign-up. Anyone else sees when and where it is and how
// many signed up, but no names, and can ask to join the club from there.
export function signupLink(ctx: Ctx, accountId: string, signupId: string) {
  const row = signupById(ctx, signupId)
  if (!row) return null
  const club = clubById(ctx, row.club_id)!
  const { list, waiting, date, start, end, venue, spots, deadline, phase } = toView(ctx, row, club)
  const join = joinState(ctx, accountId, club.id)
  return {
    club: { id: club.id, name: club.name },
    ...join,
    member: join.state === 'member',
    // The pending request is for this sign-up, for another one, or only for the club.
    wants: join.requestSignupId === null ? 'club' : join.requestSignupId === signupId ? 'this' : 'other',
    signup: { id: signupId, date, start, end, venue, spots, deadline, phase, count: list.length, waitingCount: waiting.length },
  } as const
}

// Asks to join the sign-up's club and to be put on the sign-up when an administrator approves.
// A request already waiting is kept and gets the sign-up added.
export function requestFromSignup(ctx: Ctx, accountId: string, signupId: string, nameInput: unknown) {
  tx(ctx.db, () => {
    const signup = signupById(ctx, signupId)
    if (!signup) throw new AppError('signup.notFound')
    const { state, requestId } = joinState(ctx, accountId, signup.club_id)
    // Asking after the deadline is only about the club.
    const open = phaseAt(times(signup), localNow(ctx, clubById(ctx, signup.club_id)!)) === 'open'
    if (state === 'pending') {
      if (!open) throw new AppError('signup.closedNow')
      run(ctx.db, 'UPDATE join_requests SET signup_id = ? WHERE id = ?', signupId, requestId)
      return
    }
    createJoinRequest(ctx, accountId, signup.club_id, nameInput, open ? signupId : null)
  })
}

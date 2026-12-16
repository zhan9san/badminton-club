import { describe, expect, test } from 'vitest'
import { generateSchedule } from '@/lib/domain/schedule'
import { createClub, requireMember } from '@/lib/server/clubs'
import type { Ctx } from '@/lib/server/context'
import { all, get, run } from '@/lib/server/db'
import { AppError } from '@/lib/server/errors'
import {
  AUTO_END_AFTER,
  confirmSession,
  correctResult,
  deleteSession,
  endExpiredSessions,
  endSession,
  myHistory,
  newSessionStart,
  postponeMatch,
  saveResult,
  sessionDetail,
} from '@/lib/server/sessions'
import { makeClub, makeMember, testCtx } from './helpers'

function setup(ctx: Ctx) {
  const club = makeClub(ctx, ['Amy', 'Kevin', 'Tony', 'Wang', 'Zhe'])
  const jack = get<{ id: string }>(ctx.db, 'SELECT id FROM players WHERE account_id = ?', club.admin.accountId)!.id
  const playerIds = [jack, ...Object.values(club.ids)]
  const sessionId = confirmSession(ctx, club.admin.accountId, club.clubId, {
    title: 'Week 1',
    date: '2026-12-16',
    playerIds,
    schedule: generateSchedule(playerIds),
  })
  return { ...club, sessionId, playerIds }
}

function match(ctx: Ctx, sessionId: string, n: number) {
  return get<{ id: string; version: number; status: string; score_a: number | null }>(
    ctx.db,
    'SELECT id, version, status, score_a FROM matches WHERE session_id = ? AND match_number = ?',
    sessionId,
    n,
  )!
}

function code(fn: () => unknown): string {
  try {
    fn()
  } catch (error) {
    return (error as AppError).code
  }
  return 'no error'
}

describe('sessions', () => {
  test('a confirmed session has every match, with match 1 current', () => {
    const ctx = testCtx()
    const { sessionId } = setup(ctx)
    const rows = all<{ status: string }>(ctx.db, 'SELECT status FROM matches WHERE session_id = ? ORDER BY match_number', sessionId)
    expect(rows.map((r) => r.status)).toEqual(['current', ...Array(8).fill('pending')])
  })

  test('a tampered schedule is refused', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const schedule = generateSchedule(club.playerIds)
    schedule[1] = schedule[0]
    const input = { title: 'Bad', date: '2026-12-16', playerIds: club.playerIds, schedule }
    expect(code(() => confirmSession(ctx, club.admin.accountId, club.clubId, input))).toBe('session.invalidSchedule')
  })

  test('only the current match can be scored', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    const third = match(ctx, sessionId, 3)
    expect(code(() => saveResult(ctx, admin.accountId, { matchId: third.id, scoreA: 21, scoreB: 10, expectedVersion: 0 }))).toBe(
      'match.notCurrent',
    )
  })

  test('only admins can save or correct scores', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const amy = makeMember(ctx, club, 'Lily')
    const first = match(ctx, club.sessionId, 1)
    const input = { matchId: first.id, scoreA: 21, scoreB: 10, expectedVersion: 0 }
    expect(code(() => saveResult(ctx, amy.viewer.accountId, input))).toBe('auth.adminOnly')
    saveResult(ctx, club.admin.accountId, input)
    expect(code(() => correctResult(ctx, amy.viewer.accountId, { ...input, expectedVersion: 1 }))).toBe('auth.adminOnly')
  })

  test('a stale save is rejected and returns the latest saved match', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    const first = match(ctx, sessionId, 1)
    saveResult(ctx, admin.accountId, { matchId: first.id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    try {
      saveResult(ctx, admin.accountId, { matchId: first.id, scoreA: 10, scoreB: 21, expectedVersion: 0 })
      expect.unreachable()
    } catch (error) {
      expect((error as AppError).code).toBe('match.stale')
      expect((error as AppError).data).toMatchObject({ scoreA: 21, scoreB: 15, version: 1 })
    }
    expect(match(ctx, sessionId, 1).score_a).toBe(21)
  })

  test('saving a result and opening the next match succeed or fail together', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    ctx.db.exec(`CREATE TRIGGER fail BEFORE UPDATE ON sessions BEGIN SELECT RAISE(ABORT, 'boom'); END`)
    const first = match(ctx, sessionId, 1)
    expect(() => saveResult(ctx, admin.accountId, { matchId: first.id, scoreA: 21, scoreB: 15, expectedVersion: 0 })).toThrow('boom')
    expect(match(ctx, sessionId, 1)).toMatchObject({ status: 'current', version: 0, score_a: null })
    expect(match(ctx, sessionId, 2).status).toBe('pending')
  })

  test('correcting a score uses the same version check', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    const first = match(ctx, sessionId, 1)
    saveResult(ctx, admin.accountId, { matchId: first.id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    correctResult(ctx, admin.accountId, { matchId: first.id, scoreA: 15, scoreB: 21, expectedVersion: 1 })
    expect(code(() => correctResult(ctx, admin.accountId, { matchId: first.id, scoreA: 21, scoreB: 1, expectedVersion: 1 }))).toBe(
      'match.stale',
    )
    expect(match(ctx, sessionId, 1)).toMatchObject({ version: 2, score_a: 15 })
  })

  test('ending needs a finished match and deleting needs none', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    expect(code(() => endSession(ctx, admin.accountId, sessionId))).toBe('session.noFinished')
    const first = match(ctx, sessionId, 1)
    saveResult(ctx, admin.accountId, { matchId: first.id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    expect(code(() => deleteSession(ctx, admin.accountId, sessionId))).toBe('session.hasFinished')
    endSession(ctx, admin.accountId, sessionId)
    expect(all(ctx.db, 'SELECT id FROM matches WHERE session_id = ?', sessionId)).toHaveLength(1)
  })

  test('nobody outside the club can read its sessions', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const other = makeClub(ctx)
    expect(code(() => sessionDetail(ctx, other.admin.accountId, club.sessionId))).toBe('session.notFound')
    expect(code(() => requireMember(ctx, other.admin.accountId, club.clubId))).toBe('club.notFound')
    createClub(ctx, other.admin, { name: 'Another', timeZone: 'UTC', playerName: 'Jack' })
    expect(code(() => myHistory(ctx, other.admin.accountId, club.clubId))).toBe('club.notFound')
  })

  test('history totals cover every finished match, not only the loaded page', () => {
    const ctx = testCtx()
    const club = makeClub(ctx, ['Amy', 'Kevin', 'Tony', 'Wang', 'Zhe'])
    const jack = get<{ id: string }>(ctx.db, 'SELECT id FROM players WHERE account_id = ?', club.admin.accountId)!.id
    const playerIds = [jack, ...Object.values(club.ids)]
    for (let s = 0; s < 4; s++) {
      const sessionId = confirmSession(ctx, club.admin.accountId, club.clubId, {
        title: `S${s}`,
        date: `2026-12-0${s + 1}`,
        playerIds,
        schedule: generateSchedule(playerIds),
      })
      for (let n = 1; n <= 9; n++) {
        const m = match(ctx, sessionId, n)
        saveResult(ctx, club.admin.accountId, { matchId: m.id, scoreA: 21, scoreB: n, expectedVersion: m.version })
      }
    }
    const first = myHistory(ctx, club.admin.accountId, club.clubId, 0)
    expect(first.matches).toHaveLength(20)
    expect(first.totals.matches).toBe(24)
    expect(first.hasMore).toBe(true)
    expect(first.matches[0].date).toBe('2026-12-04')
    const second = myHistory(ctx, club.admin.accountId, club.clubId, first.nextOffset)
    expect(second.matches).toHaveLength(4)
    expect(second.hasMore).toBe(false)
  })
})

describe('play later', () => {
  function score(ctx: Ctx, accountId: string, sessionId: string, n: number) {
    const m = match(ctx, sessionId, n)
    saveResult(ctx, accountId, { matchId: m.id, scoreA: 21, scoreB: 10, expectedVersion: m.version })
  }
  function later(ctx: Ctx, accountId: string, sessionId: string, n: number) {
    return postponeMatch(ctx, accountId, { matchId: match(ctx, sessionId, n).id })
  }
  function current(ctx: Ctx, sessionId: string): number {
    const row = get<{ n: number }>(ctx.db, `SELECT match_number AS n FROM matches WHERE session_id = ? AND status = 'current'`, sessionId)
    const session = get<{ n: number }>(ctx.db, 'SELECT current_match_number AS n FROM sessions WHERE id = ?', sessionId)
    expect(session?.n).toBe(row?.n)
    return row!.n
  }

  test('the next match starts, and the moved match is played right after it', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    expect(later(ctx, admin.accountId, sessionId, 1)).toMatchObject({ matchNumber: 1, nextMatchNumber: 2 })
    expect(current(ctx, sessionId)).toBe(2)
    const views = sessionDetail(ctx, admin.accountId, sessionId).matches
    expect(views.filter((m) => m.later).map((m) => m.number)).toEqual([1])
    score(ctx, admin.accountId, sessionId, 2)
    expect(current(ctx, sessionId)).toBe(1)
    // A page opened before the move can score it once it is current again.
    expect(saveResult(ctx, admin.accountId, { matchId: match(ctx, sessionId, 1).id, scoreA: 21, scoreB: 10, expectedVersion: 0 })).toBeTruthy()
    expect(current(ctx, sessionId)).toBe(3)
    expect(sessionDetail(ctx, admin.accountId, sessionId).matches.some((m) => m.later)).toBe(false)
  })

  test('moving two matches later in a row plays both after the next one, in order', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    later(ctx, admin.accountId, sessionId, 1)
    later(ctx, admin.accountId, sessionId, 2)
    expect(current(ctx, sessionId)).toBe(3)
    score(ctx, admin.accountId, sessionId, 3)
    expect(current(ctx, sessionId)).toBe(1)
    score(ctx, admin.accountId, sessionId, 1)
    expect(current(ctx, sessionId)).toBe(2)
  })

  test('after the last match in the schedule, the earliest unplayed match comes next', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    for (let n = 1; n <= 7; n++) score(ctx, admin.accountId, sessionId, n)
    later(ctx, admin.accountId, sessionId, 8)
    expect(current(ctx, sessionId)).toBe(9)
    later(ctx, admin.accountId, sessionId, 9)
    expect(current(ctx, sessionId)).toBe(8)
  })

  test('the only match left to play cannot be moved to later', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    for (let n = 1; n <= 8; n++) score(ctx, admin.accountId, sessionId, n)
    expect(code(() => later(ctx, admin.accountId, sessionId, 9))).toBe('match.lastUnplayed')
    expect(current(ctx, sessionId)).toBe(9)
  })

  test('only admins can play a match later', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const lily = makeMember(ctx, club, 'Lily')
    expect(code(() => later(ctx, lily.viewer.accountId, club.sessionId, 1))).toBe('auth.adminOnly')
    expect(current(ctx, club.sessionId)).toBe(1)
  })

  test('a page that still shows the moved match as current can neither score nor move it', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    const first = match(ctx, sessionId, 1)
    later(ctx, admin.accountId, sessionId, 1)
    expect(
      code(() => saveResult(ctx, admin.accountId, { matchId: first.id, scoreA: 21, scoreB: 10, expectedVersion: first.version })),
    ).toBe('match.notCurrent')
    expect(code(() => later(ctx, admin.accountId, sessionId, 1))).toBe('match.notCurrent')
    expect(current(ctx, sessionId)).toBe(2)
  })
})

describe('automatic end', () => {
  const after = (ctx: Ctx, ms: number): Ctx => ({ ...ctx, now: ctx.now + ms })
  const HOUR = AUTO_END_AFTER / 12

  test('an active session says when it ends, in the club time zone', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    // Started 2026-12-15 12:00 UTC, which is 20:00 in Shanghai.
    expect(sessionDetail(ctx, admin.accountId, sessionId).session).toMatchObject({
      endsAt: '2026-12-16 08:00',
      endedAutomatically: false,
    })
  })

  test('12 hours after it started, a session ends like End Session, even right after a score', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    const late = after(ctx, 11 * HOUR)
    saveResult(late, admin.accountId, { matchId: match(ctx, sessionId, 1).id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    expect(endExpiredSessions(after(ctx, AUTO_END_AFTER - 1), admin.accountId)).toBe(0)
    expect(sessionDetail(ctx, admin.accountId, sessionId).session.status).toBe('active')

    expect(endExpiredSessions(after(ctx, AUTO_END_AFTER), admin.accountId)).toBe(1)
    const detail = sessionDetail(ctx, admin.accountId, sessionId)
    expect(detail.session).toMatchObject({
      status: 'completed',
      currentMatchNumber: null,
      endsAt: null,
      endedAutomatically: true,
    })
    expect(detail.matches.map((m) => m.status)).toEqual(['finished'])
    expect(detail.standingsAfter).toBe(1)
    expect(endExpiredSessions(after(ctx, AUTO_END_AFTER + HOUR), admin.accountId)).toBe(0)
  })

  test("only the account's clubs are checked, so other clubs' sessions wait for their own members", () => {
    const ctx = testCtx()
    const mine = setup(ctx)
    const other = setup(ctx)
    for (const club of [mine, other]) {
      const first = match(ctx, club.sessionId, 1)
      saveResult(ctx, club.admin.accountId, { matchId: first.id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    }
    expect(endExpiredSessions(after(ctx, AUTO_END_AFTER), mine.admin.accountId)).toBe(1)
    expect(sessionDetail(ctx, other.admin.accountId, other.sessionId).session.status).toBe('active')
    expect(endExpiredSessions(after(ctx, AUTO_END_AFTER), other.admin.accountId)).toBe(1)
  })

  test('a session with no finished match is deleted instead', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    endExpiredSessions(after(ctx, AUTO_END_AFTER), admin.accountId)
    expect(code(() => sessionDetail(ctx, admin.accountId, sessionId))).toBe('session.notFound')
    expect(all(ctx.db, 'SELECT id FROM matches WHERE session_id = ?', sessionId)).toHaveLength(0)
  })

  test('a session an admin ended is not marked as ended automatically, and stays as it is', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    saveResult(ctx, admin.accountId, { matchId: match(ctx, sessionId, 1).id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    endSession(ctx, admin.accountId, sessionId)
    expect(endExpiredSessions(after(ctx, AUTO_END_AFTER), admin.accountId)).toBe(0)
    expect(sessionDetail(ctx, admin.accountId, sessionId).session).toMatchObject({
      status: 'completed',
      endedAutomatically: false,
    })
  })

  test('saving or moving a match of a session that ended changes nothing and says why', () => {
    const ctx = testCtx()
    const { admin, sessionId } = setup(ctx)
    saveResult(ctx, admin.accountId, { matchId: match(ctx, sessionId, 1).id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    const second = match(ctx, sessionId, 2)
    const late = after(ctx, AUTO_END_AFTER)
    endExpiredSessions(late, admin.accountId)
    expect(
      code(() => saveResult(late, admin.accountId, { matchId: second.id, scoreA: 21, scoreB: 10, expectedVersion: 0 })),
    ).toBe('match.sessionEnded')
    expect(code(() => postponeMatch(late, admin.accountId, { matchId: second.id }))).toBe('match.sessionEnded')
    expect(all(ctx.db, 'SELECT id FROM matches WHERE session_id = ?', sessionId)).toHaveLength(1)
  })
})

describe('new session start', () => {
  test("lists each date's titles, and Play Again ticks the earlier session's players still in the club", () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const start = newSessionStart(ctx, club.admin.accountId, club.clubId, club.sessionId)
    expect(start.titlesByDate).toEqual({ '2026-12-16': ['Week 1'] })
    expect(start.selected).toEqual(club.playerIds)
    expect(newSessionStart(ctx, club.admin.accountId, club.clubId).selected).toEqual([])

    run(ctx.db, 'UPDATE players SET active = 0 WHERE id = ?', club.playerIds[1])
    expect(newSessionStart(ctx, club.admin.accountId, club.clubId, club.sessionId).selected).toEqual([
      club.playerIds[0],
      ...club.playerIds.slice(2),
    ])
  })

  test("only the club's admins can start one, and another club's session is ignored", () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const other = setup(ctx)
    const lily = makeMember(ctx, club, 'Lily')
    expect(code(() => newSessionStart(ctx, lily.viewer.accountId, club.clubId))).toBe('auth.adminOnly')
    expect(newSessionStart(ctx, club.admin.accountId, club.clubId, other.sessionId).selected).toEqual([])
  })
})

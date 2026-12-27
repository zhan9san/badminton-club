import { describe, expect, test } from 'vitest'
import { suggestTitle } from '@/lib/domain/names'
import { generateSchedule } from '@/lib/domain/schedule'
import { createClub, requireMember } from '@/lib/server/clubs'
import type { Ctx } from '@/lib/server/context'
import { all, get, run } from '@/lib/server/db'
import { AppError } from '@/lib/server/errors'
import {
  AUTO_END_AFTER,
  clubHome,
  cloneSession,
  cloneStart,
  confirmSession,
  correctResult,
  deleteSession,
  endExpiredSessions,
  endSession,
  myHistory,
  newSessionStart,
  postponeMatch,
  regenerateWaitingSession,
  replaceWaitingSession,
  saveResult,
  sessionDetail,
  startWaitingSession,
  waitingSessionDraft,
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
  test("lists each date's titles", () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const start = newSessionStart(ctx, club.admin.accountId, club.clubId)
    expect(start).toEqual({ titlesByDate: { '2026-12-16': ['Week 1'] }, selected: [] })
  })

  test("only the club's admins can start one", () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const lily = makeMember(ctx, club, 'Lily')
    expect(code(() => newSessionStart(ctx, lily.viewer.accountId, club.clubId))).toBe('auth.adminOnly')
  })
})

describe('clone and up next', () => {
  const after = (ctx: Ctx, ms: number): Ctx => ({ ...ctx, now: ctx.now + ms })
  const HOUR = AUTO_END_AFTER / 12

  // Clones as the review screen does, unchanged: `later` waits behind the line, `now` does not.
  function clone(ctx: Ctx, accountId: string, sessionId: string, start: 'later' | 'now' = 'later') {
    const from = cloneStart(ctx, accountId, sessionId)
    const title = suggestTitle(from.date, from.titlesByDate[from.date] ?? [])
    const made = cloneSession(ctx, accountId, sessionId, {
      title,
      date: from.date,
      playerIds: from.selected,
      schedule: generateSchedule(from.selected),
      later: start === 'later',
    })
    return { ...made, title }
  }

  function statusOf(ctx: Ctx, sessionId: string) {
    return get<{ status: string }>(ctx.db, 'SELECT status FROM sessions WHERE id = ?', sessionId)?.status ?? 'deleted'
  }

  // Scores every match of the session in turn; the last score completes it.
  function playAll(ctx: Ctx, accountId: string, sessionId: string) {
    let result: ReturnType<typeof saveResult> | null = null
    for (;;) {
      const current = get<{ id: string; version: number }>(
        ctx.db,
        `SELECT id, version FROM matches WHERE session_id = ? AND status = 'current'`,
        sessionId,
      )
      if (!current) return result!
      result = saveResult(ctx, accountId, { matchId: current.id, scoreA: 21, scoreB: 15, expectedVersion: current.version })
    }
  }

  test('a clone of a session being played waits up next, with the same players, a new schedule and the next name', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const made = clone(ctx, club.admin.accountId, club.sessionId)
    expect(made).toMatchObject({ status: 'waiting', title: '2026-12-16 02' })
    const detail = sessionDetail(ctx, club.admin.accountId, made.id)
    expect(detail.session).toMatchObject({
      status: 'waiting',
      date: '2026-12-16',
      currentMatchNumber: null,
      endsAt: null,
      after: ['Week 1'],
    })
    expect([...detail.players].sort()).toEqual([...club.playerIds].sort())
    expect(detail.matches.map((m) => m.status)).toEqual(Array(9).fill('pending'))
    expect(sessionDetail(ctx, club.admin.accountId, club.sessionId).session.status).toBe('active')
  })

  test('the last score starts the session up next; further clones wait their turn in order', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const second = clone(ctx, club.admin.accountId, club.sessionId)
    const third = clone(ctx, club.admin.accountId, club.sessionId)
    expect(third.title).toBe('2026-12-16 03')
    expect(sessionDetail(ctx, club.admin.accountId, third.id).session.after).toEqual([second.title])

    const later = after(ctx, HOUR)
    expect(playAll(later, club.admin.accountId, club.sessionId)).toMatchObject({ completed: true, nextSessionId: second.id })
    const started = sessionDetail(later, club.admin.accountId, second.id)
    expect(started.session).toMatchObject({ status: 'active', currentMatchNumber: 1, endsAt: '2026-12-16 09:00' })
    expect(started.matches[0].status).toBe('current')
    expect(statusOf(ctx, third.id)).toBe('waiting')
    expect(sessionDetail(ctx, club.admin.accountId, third.id).session.after).toEqual([second.title])

    saveResult(later, club.admin.accountId, { matchId: match(ctx, second.id, 1).id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    expect(endSession(later, club.admin.accountId, second.id).nextSessionId).toBe(third.id)
  })

  test('End Session and deleting the session being played start the one up next', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const second = clone(ctx, club.admin.accountId, club.sessionId)
    const third = clone(ctx, club.admin.accountId, club.sessionId)
    saveResult(ctx, club.admin.accountId, { matchId: match(ctx, club.sessionId, 1).id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    expect(endSession(ctx, club.admin.accountId, club.sessionId)).toEqual({ clubId: club.clubId, nextSessionId: second.id })
    expect(deleteSession(ctx, club.admin.accountId, second.id)).toEqual({
      clubId: club.clubId,
      signupId: null,
      nextSessionId: third.id,
    })
    expect(statusOf(ctx, third.id)).toBe('active')
  })

  test('a clone with nothing being played starts at once', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    playAll(ctx, club.admin.accountId, club.sessionId)
    const made = clone(ctx, club.admin.accountId, club.sessionId)
    expect(made.status).toBe('active')
    expect(sessionDetail(ctx, club.admin.accountId, made.id).session.currentMatchNumber).toBe(1)
  })

  test("a session of an earlier day is cloned to today, on its own", () => {
    const ctx = testCtx()
    const club = setup(ctx)
    run(ctx.db, `UPDATE sessions SET date = '2026-12-01' WHERE id = ?`, club.sessionId)
    const made = clone(ctx, club.admin.accountId, club.sessionId)
    expect(made).toMatchObject({ status: 'active', title: '2026-12-15 01' })
    expect(sessionDetail(ctx, club.admin.accountId, made.id).session.date).toBe('2026-12-15')
  })

  test('the review starts with the players still in the club, also fewer than 5; only admins clone', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const member = makeMember(ctx, club, 'Ben')
    expect(code(() => cloneStart(ctx, member.viewer.accountId, club.sessionId))).toBe('auth.adminOnly')
    expect(cloneStart(ctx, club.admin.accountId, club.sessionId).selected).toEqual(club.playerIds)
    run(ctx.db, 'UPDATE players SET active = 0 WHERE id IN (?, ?)', club.ids.Amy, club.ids.Kevin)
    const left = cloneStart(ctx, club.admin.accountId, club.sessionId).selected
    expect(left).toHaveLength(4)
    const input = { title: 'Next', date: '2026-12-16', schedule: generateSchedule(club.playerIds), later: false }
    expect(code(() => cloneSession(ctx, club.admin.accountId, club.sessionId, { ...input, playerIds: left }))).toBe('session.playerCount')
    expect(code(() => cloneSession(ctx, club.admin.accountId, club.sessionId, { ...input, playerIds: club.playerIds }))).toBe(
      'session.playersChanged',
    )
    const five = [...left, member.playerId]
    const made = { ...input, playerIds: five, schedule: generateSchedule(five) }
    expect(code(() => cloneSession(ctx, member.viewer.accountId, club.sessionId, made))).toBe('auth.adminOnly')
    expect(sessionDetail(ctx, club.admin.accountId, cloneSession(ctx, club.admin.accountId, club.sessionId, made).id).players).toEqual(five)
  })

  test('the review tells which sessions are still being played, and whether the clone can wait', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    saveResult(ctx, club.admin.accountId, { matchId: match(ctx, club.sessionId, 1).id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    expect(cloneStart(ctx, club.admin.accountId, club.sessionId)).toMatchObject({
      canWait: true,
      playing: [{ id: club.sessionId, title: 'Week 1', finished: 1, matchCount: 9, players: club.playerIds }],
    })
    endSession(ctx, club.admin.accountId, club.sessionId)
    expect(cloneStart(ctx, club.admin.accountId, club.sessionId)).toMatchObject({ canWait: false, playing: [] })
  })

  test('a clone started now is played at the same time, and both can be scored', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const admin = club.admin.accountId
    const second = clone(ctx, admin, club.sessionId, 'now')
    expect(second.status).toBe('active')
    for (const id of [club.sessionId, second.id]) {
      saveResult(ctx, admin, { matchId: match(ctx, id, 1).id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
      expect(sessionDetail(ctx, admin, id).session).toMatchObject({ status: 'active', currentMatchNumber: 2 })
    }
    expect(clubHome(ctx, admin, club.clubId).cards.map((c) => c.sessionId)).toEqual([second.id, club.sessionId])
  })

  test('a session up next starts only when every session ahead of it has ended', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const admin = club.admin.accountId
    const second = clone(ctx, admin, club.sessionId, 'now')
    const third = clone(ctx, admin, club.sessionId)
    expect(sessionDetail(ctx, admin, third.id).session.after).toEqual(['Week 1', second.title])
    expect(playAll(ctx, admin, club.sessionId)).toMatchObject({ completed: true, nextSessionId: null })
    expect(statusOf(ctx, third.id)).toBe('waiting')
    expect(playAll(ctx, admin, second.id)).toMatchObject({ completed: true, nextSessionId: third.id })
  })

  test('a session up next can start now; one started ahead of its turn does not hold back those before it', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const admin = club.admin.accountId
    const member = makeMember(ctx, club, 'Ben')
    const second = clone(ctx, admin, club.sessionId)
    const third = clone(ctx, admin, club.sessionId)
    expect(code(() => startWaitingSession(ctx, member.viewer.accountId, third.id))).toBe('auth.adminOnly')
    const later = after(ctx, HOUR)
    expect(startWaitingSession(later, admin, third.id)).toBe(club.clubId)
    expect(sessionDetail(later, admin, third.id).session).toMatchObject({ status: 'active', currentMatchNumber: 1, endsAt: '2026-12-16 09:00' })
    expect(match(ctx, third.id, 1).status).toBe('current')
    expect(code(() => startWaitingSession(later, admin, third.id))).toBe('session.alreadyStarted')
    expect([statusOf(ctx, club.sessionId), statusOf(ctx, second.id)]).toEqual(['active', 'waiting'])
    expect(playAll(later, admin, club.sessionId).nextSessionId).toBe(second.id)
  })

  test('ending automatically keeps the line while another of its sessions is being played', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const admin = club.admin.accountId
    const late = after(ctx, 11 * HOUR)
    const second = clone(late, admin, club.sessionId, 'now')
    const third = clone(late, admin, club.sessionId)
    expect(endExpiredSessions(after(ctx, AUTO_END_AFTER), admin)).toBe(1)
    expect([statusOf(ctx, club.sessionId), statusOf(ctx, second.id), statusOf(ctx, third.id)]).toEqual(['deleted', 'active', 'waiting'])
  })

  test('two sessions that end automatically together remove the one up next between them', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const admin = club.admin.accountId
    const second = clone(ctx, admin, club.sessionId)
    const third = clone(ctx, admin, club.sessionId, 'now')
    endExpiredSessions(after(ctx, AUTO_END_AFTER), admin)
    expect([club.sessionId, second.id, third.id].map((id) => statusOf(ctx, id))).toEqual(['deleted', 'deleted', 'deleted'])
  })

  test('a session up next can change players or get a new schedule until it starts', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const made = clone(ctx, club.admin.accountId, club.sessionId)
    const five = club.playerIds.slice(0, 5)
    const input = { title: 'Late game', date: '2026-12-16', playerIds: five, schedule: generateSchedule(five) }
    expect(replaceWaitingSession(ctx, club.admin.accountId, made.id, input)).toBe(club.clubId)
    let detail = sessionDetail(ctx, club.admin.accountId, made.id)
    expect(detail.session).toMatchObject({ title: 'Late game', status: 'waiting' })
    expect(detail.players).toHaveLength(5)
    expect(detail.matches.map((m) => m.status)).toEqual(Array(5).fill('pending'))

    regenerateWaitingSession(ctx, club.admin.accountId, made.id)
    detail = sessionDetail(ctx, club.admin.accountId, made.id)
    expect(detail.matches).toHaveLength(5)
    expect(detail.matches.every((m) => m.status === 'pending')).toBe(true)

    playAll(ctx, club.admin.accountId, club.sessionId)
    expect(code(() => regenerateWaitingSession(ctx, club.admin.accountId, made.id))).toBe('session.alreadyStarted')
    expect(code(() => replaceWaitingSession(ctx, club.admin.accountId, made.id, input))).toBe('session.alreadyStarted')
  })

  test('a mixed rotation is kept by a clone, a new schedule and Change Players, and is steady by default', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const admin = club.admin.accountId
    expect(cloneStart(ctx, admin, club.sessionId).rotation).toBe('steady')
    const input = {
      title: 'Mixed',
      date: '2026-12-16',
      playerIds: club.playerIds,
      schedule: generateSchedule(club.playerIds, Math.random, 'mixed'),
      rotation: 'mixed',
      later: true,
    }
    const steady = { ...input, schedule: generateSchedule(club.playerIds) }
    expect(code(() => cloneSession(ctx, admin, club.sessionId, steady))).toBe('session.invalidSchedule')
    const made = cloneSession(ctx, admin, club.sessionId, input)
    expect(sessionDetail(ctx, admin, made.id).session.playerCount).toBe(6)
    expect(cloneStart(ctx, admin, made.id).rotation).toBe('mixed')
    regenerateWaitingSession(ctx, admin, made.id)
    expect(waitingSessionDraft(ctx, admin, made.id).rotation).toBe('mixed')
    replaceWaitingSession(ctx, admin, made.id, { ...steady, rotation: 'steady' })
    expect(waitingSessionDraft(ctx, admin, made.id).rotation).toBe('steady')
  })

  test("Home's card shows the pairs of the match being played and how many matches are done", () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const first = match(ctx, club.sessionId, 1)
    saveResult(ctx, club.admin.accountId, { matchId: first.id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    const home = clubHome(ctx, club.admin.accountId, club.clubId)
    const second = get<{ a1: string; a2: string; b1: string; b2: string }>(
      ctx.db,
      'SELECT a1, a2, b1, b2 FROM matches WHERE session_id = ? AND match_number = 2',
      club.sessionId,
    )!
    expect(home.cards[0]).toMatchObject({
      currentMatchNumber: 2,
      finished: 1,
      current: { teamA: [second.a1, second.a2], teamB: [second.b1, second.b2] },
    })
    expect(home.names[second.a1]).toBeTruthy()
    expect(home.today).toBe('2026-12-15')
  })

  test('players with no match left in the session being played see their first match up next on Home', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const ben = makeMember(ctx, club, 'Ben')
    const five = club.playerIds.slice(0, 4).concat(ben.playerId)
    const made = clone(ctx, club.admin.accountId, club.sessionId)
    replaceWaitingSession(ctx, club.admin.accountId, made.id, {
      title: made.title,
      date: '2026-12-16',
      playerIds: five,
      schedule: generateSchedule(five),
    })
    const home = clubHome(ctx, ben.viewer.accountId, club.clubId)
    expect(home.next).toHaveLength(1)
    expect(home.next[0]).toMatchObject({ sessionId: made.id, title: made.title, matchCount: 5 })
    // Jack still has matches to play in the session being played.
    expect(clubHome(ctx, club.admin.accountId, club.clubId).next).toEqual([])
    // With another session of the line being played too, the card is still shown once.
    const others = club.playerIds.slice(0, 5)
    cloneSession(ctx, club.admin.accountId, club.sessionId, {
      title: 'Same time',
      date: '2026-12-16',
      playerIds: others,
      schedule: generateSchedule(others),
      later: false,
    })
    expect(clubHome(ctx, ben.viewer.accountId, club.clubId).next).toHaveLength(1)
  })

  test('12 hours count from when a session started, not from when it was cloned', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const second = clone(ctx, club.admin.accountId, club.sessionId)
    const late = after(ctx, 11 * HOUR)
    playAll(late, club.admin.accountId, club.sessionId)
    // Created 12 hours ago, but started an hour ago.
    expect(endExpiredSessions(after(ctx, AUTO_END_AFTER), club.admin.accountId)).toBe(0)
    expect(statusOf(ctx, second.id)).toBe('active')
    expect(sessionDetail(late, club.admin.accountId, second.id).session.endsAt).toBe('2026-12-16 19:00')

    saveResult(late, club.admin.accountId, { matchId: match(ctx, second.id, 1).id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    expect(endExpiredSessions(after(late, AUTO_END_AFTER), club.admin.accountId)).toBe(1)
    expect(statusOf(ctx, second.id)).toBe('completed')
  })

  test('ending automatically ends the evening: the sessions up next are removed, not started', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const second = clone(ctx, club.admin.accountId, club.sessionId)
    saveResult(ctx, club.admin.accountId, { matchId: match(ctx, club.sessionId, 1).id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    expect(endExpiredSessions(after(ctx, AUTO_END_AFTER), club.admin.accountId)).toBe(1)
    expect(statusOf(ctx, club.sessionId)).toBe('completed')
    expect(statusOf(ctx, second.id)).toBe('deleted')
  })

  test('a session that waited 12 hours without starting is removed', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const made = clone(ctx, club.admin.accountId, club.sessionId)
    run(ctx.db, `UPDATE sessions SET created_at = ? WHERE id = ?`, ctx.now - AUTO_END_AFTER, made.id)
    expect(endExpiredSessions(ctx, club.admin.accountId)).toBe(1)
    expect(statusOf(ctx, made.id)).toBe('deleted')
    expect(statusOf(ctx, club.sessionId)).toBe('active')
  })
})

import { describe, expect, test } from 'vitest'
import { generateSchedule } from '@/lib/domain/schedule'
import { createClub, requireMember } from '@/lib/server/clubs'
import type { Ctx } from '@/lib/server/context'
import { all, get } from '@/lib/server/db'
import { AppError } from '@/lib/server/errors'
import {
  confirmSession,
  correctResult,
  deleteSession,
  endSession,
  myHistory,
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

  test('matches are scored strictly in order', () => {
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

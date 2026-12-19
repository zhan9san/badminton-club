import { describe, expect, test } from 'vitest'
import { normalizeEmail, isValidEmail } from '@/lib/domain/email'
import { colorIndex, formatDiff, formatWinRate, fromPlayerView, initialOf, isValidDate, todayIn } from '@/lib/domain/format'
import { myNextMatch, playOrder } from '@/lib/domain/homeCard'
import { nameKey, suggestTitle, validateName } from '@/lib/domain/names'
import { validateScores } from '@/lib/domain/scores'
import { dateTile } from '@/lib/domain/signups'
import { combineStandings, computeStandings, leaders, type ScoredMatch } from '@/lib/domain/standings'
import { tabOf } from '@/lib/domain/tabs'
import { translator } from '@/lib/i18n/messages'

describe('names', () => {
  test('are trimmed, normalized and compared ignoring case', () => {
    expect(validateName('  Kevin   W ')).toEqual({ ok: true, name: 'Kevin W', key: 'kevin w' })
    expect(nameKey('ＫＥＶＩＮ')).toBe('kevin')
    expect(validateName('   ')).toEqual({ ok: false, error: 'name.required' })
    expect(validateName('x'.repeat(21))).toEqual({ ok: false, error: 'name.tooLong' })
    expect(validateName('🏸'.repeat(20)).ok).toBe(true)
    expect(validateName('张伟').ok).toBe(true)
  })

  test("a suggested session title is the date and that day's session number", () => {
    const day = '2026-12-16'
    expect(suggestTitle(day, [])).toBe('2026-12-16 01')
    expect(suggestTitle(day, ['2026-12-16 01'])).toBe('2026-12-16 02')
    // A renamed first session still counts, so the second is 02.
    expect(suggestTitle(day, ['abc'])).toBe('2026-12-16 02')
    expect(suggestTitle(day, ['abc', '2026-12-16 02'])).toBe('2026-12-16 03')
    // 01 was deleted and 02 is taken, so the next free number is used.
    expect(suggestTitle(day, ['2026-12-16 02'])).toBe('2026-12-16 03')
    expect(suggestTitle(day, Array.from({ length: 99 }, (_, i) => `x${i}`))).toBe('2026-12-16 100')
  })
})

describe('scores', () => {
  test('must be non-negative whole numbers and not equal', () => {
    expect(validateScores('21', '18')).toEqual({ ok: true, scoreA: 21, scoreB: 18, winner: 'A' })
    expect(validateScores(15, 21)).toEqual({ ok: true, scoreA: 15, scoreB: 21, winner: 'B' })
    expect(validateScores('30', '29').ok).toBe(true)
    expect(validateScores('21', '21')).toEqual({ ok: false, error: 'score.equal' })
    for (const bad of ['-1', '20.5', '', 'abc', ' ']) expect(validateScores(bad, '21')).toEqual({ ok: false, error: 'score.invalid' })
  })
})

describe('standings', () => {
  const finished = (a: string[], b: string[], scoreA: number, scoreB: number): ScoredMatch => ({
    status: 'finished',
    teamA: a,
    teamB: b,
    scoreA,
    scoreB,
    winner: scoreA > scoreB ? 'A' : 'B',
  })

  test('rank by wins, then point difference, and equal players share a rank', () => {
    const rows = computeStandings(
      ['amy', 'jack', 'kevin', 'tony', 'wang'],
      [
        finished(['amy', 'jack'], ['kevin', 'tony'], 21, 10),
        finished(['amy', 'kevin'], ['jack', 'tony'], 21, 19),
        { status: 'current', teamA: ['amy', 'tony'], teamB: ['jack', 'kevin'], scoreA: null, scoreB: null, winner: null },
      ],
    )
    const byId = Object.fromEntries(rows.map((r) => [r.playerId, r]))
    expect(byId.amy).toEqual({ playerId: 'amy', played: 2, wins: 2, losses: 0, diff: 13, rank: 1 })
    expect(byId.jack.rank).toBe(2)
    expect(byId.kevin.rank).toBe(3)
    expect(byId.wang.rank).toBe(4)
    expect(byId.tony.rank).toBe(5)
    const tied = computeStandings(['a', 'b', 'c', 'd'], [finished(['a', 'b'], ['c', 'd'], 21, 15)])
    expect(tied.map((r) => r.rank)).toEqual([1, 1, 3, 3])
    expect(leaders(tied).map((r) => r.playerId)).toEqual(['a', 'b'])
    expect(leaders(computeStandings(['a', 'b'], []))).toEqual([])
  })

  test("a sign-up's standings add up its sessions and mark who missed one", () => {
    const { rows, missed } = combineStandings([
      { players: ['amy', 'jack', 'kevin', 'tony', 'wang'], matches: [finished(['amy', 'jack'], ['kevin', 'tony'], 21, 10)] },
      {
        players: ['amy', 'jack', 'kevin', 'tony', 'ben'],
        matches: [
          finished(['amy', 'kevin'], ['jack', 'ben'], 21, 19),
          { status: 'current', teamA: ['amy', 'tony'], teamB: ['jack', 'kevin'], scoreA: null, scoreB: null, winner: null },
        ],
      },
    ])
    const byId = Object.fromEntries(rows.map((r) => [r.playerId, r]))
    expect(byId.amy).toEqual({ playerId: 'amy', played: 2, wins: 2, losses: 0, diff: 13, rank: 1 })
    expect(byId.jack).toMatchObject({ played: 2, wins: 1, losses: 1, diff: 9 })
    expect(byId.wang).toMatchObject({ played: 0, wins: 0 })
    expect(byId.ben).toMatchObject({ played: 1, losses: 1, diff: -2 })
    expect(missed.sort()).toEqual(['ben', 'wang'])
    expect(combineStandings([]).rows).toEqual([])
  })
})

describe('formatting', () => {
  test('win rate is rounded to one decimal and shows a dash with no matches', () => {
    expect(formatWinRate(15, 24)).toBe('62.5%')
    expect(formatWinRate(2, 3)).toBe('66.7%')
    expect(formatWinRate(0, 4)).toBe('0.0%')
    expect(formatWinRate(0, 0)).toBe('—')
    expect(formatDiff(5)).toBe('+5')
    expect(formatDiff(-3)).toBe('-3')
    expect(formatDiff(0)).toBe('0')
  })

  test('a match is shown from the player point of view', () => {
    const match = { teamA: ['a', 'b'], teamB: ['c', 'd'], scoreA: 18, scoreB: 21, winner: 'B' as const }
    expect(fromPlayerView(match, 'c')).toEqual({ myTeam: ['c', 'd'], opponents: ['a', 'b'], myScore: 21, opponentScore: 18, won: true })
    expect(fromPlayerView(match, 'a').won).toBe(false)
  })

  test('dates and time zones', () => {
    expect(isValidDate('2026-02-28')).toBe(true)
    expect(isValidDate('2026-02-30')).toBe(false)
    expect(isValidDate('2026-2-3')).toBe(false)
    const lateUtc = Date.UTC(2026, 0, 1, 20, 0, 0)
    expect(todayIn('Asia/Shanghai', lateUtc)).toBe('2026-01-02')
    expect(todayIn('America/Los_Angeles', lateUtc)).toBe('2026-01-01')
  })

  test('emails', () => {
    expect(normalizeEmail('  Amy@Example.COM ')).toBe('amy@example.com')
    expect(isValidEmail('amy@example.com')).toBe(true)
    expect(isValidEmail('amy@example')).toBe(false)
    expect(isValidEmail('not an email')).toBe(false)
  })
})

describe('home card', () => {
  test('says when the player plays next', () => {
    const order = playOrder(4, [4, 5, 6, 7, 8, 9])
    expect(myNextMatch(order, [4, 6, 9])).toEqual({ kind: 'playing', matchNumber: 4 })
    expect(myNextMatch(order, [5, 9])).toEqual({ kind: 'next', matchNumber: 5 })
    expect(myNextMatch(order, [6, 9])).toEqual({ kind: 'later', matchNumber: 6, matchesAway: 2 })
    expect(myNextMatch(playOrder(8, [8]), [])).toEqual({ kind: 'done' })
  })

  test('a match moved to later is played right after the current match', () => {
    // Match 4 was moved to later while 5 is on court.
    const order = playOrder(5, [4, 5, 6, 9])
    expect(order).toEqual([5, 4, 6, 9])
    expect(myNextMatch(order, [4, 9])).toEqual({ kind: 'next', matchNumber: 4 })
    expect(myNextMatch(order, [9])).toEqual({ kind: 'later', matchNumber: 9, matchesAway: 3 })
  })
})

describe('look', () => {
  test("a player's circle has the first letter of their name and always the same colour", () => {
    expect(initialOf('kevin')).toBe('K')
    expect(initialOf('  张伟')).toBe('张')
    expect(initialOf('🏸 Club')).toBe('🏸')
    expect(colorIndex('Kevin', 8)).toBe(colorIndex(' Kevin ', 8))
    const colours = new Set(['Amy', 'Ben', 'Kevin', 'Tony', 'Wang', 'Zhe', 'Lily', 'Max'].map((n) => colorIndex(n, 8)))
    expect(colours.size).toBeGreaterThan(3)
    for (const c of colours) expect(c).toBeGreaterThanOrEqual(0)
  })

  test('a date tile shows the day of the week, the day and the month', () => {
    expect(dateTile('2026-12-23', translator('en'))).toEqual({ weekday: 'Wed', day: '23', month: 'Dec' })
    expect(dateTile('2027-01-03', translator('zh'))).toEqual({ weekday: '周日', day: '3', month: '1月' })
  })

  test('each screen keeps the tab of the section it belongs to', () => {
    const club = 'c1'
    expect(tabOf('/c/c1', club)).toBe('home')
    expect(tabOf('/c/c1/matches', club)).toBe('matches')
    expect(tabOf('/c/c1/sessions/s1', club)).toBe('sessions')
    expect(tabOf('/c/c1/sessions/new', club)).toBe('sessions')
    expect(tabOf('/c/c1/signups/x', club)).toBe('signups')
    for (const path of ['/c/c1/me', '/c/c1/history', '/c/c1/members', '/c/c1/settings', '/account', '/account/email', '/platform/usage', '/me']) {
      expect(tabOf(path, club)).toBe('me')
    }
    expect(tabOf('/clubs/new', club)).toBeNull()
    expect(tabOf('/c/c10', club)).toBeNull()
  })
})

import { describe, expect, test } from 'vitest'
import { formatFor, generateSchedule, playerCountOf, rotationOf, validateSchedule, type ScheduledMatch } from '@/lib/domain/schedule'

const FIVE = ['jack', 'amy', 'kevin', 'tony', 'wang']
const SIX = [...FIVE, 'zhe']
const SEVEN = [...SIX, 'li']
const EIGHT = [...SEVEN, 'ming']

function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

function longestRuns(matches: ScheduledMatch[], id: string) {
  let resting = 0
  let playing = 0
  let rest = 0
  let play = 0
  for (const m of matches) {
    const plays = [...m.teamA, ...m.teamB].includes(id)
    resting = plays ? 0 : resting + 1
    playing = plays ? playing + 1 : 0
    rest = Math.max(rest, resting)
    play = Math.max(play, playing)
  }
  return { rest, play }
}

function teammateCounts(matches: ScheduledMatch[]) {
  const counts = new Map<string, number>()
  for (const m of matches) {
    for (const team of [m.teamA, m.teamB]) {
      const key = [...team].sort().join('|')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return counts
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

describe('schedule', () => {
  test('five players: 5 matches, 4 appearances each, every pair teammates exactly once', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const matches = generateSchedule(FIVE, seeded(seed))
      expect(matches).toHaveLength(5)
      for (const id of FIVE) expect(matches.filter((m) => [...m.teamA, ...m.teamB].includes(id))).toHaveLength(4)
      const counts = teammateCounts(matches)
      expect(counts.size).toBe(10)
      expect([...counts.values()].every((c) => c === 1)).toBe(true)
    }
  })

  test('six players: 9 matches, 6 appearances, pairs once or twice, exactly 3 repeats', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const matches = generateSchedule(SIX, seeded(seed))
      expect(matches).toHaveLength(9)
      for (const id of SIX) expect(matches.filter((m) => [...m.teamA, ...m.teamB].includes(id))).toHaveLength(6)
      const counts = teammateCounts(matches)
      expect(counts.size).toBe(15)
      expect([...counts.values()].every((c) => c === 1 || c === 2)).toBe(true)
      expect([...counts.values()].filter((c) => c === 2)).toHaveLength(3)
    }
  })

  test('six players: nobody sits out twice in a row or plays more than three in a row; repeats are never back to back', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const matches = generateSchedule(SIX, seeded(seed))
      for (const id of SIX) {
        const plays = matches.map((m) => [...m.teamA, ...m.teamB].includes(id))
        for (let i = 1; i < plays.length; i++) expect(plays[i] || plays[i - 1]).toBe(true)
        let streak = 0
        for (const p of plays) {
          streak = p ? streak + 1 : 0
          expect(streak).toBeLessThanOrEqual(3)
        }
      }
      const positions = new Map<string, number[]>()
      matches.forEach((m, i) => {
        for (const team of [m.teamA, m.teamB]) {
          const key = [...team].sort().join('|')
          positions.set(key, [...(positions.get(key) ?? []), i])
        }
      })
      for (const list of positions.values()) {
        for (let k = 1; k < list.length; k++) expect(list[k] - list[k - 1]).not.toBe(1)
      }
    }
  })

  test('six players, mixed: nobody rests with the same player twice, and everyone faces everyone 2 or 3 times', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const matches = generateSchedule(SIX, seeded(seed), 'mixed')
      expect(matches).toHaveLength(9)
      const resting = matches.map((m) => SIX.filter((id) => ![...m.teamA, ...m.teamB].includes(id)).sort().join('|'))
      expect(new Set(resting).size).toBe(9)
      for (const id of SIX) {
        expect(resting.filter((pair) => pair.split('|').includes(id))).toHaveLength(3)
        const { rest, play } = longestRuns(matches, id)
        expect(rest).toBe(1)
        expect(play).toBeLessThanOrEqual(3)
        for (const other of SIX.filter((x) => x !== id)) {
          const facing = matches.filter((m) => [m.teamA, m.teamB].some((t) => t.includes(id) && !t.includes(other)) && [m.teamA, m.teamB].some((t) => t.includes(other) && !t.includes(id)))
          expect([2, 3]).toContain(facing.length)
        }
      }
      const counts = teammateCounts(matches)
      expect(counts.size).toBe(15)
      expect([...counts.values()].filter((c) => c === 2)).toHaveLength(3)
    }
  })

  test('six players, steady: everyone plays at most two in a row, and the same pairs rest together', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const matches = generateSchedule(SIX, seeded(seed))
      for (const id of SIX) expect(longestRuns(matches, id)).toEqual({ rest: 1, play: 2 })
      const resting = matches.map((m) => SIX.filter((id) => ![...m.teamA, ...m.teamB].includes(id)).join('|'))
      expect(new Set(resting).size).toBe(3)
    }
  })

  test('a steady schedule is refused as mixed; the format remembers the rotation of six players only', () => {
    expect(validateSchedule(SIX, generateSchedule(SIX, seeded(2)), 'mixed').ok).toBe(false)
    expect(rotationOf(formatFor(6, 'mixed')!.id)).toBe('mixed')
    expect(rotationOf(formatFor(6)!.id)).toBe('steady')
    expect(playerCountOf(formatFor(6, 'mixed')!.id)).toBe(6)
    expect(formatFor(5, 'mixed')).toBe(formatFor(5))
  })

  test.each([
    [7, SEVEN, 14],
    [8, EIGHT, 16],
  ])('%i players: as many matches, 4 appearances each, never the same teammate twice', (count, players, pairs) => {
    for (let seed = 1; seed <= 300; seed++) {
      const matches = generateSchedule(players, seeded(seed))
      expect(matches).toHaveLength(count)
      for (const id of players) expect(matches.filter((m) => [...m.teamA, ...m.teamB].includes(id))).toHaveLength(4)
      const counts = teammateCounts(matches)
      expect(counts.size).toBe(pairs)
      expect([...counts.values()].every((c) => c === 1)).toBe(true)
      expect(validateSchedule(players, matches)).toEqual({ ok: true, errors: [] })
    }
  })

  test.each([
    [7, SEVEN],
    [8, EIGHT],
  ])('%i players: nobody sits out more than two in a row or plays more than three in a row', (_, players) => {
    for (let seed = 1; seed <= 300; seed++) {
      const matches = generateSchedule(players, seeded(seed))
      for (const id of players) {
        const { rest, play } = longestRuns(matches, id)
        expect(rest).toBeLessThanOrEqual(2)
        expect(play).toBeLessThanOrEqual(3)
      }
    }
  })

  test('regenerating gives different schedules', () => {
    const random = seeded(7)
    const seen = new Set<string>()
    for (let i = 0; i < 20; i++) seen.add(JSON.stringify(generateSchedule(SIX, random)))
    expect(seen.size).toBeGreaterThan(1)
  })

  test('rejects unsupported player counts and duplicates', () => {
    expect(() => generateSchedule(FIVE.slice(0, 4))).toThrow()
    expect(() => generateSchedule([...EIGHT, 'hui'])).toThrow()
    expect(() => generateSchedule(['a', 'a', 'b', 'c', 'd'])).toThrow()
  })

  test('the validator rejects tampered schedules', () => {
    const matches = generateSchedule(SIX, seeded(3))
    expect(validateSchedule(SIX, matches).ok).toBe(true)
    expect(validateSchedule(SIX, matches.slice(0, 8)).ok).toBe(false)
    expect(validateSchedule(SIX, matches.map((m, i) => (i === 1 ? matches[0] : m))).ok).toBe(false)
    const outsider = clone(matches)
    outsider[0].teamA[0] = 'stranger'
    expect(validateSchedule(SIX, outsider).ok).toBe(false)
    const duplicate = clone(matches)
    duplicate[0].teamB[0] = duplicate[0].teamA[0]
    expect(validateSchedule(SIX, duplicate).ok).toBe(false)
    expect(validateSchedule(SIX, 'not a schedule').ok).toBe(false)
  })

  test('the validator rejects a seven-player schedule with a repeated teammate pair', () => {
    const m = generateSchedule(SEVEN, seeded(5))
    const [a, b] = m[0].teamA
    // Re-split a later match where a and b are opponents so they team up again.
    const j = m.findIndex((x) => (x.teamA.includes(a) && x.teamB.includes(b)) || (x.teamA.includes(b) && x.teamB.includes(a)))
    const others = [...m[j].teamA, ...m[j].teamB].filter((id) => id !== a && id !== b) as [string, string]
    const repeated = clone(m)
    repeated[j] = { teamA: [a, b], teamB: others }
    const check = validateSchedule(SEVEN, repeated)
    expect(check.ok).toBe(false)
    expect(check.errors.join(' ')).toContain('at most once')
  })

  test('the validator rejects an eight-player order where someone sits out three in a row', () => {
    const m = generateSchedule(EIGHT, seeded(13))
    const id = EIGHT.find((p) => longestRuns(m, p).rest === 2)!
    const rests = m.filter((x) => ![...x.teamA, ...x.teamB].includes(id))
    const plays = m.filter((x) => [...x.teamA, ...x.teamB].includes(id))
    const reordered = [...rests, ...plays]
    expect(longestRuns(reordered, id).rest).toBe(4)
    expect(validateSchedule(EIGHT, reordered).ok).toBe(false)
  })

  test('the validator rejects a six-player order where someone sits out twice in a row', () => {
    const m = generateSchedule(SIX, seeded(11))
    const reordered = [m[0], m[3], m[1], m[2], m[4], m[5], m[6], m[7], m[8]]
    expect(validateSchedule(SIX, reordered).ok).toBe(false)
  })
})

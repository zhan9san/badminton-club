import { describe, expect, test } from 'vitest'
import { generateSchedule, validateSchedule, type ScheduledMatch } from '@/lib/domain/schedule'

const FIVE = ['jack', 'amy', 'kevin', 'tony', 'wang']
const SIX = [...FIVE, 'zhe']

function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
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

  test('regenerating gives different schedules', () => {
    const random = seeded(7)
    const seen = new Set<string>()
    for (let i = 0; i < 20; i++) seen.add(JSON.stringify(generateSchedule(SIX, random)))
    expect(seen.size).toBeGreaterThan(1)
  })

  test('rejects unsupported player counts and duplicates', () => {
    expect(() => generateSchedule(FIVE.slice(0, 4))).toThrow()
    expect(() => generateSchedule([...SIX, 'li'])).toThrow()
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

  test('the validator rejects a six-player order where someone sits out twice in a row', () => {
    const m = generateSchedule(SIX, seeded(11))
    const reordered = [m[0], m[3], m[1], m[2], m[4], m[5], m[6], m[7], m[8]]
    expect(validateSchedule(SIX, reordered).ok).toBe(false)
  })
})

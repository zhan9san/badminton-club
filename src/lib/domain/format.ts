import type { Side } from './scores'

export function formatWinRate(wins: number, total: number): string {
  if (!total) return '—'
  return `${(Math.round((wins / total) * 1000) / 10).toFixed(1)}%`
}

export function formatDiff(diff: number): string {
  return diff > 0 ? `+${diff}` : String(diff)
}

export interface TeamsAndScores {
  teamA: string[]
  teamB: string[]
  scoreA: number | null
  scoreB: number | null
  winner: Side | null
}

// Orients a match from one player's point of view: their pair first.
export function fromPlayerView(match: TeamsAndScores, playerId: string) {
  const onA = match.teamA.includes(playerId)
  return {
    myTeam: onA ? match.teamA : match.teamB,
    opponents: onA ? match.teamB : match.teamA,
    myScore: onA ? match.scoreA : match.scoreB,
    opponentScore: onA ? match.scoreB : match.scoreA,
    won: match.winner ? match.winner === (onA ? 'A' : 'B') : null,
  }
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

// Today's calendar date (YYYY-MM-DD) in the given IANA time zone.
export function todayIn(timeZone: string, now: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(now))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

// A moment as YYYY-MM-DD HH:mm in the given IANA time zone.
export function dateTimeIn(timeZone: string, at: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(at))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`
}

// The YYYY-MM-DD date `days` after the given one, or before it when negative.
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// The YYYY-MM-DD date `months` after the given one, or before it when negative. A day the
// month does not have runs on into the next month, as 2026-03-31 minus one month is 2026-03-03.
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + months, d)).toISOString().slice(0, 10)
}

// The Monday of the week a YYYY-MM-DD date is in.
export function mondayOf(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((weekday + 6) % 7))
}

// The moment a YYYY-MM-DD date starts in the given IANA time zone.
export function startOfDayIn(timeZone: string, date: string): number {
  const midnightUtc = Date.parse(`${date}T00:00:00Z`)
  let at = midnightUtc
  // Twice, so a date on which the clocks change still lands on its own midnight.
  for (let i = 0; i < 2; i++) {
    const wall = Date.parse(`${dateTimeIn(timeZone, at).replace(' ', 'T')}:00Z`)
    at = midnightUtc - (wall - at)
  }
  return at
}

export function isValidTimeZone(value: string): boolean {
  if (!value) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export function allTimeZones(): string[] {
  return Intl.supportedValuesOf('timeZone')
}

export function pairLabel(playerIds: string[], names: Record<string, string>): string {
  return playerIds.map((id) => names[id] ?? '?').join(' + ')
}

// The first letter of a name, shown in the player's circle.
export function initialOf(name: string): string {
  return ([...name.trim()][0] ?? '?').toUpperCase()
}

// Which of `count` colours a name's circle gets: always the same one for the same name.
export function colorIndex(name: string, count: number): number {
  let hash = 0
  for (const char of name.trim()) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return hash % count
}

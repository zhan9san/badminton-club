import type { Side } from './scores'

export interface ScoredMatch {
  status: string
  teamA: string[]
  teamB: string[]
  scoreA: number | null
  scoreB: number | null
  winner: Side | null
}

export interface StandingRow {
  playerId: string
  played: number
  wins: number
  losses: number
  diff: number
  rank: number
}

// Session standings: most wins first, then point difference; equal players share a rank.
export function computeStandings(playerIds: string[], matches: ScoredMatch[]): StandingRow[] {
  const rows = new Map<string, StandingRow>()
  const rowFor = (playerId: string) => {
    let row = rows.get(playerId)
    if (!row) {
      row = { playerId, played: 0, wins: 0, losses: 0, diff: 0, rank: 0 }
      rows.set(playerId, row)
    }
    return row
  }
  playerIds.forEach(rowFor)

  for (const match of matches) {
    if (match.status !== 'finished' || match.scoreA === null || match.scoreB === null) continue
    const sides = [
      { side: 'A', team: match.teamA, own: match.scoreA, other: match.scoreB },
      { side: 'B', team: match.teamB, own: match.scoreB, other: match.scoreA },
    ] as const
    for (const { side, team, own, other } of sides) {
      for (const playerId of team) {
        const row = rowFor(playerId)
        row.played += 1
        if (match.winner === side) row.wins += 1
        else row.losses += 1
        row.diff += own - other
      }
    }
  }

  const sorted = [...rows.values()].sort((a, b) => b.wins - a.wins || b.diff - a.diff)
  sorted.forEach((row, index) => {
    const prev = sorted[index - 1]
    row.rank = prev && prev.wins === row.wins && prev.diff === row.diff ? prev.rank : index + 1
  })
  return sorted
}

export interface SessionResults {
  players: string[]
  matches: ScoredMatch[]
}

// A sign-up's standings: everyone who played in its sessions, over all their finished matches,
// ranked like a session. `missed` lists the players who were not in every session.
export function combineStandings(sessions: SessionResults[]): { rows: StandingRow[]; missed: string[] } {
  const sessionsPlayed = new Map<string, number>()
  for (const session of sessions) {
    for (const playerId of new Set(session.players)) sessionsPlayed.set(playerId, (sessionsPlayed.get(playerId) ?? 0) + 1)
  }
  return {
    rows: computeStandings(
      [...sessionsPlayed.keys()],
      sessions.flatMap((s) => s.matches),
    ),
    missed: [...sessionsPlayed].filter(([, count]) => count < sessions.length).map(([playerId]) => playerId),
  }
}

// The players ranked first, who share the top place; none before a match is finished.
export function leaders(rows: StandingRow[]): StandingRow[] {
  return rows.filter((row) => row.rank === 1 && row.played > 0)
}

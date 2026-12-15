// What a player's Home card says about their next match in an active session.
export type MyNext =
  | { kind: 'playing'; matchNumber: number }
  | { kind: 'next'; matchNumber: number }
  | { kind: 'later'; matchNumber: number; matchesAway: number }
  | { kind: 'done' }

// The order the unplayed matches will be played in: the current match, then the others by
// number. A match moved to later has a lower number than the current one, so it comes next.
export function playOrder(currentMatchNumber: number, unplayedMatchNumbers: number[]): number[] {
  const others = unplayedMatchNumbers.filter((n) => n !== currentMatchNumber).sort((a, b) => a - b)
  return [currentMatchNumber, ...others]
}

export function myNextMatch(order: number[], myUnplayedMatchNumbers: number[]): MyNext {
  const away = order.findIndex((n) => myUnplayedMatchNumbers.includes(n))
  if (away === -1) return { kind: 'done' }
  const matchNumber = order[away]
  if (away === 0) return { kind: 'playing', matchNumber }
  if (away === 1) return { kind: 'next', matchNumber }
  return { kind: 'later', matchNumber, matchesAway: away }
}

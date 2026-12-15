// What a player's Home card says about their next match in an active session.
export type MyNext =
  | { kind: 'playing'; matchNumber: number }
  | { kind: 'next'; matchNumber: number }
  | { kind: 'later'; matchNumber: number; matchesAway: number }
  | { kind: 'done' }

export function myNextMatch(currentMatchNumber: number, myRemainingMatchNumbers: number[]): MyNext {
  const upcoming = myRemainingMatchNumbers.filter((n) => n >= currentMatchNumber).sort((a, b) => a - b)
  const next = upcoming[0]
  if (next === undefined) return { kind: 'done' }
  if (next === currentMatchNumber) return { kind: 'playing', matchNumber: next }
  if (next === currentMatchNumber + 1) return { kind: 'next', matchNumber: next }
  return { kind: 'later', matchNumber: next, matchesAway: next - currentMatchNumber }
}

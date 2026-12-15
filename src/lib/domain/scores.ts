export type Side = 'A' | 'B'

export function parseScore(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? value : null
  }
  const text = String(value ?? '').trim()
  if (!/^\d+$/.test(text)) return null
  const score = Number(text)
  return Number.isSafeInteger(score) ? score : null
}

export type ScoreCheck =
  | { ok: true; scoreA: number; scoreB: number; winner: Side }
  | { ok: false; error: 'score.invalid' | 'score.equal' }

export function validateScores(rawA: unknown, rawB: unknown): ScoreCheck {
  const scoreA = parseScore(rawA)
  const scoreB = parseScore(rawB)
  if (scoreA === null || scoreB === null) return { ok: false, error: 'score.invalid' }
  if (scoreA === scoreB) return { ok: false, error: 'score.equal' }
  return { ok: true, scoreA, scoreB, winner: scoreA > scoreB ? 'A' : 'B' }
}

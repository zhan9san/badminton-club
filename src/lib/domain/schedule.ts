export interface ScheduledMatch {
  teamA: [string, string]
  teamB: [string, string]
}

export type Random = () => number

export const FORMATS = {
  5: { id: 'five_players_one_court_doubles_five_matches', players: 5, matchCount: 5, appearances: 4 },
  6: { id: 'six_players_one_court_doubles_nine_matches', players: 6, matchCount: 9, appearances: 6 },
  7: { id: 'seven_players_one_court_doubles_seven_matches', players: 7, matchCount: 7, appearances: 4 },
  8: { id: 'eight_players_one_court_doubles_eight_matches', players: 8, matchCount: 8, appearances: 4 },
} as const

// How six players take turns resting. No schedule can have both: when everyone plays two and
// rests one, the two who rest together do so every time.
export const ROTATIONS = ['steady', 'mixed'] as const
export type Rotation = (typeof ROTATIONS)[number]

const MIXED_SIX = { ...FORMATS[6], id: 'six_players_one_court_doubles_nine_matches_mixed' } as const

export type FormatId = Format['id']

const PLAYER_COUNT_ERROR = 'Select 5 to 8 different players.'

type Format = (typeof FORMATS)[keyof typeof FORMATS] | typeof MIXED_SIX

export function hasRotationChoice(playerCount: number): boolean {
  return playerCount === 6
}

// The rotation only matters for six players; other numbers have one format.
export function formatFor(playerCount: number, rotation: Rotation = 'steady'): Format | null {
  if (hasRotationChoice(playerCount) && rotation === 'mixed') return MIXED_SIX
  return (FORMATS as Record<number, Format | undefined>)[playerCount] ?? null
}

export function playerCountOf(formatId: string): number {
  return [...Object.values(FORMATS), MIXED_SIX].find((format) => format.id === formatId)?.players ?? 0
}

export function rotationOf(formatId: string): Rotation {
  return formatId === MIXED_SIX.id ? 'mixed' : 'steady'
}

function shuffle<T>(list: T[], random: Random): T[] {
  const result = list.slice()
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function pick<T>(list: T[], random: Random): T {
  return list[Math.floor(random() * list.length)]
}

function orient(teamA: [string, string], teamB: [string, string], random: Random): ScheduledMatch {
  return random() < 0.5 ? { teamA, teamB } : { teamA: teamB, teamB: teamA }
}

// Five players: in match i player i sits out and the other four split so that
// every pair of players is teammates exactly once across the five matches.
function fivePlayerSchedule(playerIds: string[], random: Random): ScheduledMatch[] {
  const p = shuffle(playerIds, random)
  const matches: ScheduledMatch[] = []
  for (let i = 0; i < 5; i++) {
    const at = (k: number) => p[(i + k) % 5]
    matches.push(orient([at(1), at(4)], [at(2), at(3)], random))
  }
  return shuffle(matches, random)
}

// Six players, steady rhythm: three fixed pairs take turns sitting out (X, Y, Z, X, Y, Z, ...),
// so nobody sits out twice in a row or plays more than two in a row. Each group
// of four plays its three possible splits once. The split where the two fixed
// pairs face each other repeats those pairs as teammates; these three "repeat"
// matches are placed so that no two of them are back to back.
function sixPlayerSchedule(playerIds: string[], random: Random): ScheduledMatch[] {
  const p = shuffle(playerIds, random)
  const pairs: [string, string][] = [
    [p[0], p[1]],
    [p[2], p[3]],
    [p[4], p[5]],
  ]

  const placements: number[][] = []
  for (let x = 0; x < 3; x++) {
    for (let y = 0; y < 3; y++) {
      for (let z = 0; z < 3; z++) {
        const positions = [3 * x, 3 * y + 1, 3 * z + 2]
        const apart = positions.every((a, i) => positions.every((b, j) => i === j || Math.abs(a - b) > 1))
        if (apart) placements.push([x, y, z])
      }
    }
  }
  const repeatRound = pick(placements, random)

  const matches = new Array<ScheduledMatch>(9)
  for (let resting = 0; resting < 3; resting++) {
    const [[a, b], [c, d]] = pairs.filter((_, i) => i !== resting)
    const repeat: [[string, string], [string, string]] = [
      [a, b],
      [c, d],
    ]
    const crossed = shuffle<[[string, string], [string, string]]>(
      [
        [
          [a, c],
          [b, d],
        ],
        [
          [a, d],
          [b, c],
        ],
      ],
      random,
    )
    let crossedIndex = 0
    for (let round = 0; round < 3; round++) {
      const [teamA, teamB] = round === repeatRound[resting] ? repeat : crossed[crossedIndex++]
      matches[3 * round + resting] = orient(teamA, teamB, random)
    }
  }
  return matches
}

// Six players, mixed opponents: each number is a player's place after shuffling. No two players
// sit out together twice, everyone faces everyone two or three times, and no schedule like that
// has fewer runs of three matches in a row (four). It is as good played from last to first.
const MIXED_SIX_MATCHES = [
  [2, 3, 4, 5],
  [0, 4, 1, 5],
  [1, 2, 3, 5],
  [0, 2, 3, 4],
  [0, 3, 1, 5],
  [1, 4, 2, 5],
  [0, 4, 1, 3],
  [0, 5, 2, 3],
  [0, 1, 2, 4],
]

function mixedSixPlayerSchedule(playerIds: string[], random: Random): ScheduledMatch[] {
  const p = shuffle(playerIds, random)
  const matches = MIXED_SIX_MATCHES.map(([a, b, c, d]) => orient([p[a], p[b]], [p[c], p[d]], random))
  return random() < 0.5 ? matches : matches.reverse()
}

// Seven and eight players: the players sit in a circle, and in match i the
// players at places i and i + 1 partner against those at i + 2 and i + 4
// (seven) or i + 2 and i + 5 (eight). Teammates are always one place apart, or
// two (seven) or three (eight) places apart, and each such pair comes up once,
// so nobody has the same teammate twice. Each player plays four matches, sits
// out at most two in a row and plays at most three in a row.
function rotationSchedule(playerIds: string[], random: Random): ScheduledMatch[] {
  const p = shuffle(playerIds, random)
  const far = p.length === 7 ? 4 : 5
  const at = (k: number) => p[k % p.length]
  return p.map((_, i) => orient([at(i), at(i + 1)], [at(i + 2), at(i + far)], random))
}

export function generateSchedule(
  playerIds: string[],
  random: Random = Math.random,
  rotation: Rotation = 'steady',
): ScheduledMatch[] {
  if (new Set(playerIds).size !== playerIds.length || !formatFor(playerIds.length)) {
    throw new Error(PLAYER_COUNT_ERROR)
  }
  const matches =
    playerIds.length === 5
      ? fivePlayerSchedule(playerIds, random)
      : playerIds.length === 6
        ? (rotation === 'mixed' ? mixedSixPlayerSchedule : sixPlayerSchedule)(playerIds, random)
        : rotationSchedule(playerIds, random)
  const check = validateSchedule(playerIds, matches, rotation)
  if (!check.ok) throw new Error(`Generated schedule is invalid: ${check.errors.join(' ')}`)
  return matches
}

// Mixed opponents: no two players sit out together twice, and everyone faces everyone two or
// three times.
function mixedErrors(ids: string[], matches: ScheduledMatch[]): string[] {
  const errors: string[] = []
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const [x, y] = [ids[i], ids[j]]
      const resting = matches.filter((m) => ![...m.teamA, ...m.teamB].some((id) => id === x || id === y)).length
      const facing = matches.filter(
        (m) => (m.teamA.includes(x) && m.teamB.includes(y)) || (m.teamA.includes(y) && m.teamB.includes(x)),
      ).length
      if (resting > 1) errors.push(`Pair ${pairKey(x, y)} sit out together ${resting} times.`)
      if (facing < 2 || facing > 3) errors.push(`Pair ${pairKey(x, y)} are opponents ${facing} times; it must be 2 or 3.`)
    }
  }
  return errors
}

function pairKey(x: string, y: string): string {
  return x < y ? `${x}|${y}` : `${y}|${x}`
}

export function validateSchedule(
  playerIds: string[],
  matches: unknown,
  rotation: Rotation = 'steady',
): { ok: boolean; errors: string[] } {
  const ids = Array.isArray(playerIds) ? playerIds : []
  const format = formatFor(ids.length)
  if (!format || new Set(ids).size !== ids.length) {
    return { ok: false, errors: [PLAYER_COUNT_ERROR] }
  }
  if (!Array.isArray(matches) || matches.length !== format.matchCount) {
    return { ok: false, errors: [`The schedule must have exactly ${format.matchCount} matches.`] }
  }

  const known = new Set(ids)
  for (const [index, match] of (matches as ScheduledMatch[]).entries()) {
    const teamA = match?.teamA
    const teamB = match?.teamB
    const valid =
      Array.isArray(teamA) &&
      Array.isArray(teamB) &&
      teamA.length === 2 &&
      teamB.length === 2 &&
      new Set([...teamA, ...teamB]).size === 4 &&
      [...teamA, ...teamB].every((id) => typeof id === 'string' && known.has(id))
    if (!valid) {
      return { ok: false, errors: [`Match ${index + 1} must have two teams of two different selected players.`] }
    }
  }
  const list = matches as ScheduledMatch[]

  const errors: string[] = []
  const appearances = new Map(ids.map((id) => [id, 0]))
  const pairMatches = new Map<string, number[]>()
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) pairMatches.set(pairKey(ids[i], ids[j]), [])
  }
  list.forEach((match, index) => {
    for (const id of [...match.teamA, ...match.teamB]) appearances.set(id, (appearances.get(id) ?? 0) + 1)
    for (const team of [match.teamA, match.teamB]) pairMatches.get(pairKey(team[0], team[1]))!.push(index)
  })

  for (const [id, count] of appearances) {
    if (count !== format.appearances) {
      errors.push(`Player ${id} plays ${count} matches instead of ${format.appearances}.`)
    }
  }

  if (ids.length === 5) {
    for (const [key, at] of pairMatches) {
      if (at.length !== 1) errors.push(`Pair ${key} are teammates ${at.length} times instead of once.`)
    }
    return { ok: errors.length === 0, errors }
  }

  if (ids.length === 6) {
    let repeats = 0
    for (const [key, at] of pairMatches) {
      if (at.length < 1 || at.length > 2) {
        errors.push(`Pair ${key} are teammates ${at.length} times; it must be once or twice.`)
      }
      if (at.length > 1) {
        repeats += at.length - 1
        for (let k = 1; k < at.length; k++) {
          if (at[k] - at[k - 1] === 1) errors.push(`Repeated pair ${key} play back to back.`)
        }
      }
    }
    if (repeats !== 3) errors.push(`There are ${repeats} repeated teammate pairs instead of 3.`)
    if (rotation === 'mixed') errors.push(...mixedErrors(ids, list))
  } else {
    for (const [key, at] of pairMatches) {
      if (at.length > 1) errors.push(`Pair ${key} are teammates ${at.length} times; it must be at most once.`)
    }
  }

  // Six players may sit out only one match at a time; seven and eight, two.
  const maxResting = ids.length === 6 ? 1 : 2
  for (const id of ids) {
    let resting = 0
    let playing = 0
    for (const match of list) {
      const plays = match.teamA.includes(id) || match.teamB.includes(id)
      resting = plays ? 0 : resting + 1
      playing = plays ? playing + 1 : 0
      if (resting > maxResting) {
        errors.push(`Player ${id} sits out ${resting} matches in a row.`)
        break
      }
      if (playing > 3) {
        errors.push(`Player ${id} plays more than three matches in a row.`)
        break
      }
    }
  }

  return { ok: errors.length === 0, errors }
}

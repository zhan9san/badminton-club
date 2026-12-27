import { DataTable } from 'playwright-bdd'
import type { Locator, Page } from '@playwright/test'
import { dateTimeIn, formatWinRate } from '../../src/lib/domain/format'
import { myNextMatch, playOrder } from '../../src/lib/domain/homeCard'
import { generateSchedule, type ScheduledMatch } from '../../src/lib/domain/schedule'
import { all, get } from '../../src/lib/server/db'
import { AUTO_END_AFTER, confirmSession, saveResult } from '../../src/lib/server/sessions'
import { Given, Then, When, expect, submit, type World } from './world'

function names(list: string): string[] {
  return list
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean)
}

function createSession(world: World, title: string, club: string, playerNames: string[], date?: string, schedule?: ScheduledMatch[]) {
  const playerIds = playerNames.map((name) => world.playerId(club, name))
  const clubId = world.club(club).id
  const id = confirmSession(world.ctx(), world.adminOf(club), clubId, {
    title,
    date: date ?? world.today(club),
    playerIds,
    schedule: schedule ?? generateSchedule(playerIds),
  })
  world.sessions.set(title, { id, clubId })
  return id
}

function currentMatch(world: World, title: string) {
  return get<{ id: string; version: number; match_number: number }>(
    world.ctx().db,
    `SELECT id, version, match_number FROM matches WHERE session_id = ? AND status = 'current'`,
    world.session(title).id,
  )
}

function scoreMatches(world: World, title: string, count: number) {
  const session = world.session(title)
  const adminId = world.adminOf(clubName(world, session.clubId))
  for (let i = 0; i < count; i++) {
    const match = currentMatch(world, title)
    if (!match) return
    const n = match.match_number
    saveResult(world.ctx(), adminId, {
      matchId: match.id,
      scoreA: n % 2 ? 21 : 10 + n,
      scoreB: n % 2 ? 10 + n : 21,
      expectedVersion: match.version,
    })
  }
}

function clubName(world: World, clubId: string): string {
  for (const [name, entry] of world.clubs) if (entry.id === clubId) return name
  throw new Error(`Unknown club id ${clubId}`)
}

// ---------- Setting up sessions ----------

Given(
  'a session {string} in club {string} with players {string}',
  async ({ world }, title: string, club: string, list: string) => {
    createSession(world, title, club, names(list))
  },
)

Given(
  'a session {string} on {string} in club {string} with players {string}',
  async ({ world }, title: string, date: string, club: string, list: string) => {
    createSession(world, title, club, names(list), date)
  },
)

Given(
  'a five-player session {string} in club {string} with this schedule:',
  async ({ world }, title: string, club: string, table: DataTable) => {
    const pair = (text: string) => text.split('+').map((n) => world.playerId(club, n.trim())) as [string, string]
    const schedule = table.hashes().map((row) => ({ teamA: pair(row['pair 1']), teamB: pair(row['pair 2']) }))
    const players = [...new Set(table.hashes().flatMap((row) => [row['pair 1'], row['pair 2']]).flatMap((p) => p.split('+').map((n) => n.trim())))]
    createSession(world, title, club, players, undefined, schedule)
  },
)

Given('the first {int} matches of session {string} are scored', async ({ world }, count: number, title: string) => {
  scoreMatches(world, title, count)
})

Given('all matches of session {string} are scored', async ({ world }, title: string) => {
  scoreMatches(world, title, 9)
})

Given('match {int} of session {string} ended {int}:{int}', async ({ world }, n: number, title: string, a: number, b: number) => {
  const match = currentMatch(world, title)!
  expect(match.match_number).toBe(n)
  const session = world.session(title)
  saveResult(world.ctx(), world.adminOf(clubName(world, session.clubId)), {
    matchId: match.id,
    scoreA: a,
    scoreB: b,
    expectedVersion: match.version,
  })
})

Given(
  '{string} has played {int} complete six-player sessions in club {string}',
  async ({ world }, alias: string, count: number, club: string) => {
    const others = all<{ display_name: string }>(
      world.ctx().db,
      `SELECT display_name FROM players WHERE club_id = ? AND active = 1 AND display_name <> ? ORDER BY created_at LIMIT 5`,
      world.club(club).id,
      alias,
    ).map((r) => r.display_name)
    for (let i = 1; i <= count; i++) {
      const title = `Played ${i}`
      createSession(world, title, club, [alias, ...others], `2026-02-${String(i).padStart(2, '0')}`)
      scoreMatches(world, title, 9)
    }
  },
)

// ---------- New session screen ----------

When(
  'I start a new session {string} with players {string}',
  async ({ world }, title: string, list: string) => {
    const page = world.page
    const club = [...world.clubs.values()][0]
    await page.goto(`/c/${club.id}/sessions/new`)
    await page.getByLabel('Session name', { exact: true }).fill(title)
    for (const name of names(list)) await page.getByLabel(name, { exact: true }).check()
  },
)

Then('the session name is {string}', async ({ world }, name: string) => {
  await expect(world.page.getByLabel('Session name', { exact: true })).toHaveValue(name)
})

Then("the session name is today's date and {string}", async ({ world }, number: string) => {
  const club = [...world.clubs.keys()][0]
  await expect(world.page.getByLabel('Session name', { exact: true })).toHaveValue(`${world.today(club)} ${number}`)
})

When('I untick the player {string}', async ({ world }, name: string) => {
  await world.page.getByRole('checkbox', { name, exact: true }).uncheck()
})

Then('only the players {string} are ticked', async ({ world }, list: string) => {
  await expect(world.page.getByLabel('Session name', { exact: true })).toBeVisible()
  const ticked = await world.page
    .locator('input[type="checkbox"]:checked')
    .evaluateAll((boxes) => boxes.map((box) => box.closest('label')?.textContent?.trim() ?? ''))
  expect(ticked.sort()).toEqual(names(list).sort())
})

Then('the players {string} are ticked for the clone', async ({ world }, list: string) => {
  const ticked = world.page.locator('label:has(input[type="checkbox"]:checked)')
  await expect(ticked).toHaveText(names(list))
})

Then('Home shows the matches {string} being played', async ({ world }, list: string) => {
  const cards = world.page.getByTestId('session-card')
  await expect(cards).toHaveCount(names(list).length)
  for (const [i, text] of names(list).entries()) await expect(cards.nth(i)).toContainText(text)
})

async function reviewedSchedule(page: Page): Promise<{ teamA: string[]; teamB: string[] }[]> {
  const pairs = await page.getByTestId('review-match').getByTestId('pair').allTextContents()
  const teams = pairs.map((text) => text.split(' + '))
  return Array.from({ length: teams.length / 2 }, (_, i) => ({ teamA: teams[2 * i], teamB: teams[2 * i + 1] }))
}

function teammateCounts(matches: { teamA: string[]; teamB: string[] }[]) {
  const counts = new Map<string, number[]>()
  matches.forEach((m, index) => {
    for (const team of [m.teamA, m.teamB]) {
      const key = [...team].sort().join('|')
      counts.set(key, [...(counts.get(key) ?? []), index])
    }
  })
  return counts
}

Then('the schedule has {int} matches', async ({ world }, count: number) => {
  await expect(world.page.getByTestId('review-match')).toHaveCount(count)
})

Then('each player plays {int} matches in the schedule', async ({ world }, count: number) => {
  const matches = await reviewedSchedule(world.page)
  const appearances = new Map<string, number>()
  for (const m of matches) for (const p of [...m.teamA, ...m.teamB]) appearances.set(p, (appearances.get(p) ?? 0) + 1)
  for (const [player, n] of appearances) expect(n, player).toBe(count)
})

Then('every pair of players are teammates exactly once in the schedule', async ({ world }) => {
  const counts = teammateCounts(await reviewedSchedule(world.page))
  expect(counts.size).toBe(10)
  for (const list of counts.values()) expect(list).toHaveLength(1)
})

Then('every pair of players are teammates at least once and at most twice in the schedule', async ({ world }) => {
  const counts = teammateCounts(await reviewedSchedule(world.page))
  expect(counts.size).toBe(15)
  for (const list of counts.values()) expect(list.length).toBeLessThanOrEqual(2)
})

Then('exactly {int} teammate pairs repeat in the schedule', async ({ world }, repeats: number) => {
  const counts = teammateCounts(await reviewedSchedule(world.page))
  expect([...counts.values()].filter((l) => l.length === 2)).toHaveLength(repeats)
})

Then('no player sits out two matches in a row or plays more than three in a row', async ({ world }) => {
  const matches = await reviewedSchedule(world.page)
  const players = new Set(matches.flatMap((m) => [...m.teamA, ...m.teamB]))
  for (const player of players) {
    const plays = matches.map((m) => [...m.teamA, ...m.teamB].includes(player))
    for (let i = 1; i < plays.length; i++) expect(plays[i] || plays[i - 1], `${player} sits out twice in a row`).toBe(true)
    let streak = 0
    for (const p of plays) {
      streak = p ? streak + 1 : 0
      expect(streak, `${player} plays more than three in a row`).toBeLessThanOrEqual(3)
    }
  }
})

Then('no two players are teammates more than once in the schedule', async ({ world }) => {
  const counts = teammateCounts(await reviewedSchedule(world.page))
  for (const [pair, list] of counts) expect(list, pair).toHaveLength(1)
})

Then('no player sits out more than two matches in a row or plays more than three in a row', async ({ world }) => {
  const matches = await reviewedSchedule(world.page)
  const players = new Set(matches.flatMap((m) => [...m.teamA, ...m.teamB]))
  for (const player of players) {
    let resting = 0
    let playing = 0
    for (const m of matches) {
      const plays = [...m.teamA, ...m.teamB].includes(player)
      resting = plays ? 0 : resting + 1
      playing = plays ? playing + 1 : 0
      expect(resting, `${player} sits out more than two in a row`).toBeLessThanOrEqual(2)
      expect(playing, `${player} plays more than three in a row`).toBeLessThanOrEqual(3)
    }
  }
})

Then('repeated teammate pairs do not play back to back', async ({ world }) => {
  const counts = teammateCounts(await reviewedSchedule(world.page))
  for (const list of counts.values()) {
    for (let k = 1; k < list.length; k++) expect(list[k] - list[k - 1]).not.toBe(1)
  }
})

async function restingPairs(page: Page): Promise<string[]> {
  const matches = await reviewedSchedule(page)
  const players = [...new Set(matches.flatMap((m) => [...m.teamA, ...m.teamB]))].sort()
  return matches.map((m) => players.filter((p) => ![...m.teamA, ...m.teamB].includes(p)).join('|'))
}

When('I choose the rotation {string}', async ({ world }, name: string) => {
  await world.page.getByRole('radio', { name, exact: true }).check()
})

Then('the rotation {string} is chosen', async ({ world }, name: string) => {
  await expect(world.page.getByRole('radio', { name, exact: true })).toBeChecked()
})

Then('there is no choice of rotation', async ({ world }) => {
  await expect(world.page.getByTestId('selected-count')).toBeVisible()
  await expect(world.page.getByTestId('rotation')).toHaveCount(0)
})

Then('no two players sit out together twice in the schedule', async ({ world }) => {
  await expect.poll(async () => new Set(await restingPairs(world.page)).size).toBe(9)
})

Then('the same pairs sit out together in the schedule', async ({ world }) => {
  await expect.poll(async () => new Set(await restingPairs(world.page)).size).toBe(3)
})

Then('every match in the schedule lists exactly {int} players', async ({ world }, count: number) => {
  for (const m of await reviewedSchedule(world.page)) expect(new Set([...m.teamA, ...m.teamB]).size).toBe(count)
})

// ---------- Scoring ----------

// Height of one number on a score wheel, in pixels.
const WHEEL_ROW = 40

// Picks a number on a score wheel by tapping it, as an admin does after scrolling it into view.
async function pickScore(wheel: Locator, value: number) {
  await wheel.getByRole('option', { name: String(value), exact: true }).click()
  await expect(wheel.getByRole('option', { selected: true })).toHaveText(String(value))
}

async function enterScores(page: Page, a: number, b: number) {
  const section = page.getByTestId('current-match')
  const wheels = section.getByRole('listbox')
  await pickScore(wheels.nth(0), a)
  await pickScore(wheels.nth(1), b)
  await submit(page, () => section.getByRole('button', { name: 'Save Result and Open Next Match' }).click())
}

function wheelOf(world: World, label: string): Locator {
  return world.page.getByTestId('current-match').getByRole('listbox', { name: label, exact: true })
}

When('I save the score {int} to {int} for the current match', async ({ world }, a: number, b: number) => {
  const row = world.page.locator('[data-testid="match-row"][data-status="current"]')
  const number = await row.getAttribute('data-number')
  await enterScores(world.page, a, b)
  // The highlight moves on, or the last match leaves no current one.
  await expect(world.page.locator(`[data-status="current"][data-number="${number}"]`)).toHaveCount(0)
})

// Scrolls the wheel itself, as a flick does; the wheel snaps to the number in its middle band.
// A mouse wheel, because synthetic touch swipes don't reach inner scrollers on every platform.
When('I scroll the score wheel of {string} {int} numbers lower', async ({ world }, label: string, count: number) => {
  const box = await wheelOf(world, label).boundingBox()
  if (!box) throw new Error(`No score wheel for ${label}`)
  await world.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await world.page.mouse.wheel(0, -count * WHEEL_ROW)
})

// Taps without waiting for the wheel to settle, like an admin who taps Save straight away.
When('I tap {int} on the score wheel of {string}', async ({ world }, n: number, label: string) => {
  await wheelOf(world, label).getByRole('option', { name: String(n), exact: true }).click()
})

When('I press {string} on the score wheel of {string}', async ({ world }, key: string, label: string) => {
  await wheelOf(world, label).press(key)
})

Then('the score wheels show {int} and {int}', async ({ world }, a: number, b: number) => {
  const wheels = world.page.getByTestId('current-match').getByRole('listbox')
  await expect(wheels.nth(0).getByRole('option', { selected: true })).toHaveText(String(a))
  await expect(wheels.nth(1).getByRole('option', { selected: true })).toHaveText(String(b))
})

Then('only the current match has score wheels', async ({ world }) => {
  await expect(world.page.getByTestId('current-match').getByRole('listbox')).toHaveCount(2)
  await expect(world.page.getByTestId('all-matches').getByRole('listbox')).toHaveCount(2)
})

Then('I see a score wheel labeled {string}', async ({ world }, label: string) => {
  await expect(wheelOf(world, label)).toBeVisible()
})

Then('match {int} shows {string}', async ({ world }, n: number, text: string) => {
  await expect(world.page.locator(`[data-testid="match-row"][data-number="${n}"]`)).toContainText(text)
})

Then('match {int} of session {string} has no score', async ({ world }, n: number, title: string) => {
  const row = get<{ score_a: number | null }>(
    world.ctx().db,
    'SELECT score_a FROM matches WHERE session_id = ? AND match_number = ?',
    world.session(title).id,
    n,
  )
  expect(row?.score_a).toBeNull()
})

Then('every pair in the match list shows one player per line', async ({ world }) => {
  const pairs = world.page.getByTestId('all-matches').getByTestId('pair')
  await expect(pairs.first()).toBeVisible()
  for (const pair of await pairs.all()) {
    const names = pair.locator('> span:not(.sr-only)')
    await expect(names).toHaveCount(2)
    const [first, second] = [await names.nth(0).boundingBox(), await names.nth(1).boundingBox()]
    expect(second!.y).toBeGreaterThanOrEqual(first!.y + first!.height - 1)
  }
})

Then('match {int} is highlighted as the current match', async ({ world }, n: number) => {
  const current = world.page.locator('[data-testid="match-row"][data-status="current"]')
  await expect(current).toHaveCount(1)
  await expect(current).toHaveAttribute('data-number', String(n))
})

Then('match {int} is folded away', async ({ world }, n: number) => {
  await expect(world.page.locator(`[data-testid="match-row"][data-number="${n}"]`)).toHaveCount(0)
})

Then('the session shows {int} matches', async ({ world }, count: number) => {
  await expect(world.page.getByTestId('match-row')).toHaveCount(count)
})

Then('the page says session {string} ends automatically 12 hours after it started', async ({ world }, title: string) => {
  const row = get<{ created_at: number; time_zone: string }>(
    world.ctx().db,
    'SELECT s.created_at, c.time_zone FROM sessions s JOIN clubs c ON c.id = s.club_id WHERE s.id = ?',
    world.session(title).id,
  )!
  const time = dateTimeIn(row.time_zone, row.created_at + AUTO_END_AFTER)
  await expect(world.page.getByText(`Ends automatically at ${time}.`, { exact: true })).toBeVisible()
})

Then('session {string} is completed', async ({ world }, title: string) => {
  const row = get<{ status: string }>(world.ctx().db, 'SELECT status FROM sessions WHERE id = ?', world.session(title).id)
  expect(row?.status).toBe('completed')
})

Then('the standings are:', async ({ world }, table: DataTable) => {
  const rows = world.page.getByTestId('standing-row')
  const expected = table.hashes()
  await expect(rows).toHaveCount(expected.length)
  for (const [i, row] of expected.entries()) {
    const cells = rows.nth(i).locator('td')
    await expect(cells).toHaveText([row.rank, row.player, row.W, row.L, row['+/-']])
  }
})

When('I correct match {int} to {int} and {int}', async ({ world }, n: number, a: number, b: number) => {
  const row = world.page.locator(`[data-testid="match-row"][data-number="${n}"]`)
  await row.getByRole('button', { name: 'Edit Result' }).click()
  const wheels = row.getByRole('listbox')
  await pickScore(wheels.nth(0), a)
  await pickScore(wheels.nth(1), b)
  await row.getByRole('button', { name: 'Save', exact: true }).click()
})

Then('match {int} of session {string} is saved as {int}:{int}', async ({ world }, n: number, title: string, a: number, b: number) => {
  const row = get<{ score_a: number; score_b: number }>(
    world.ctx().db,
    'SELECT score_a, score_b FROM matches WHERE session_id = ? AND match_number = ?',
    world.session(title).id,
    n,
  )
  expect([row?.score_a, row?.score_b]).toEqual([a, b])
})

Given('{string} has the session {string} open on another browser', async ({ world }, alias: string, title: string) => {
  const page = await world.otherPage(alias)
  const session = world.session(title)
  await page.goto(`/c/${session.clubId}/sessions/${session.id}`)
  await expect(page.getByTestId('current-match').getByRole('listbox')).toHaveCount(2)
})

When(
  'on the other browser {string} saves the score {int} to {int} for the current match',
  async ({ world }, alias: string, a: number, b: number) => {
    await enterScores(await world.otherPage(alias), a, b)
  },
)

Then('the other browser shows {string}', async ({ world }, text: string) => {
  const [page] = [...world.others.values()]
  await expect(page.getByText(text).first()).toBeVisible()
})

Then(
  'the Home card tells {string} when they play next in session {string}',
  async ({ world }, alias: string, title: string) => {
    const session = world.session(title)
    const club = clubName(world, session.clubId)
    const playerId = world.playerId(club, alias)
    const rows = all<{ match_number: number; status: string }>(
      world.ctx().db,
      `SELECT m.match_number, m.status FROM matches m JOIN match_players mp ON mp.match_id = m.id
       WHERE m.session_id = ? AND mp.player_id = ?`,
      session.id,
      playerId,
    )
    const unplayed = all<{ match_number: number }>(
      world.ctx().db,
      `SELECT match_number FROM matches WHERE session_id = ? AND status <> 'finished'`,
      session.id,
    ).map((r) => r.match_number)
    const current = currentMatch(world, title)!.match_number
    const next = myNextMatch(
      playOrder(current, unplayed),
      rows.filter((r) => r.status !== 'finished').map((r) => r.match_number),
    )
    const total = 9
    const card = world.page.getByTestId('session-card')
    if (next.kind === 'playing') {
      await expect(card).toContainText("You're playing now")
      await expect(card).toContainText(`Match ${next.matchNumber}/${total}`)
      return
    }
    const text =
      next.kind === 'next'
        ? `You're up next · Match ${next.matchNumber}/${total}`
        : next.kind === 'later'
          ? `You play in ${next.matchesAway} matches · Match ${next.matchNumber}/${total}`
          : 'No more matches for you in this session'
    await expect(card).toContainText(text)
  },
)

Then('the Home card says {string}', async ({ world }, text: string) => {
  await expect(world.page.getByTestId('session-card').first()).toContainText(text)
})

Then('the Home card shows the pairs of the current match of session {string}', async ({ world }, title: string) => {
  const match = currentMatch(world, title)!
  const players = all<{ player_id: string; side: string }>(
    world.ctx().db,
    'SELECT player_id, side FROM match_players WHERE match_id = ? ORDER BY side',
    match.id,
  )
  const card = world.page.getByTestId('session-card').first()
  for (const { player_id } of players) {
    const name = get<{ display_name: string }>(world.ctx().db, 'SELECT display_name FROM players WHERE id = ?', player_id)!
    await expect(card).toContainText(name.display_name)
  }
})

// ---------- My Matches and My History ----------

Then(
  'My Matches lists the unfinished matches of {string} in session {string}',
  async ({ world }, alias: string, title: string) => {
    const session = world.session(title)
    const playerId = world.playerId(clubName(world, session.clubId), alias)
    const expected = all(
      world.ctx().db,
      `SELECT m.id FROM matches m JOIN match_players mp ON mp.match_id = m.id
       WHERE m.session_id = ? AND mp.player_id = ? AND m.status <> 'finished'`,
      session.id,
      playerId,
    ).length
    const items = world.page.getByTestId('match-item')
    await expect(items).toHaveCount(expected)
    for (const text of await items.allTextContents()) expect(text).toMatch(/Match \d+\/\d+(Upcoming|Current|Moved to later)/)
  },
)

Then('every listed match includes {string}', async ({ world }, name: string) => {
  const items = world.page.getByTestId('match-item')
  await expect(items.first()).toBeVisible()
  for (const text of await items.allTextContents()) expect(text).toContain(name)
})

Then(
  'the history totals match the finished matches of {string} in club {string}',
  async ({ world }, alias: string, club: string) => {
    const playerId = world.playerId(club, alias)
    const rows = all<{ winner: string; side: string }>(
      world.ctx().db,
      `SELECT m.winner, mp.side FROM matches m JOIN match_players mp ON mp.match_id = m.id
       WHERE mp.player_id = ? AND m.status = 'finished'`,
      playerId,
    )
    const wins = rows.filter((r) => r.winner === r.side).length
    await expect(world.page.getByTestId('history-total')).toHaveText(String(rows.length))
    await expect(world.page.getByTestId('history-wins')).toHaveText(String(wins))
    await expect(world.page.getByTestId('history-losses')).toHaveText(String(rows.length - wins))
    await expect(world.page.getByTestId('history-rate')).toHaveText(formatWinRate(wins, rows.length))
    await expect(world.page.getByTestId('match-item')).toHaveCount(rows.length)
  },
)

Then('the first match in my history is from {string}', async ({ world }, date: string) => {
  await expect(world.page.getByTestId('match-item').first()).toContainText(date)
})

Then('I see {int} matches in my history', async ({ world }, count: number) => {
  await expect(world.page.getByTestId('match-item')).toHaveCount(count)
})

Then('my history totals show {int} matches', async ({ world }, count: number) => {
  await expect(world.page.getByTestId('history-total')).toHaveText(String(count))
})

Then('the win rate shows {string}', async ({ world }, text: string) => {
  await expect(world.page.getByTestId('history-rate')).toHaveText(text)
})

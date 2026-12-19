// Fills the local development database with demo clubs, players, sessions and a sign-up.
// Usage: npm run seed            (only into an empty database)
//        npm run seed -- --reset  (deletes all data first; a running "npm run dev" picks up the new data)
import { generateSchedule } from '../src/lib/domain/schedule'
import { todayIn } from '../src/lib/domain/format'
import { hashPassword, type Viewer } from '../src/lib/server/auth'
import { addPlayer, approveAsNewPlayer, createClub, requestToJoin, clubById, setPlayerActive } from '../src/lib/server/clubs'
import { loadConfig } from '../src/lib/server/config'
import type { Ctx } from '../src/lib/server/context'
import { all, get, newId, openDb, run, tx } from '../src/lib/server/db'
import { confirmSession, saveResult } from '../src/lib/server/sessions'
import { addToSignup, createSignup } from '../src/lib/server/signups'

const PASSWORD = 'password123'
const config = loadConfig({ ...process.env, NODE_ENV: 'development' })
const path = config.databasePath

const db = openDb(path)
if (process.argv.includes('--reset')) {
  // Empty the tables instead of deleting the file, so a running dev server sees the new data.
  const tables = all<{ name: string }>(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
  db.exec('PRAGMA foreign_keys = OFF')
  tx(db, () => {
    for (const { name } of tables) db.exec(`DELETE FROM "${name}"`)
  })
  db.exec('PRAGMA foreign_keys = ON')
}
if (get(db, 'SELECT 1 FROM accounts LIMIT 1')) {
  console.log(`${path} already has data. Run "npm run seed -- --reset" to start over.`)
  process.exit(0)
}

const DAY = 86_400_000
const ctx: Ctx = { db, now: Date.now(), config }

function account(email: string, lang: 'zh' | 'en' = 'zh'): Viewer {
  const id = newId()
  run(
    db,
    'INSERT INTO accounts (id, email, password_hash, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    email,
    hashPassword(PASSWORD),
    lang,
    ctx.now,
    ctx.now,
  )
  return { accountId: id, email, language: lang, lastClubId: null, hasPassword: true, isOwner: false, loginId: '' }
}

function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

function playSession(clubId: string, adminId: string, title: string, date: string, playerIds: string[], played: number, seed: number) {
  const random = seeded(seed)
  const schedule = generateSchedule(playerIds, random)
  const sessionId = confirmSession(ctx, adminId, clubId, { title, date, playerIds, schedule })
  for (let n = 1; n <= played; n++) {
    const match = get<{ id: string; version: number }>(
      db,
      'SELECT id, version FROM matches WHERE session_id = ? AND match_number = ?',
      sessionId,
      n,
    )!
    const loser = 10 + Math.floor(random() * 10)
    const aWins = random() < 0.5
    saveResult(ctx, adminId, {
      matchId: match.id,
      scoreA: aWins ? 21 : loser,
      scoreB: aWins ? loser : 21,
      expectedVersion: match.version,
    })
  }
  return sessionId
}

account('owner@example.com')
const jack = account('admin@example.com')
const amy = account('amy@example.com', 'en')
const kevin = account('kevin@example.com')

// Club 1: Jack is the admin, Amy is a member, several players have no account.
const wed = createClub(ctx, jack, { name: '周三羽毛球', timeZone: 'Asia/Shanghai', playerName: 'Jack' })
const join = clubById(ctx, wed)!.join_code
requestToJoin(ctx, amy.accountId, join, 'Amy')
const amyRequest = get<{ id: string }>(db, 'SELECT id FROM join_requests WHERE account_id = ?', amy.accountId)!
approveAsNewPlayer(ctx, jack.accountId, amyRequest.id, 'Amy')
const ids: Record<string, string> = {}
for (const name of ['Kevin', 'Tony', 'Wang', 'Zhe', 'Li']) {
  ids[name] = addPlayer(ctx, jack.accountId, wed, { name, email: name === 'Wang' ? 'wang@example.com' : '' }).id
}
ids.Jack = get<{ id: string }>(db, 'SELECT id FROM players WHERE club_id = ? AND account_id = ?', wed, jack.accountId)!.id
ids.Amy = get<{ id: string }>(db, 'SELECT id FROM players WHERE club_id = ? AND account_id = ?', wed, amy.accountId)!.id

const today = todayIn('Asia/Shanghai', ctx.now)
const daysAgo = (n: number) => todayIn('Asia/Shanghai', ctx.now - n * DAY)
const six = ['Jack', 'Amy', 'Kevin', 'Tony', 'Wang', 'Zhe'].map((n) => ids[n])
const five = ['Jack', 'Amy', 'Kevin', 'Tony', 'Li'].map((n) => ids[n])
playSession(wed, jack.accountId, '周三晚场', daysAgo(14), five, 5, 1)
playSession(wed, jack.accountId, '周三晚场', daysAgo(7), six, 9, 2)
playSession(wed, jack.accountId, '周三晚场', today, six, 3, 3)
setPlayerActive(ctx, jack.accountId, ids.Li, false)

// A sign-up three days ahead with five of its eight spots taken.
const signupDate = todayIn('Asia/Shanghai', ctx.now + 3 * DAY)
const signupId = createSignup(ctx, jack.accountId, wed, {
  date: signupDate,
  start: '19:00',
  end: '21:00',
  venue: '市体育馆',
  spots: 8,
  deadline: `${signupDate} 17:00`,
})
for (const name of ['Jack', 'Kevin', 'Tony', 'Wang', 'Zhe']) addToSignup(ctx, jack.accountId, signupId, ids[name])

// Kevin (an account) asks to join; the club already has a player called Kevin without an account.
requestToJoin(ctx, kevin.accountId, join, 'Kevin')

// Club 2: Amy is the admin and Jack is a member, so both can switch clubs.
const sun = createClub(ctx, amy, { name: 'Sunday Smash', timeZone: 'Asia/Shanghai', playerName: 'Amy' })
requestToJoin(ctx, jack.accountId, clubById(ctx, sun)!.join_code, 'Jack')
const jackRequest = get<{ id: string }>(
  db,
  `SELECT id FROM join_requests WHERE account_id = ? AND club_id = ?`,
  jack.accountId,
  sun,
)!
approveAsNewPlayer(ctx, amy.accountId, jackRequest.id, 'Jack')
for (const name of ['Lucy', 'Mike', 'Nina']) addPlayer(ctx, amy.accountId, sun, { name })

// Jack and Amy open the app in the club with the session in progress.
run(db, 'UPDATE accounts SET last_club_id = ? WHERE id IN (?, ?)', wed, jack.accountId, amy.accountId)

console.log(`Seeded ${path}.

Log in at http://localhost:3000 with any of these (password: ${PASSWORD}), or use an email code:
  owner@example.com  platform owner (no club yet)
  admin@example.com  Jack: admin of 周三羽毛球, member of Sunday Smash
  amy@example.com    Amy: member of 周三羽毛球, admin of Sunday Smash (English)
  kevin@example.com  Kevin: waiting for approval to join 周三羽毛球

Codes are printed in the terminal running "npm run dev" and shown at http://localhost:3000/dev/mail`)

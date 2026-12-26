import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomBytes } from 'node:crypto'

export type Db = DatabaseSync
export type Param = SQLInputValue

const MIGRATIONS: string[] = [
  `
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    language TEXT NOT NULL DEFAULT 'zh',
    last_club_id TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE logins (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    user_agent TEXT,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX logins_account ON logins(account_id);
  CREATE TABLE login_codes (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    account_id TEXT,
    code_hash TEXT NOT NULL,
    ip TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    wrong_count INTEGER NOT NULL DEFAULT 0,
    closed_at INTEGER
  );
  CREATE INDEX login_codes_email ON login_codes(email, created_at);
  CREATE INDEX login_codes_ip ON login_codes(ip, created_at);
  CREATE INDEX login_codes_created ON login_codes(created_at);
  CREATE TABLE password_failures (
    email TEXT NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE INDEX password_failures_email ON password_failures(email, at);
  CREATE TABLE password_locks (
    email TEXT PRIMARY KEY,
    until INTEGER NOT NULL
  );
  CREATE TABLE clubs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    time_zone TEXT NOT NULL,
    join_code TEXT NOT NULL UNIQUE,
    created_by TEXT NOT NULL REFERENCES accounts(id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX clubs_created_by ON clubs(created_by);
  CREATE TABLE players (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES clubs(id),
    display_name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    account_id TEXT REFERENCES accounts(id),
    invited_email TEXT,
    role TEXT NOT NULL DEFAULT 'member',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX players_active_name ON players(club_id, name_key) WHERE active = 1;
  CREATE UNIQUE INDEX players_club_account ON players(club_id, account_id) WHERE account_id IS NOT NULL;
  CREATE UNIQUE INDEX players_club_invited ON players(club_id, invited_email) WHERE invited_email IS NOT NULL;
  CREATE INDEX players_account ON players(account_id);
  CREATE INDEX players_invited ON players(invited_email);
  CREATE TABLE join_requests (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES clubs(id),
    account_id TEXT NOT NULL REFERENCES accounts(id),
    requested_name TEXT NOT NULL,
    status TEXT NOT NULL,
    decided_by TEXT,
    decided_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX join_requests_pending ON join_requests(club_id, account_id) WHERE status = 'pending';
  CREATE INDEX join_requests_account ON join_requests(account_id, created_at);
  CREATE INDEX join_requests_club ON join_requests(club_id, status);
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES clubs(id),
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    format TEXT NOT NULL,
    status TEXT NOT NULL,
    current_match_number INTEGER,
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX sessions_club ON sessions(club_id, date, created_at);
  CREATE TABLE session_players (
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY (session_id, player_id)
  );
  CREATE INDEX session_players_player ON session_players(player_id);
  CREATE TABLE matches (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    session_title TEXT NOT NULL,
    match_date TEXT NOT NULL,
    match_number INTEGER NOT NULL,
    a1 TEXT NOT NULL,
    a2 TEXT NOT NULL,
    b1 TEXT NOT NULL,
    b2 TEXT NOT NULL,
    score_a INTEGER,
    score_b INTEGER,
    winner TEXT,
    status TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 0,
    recorded_by TEXT,
    recorded_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (session_id, match_number)
  );
  CREATE TABLE match_players (
    match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL,
    side TEXT NOT NULL,
    PRIMARY KEY (match_id, player_id)
  );
  CREATE INDEX match_players_player ON match_players(player_id);
  CREATE TABLE dev_emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    to_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX dev_emails_to ON dev_emails(to_email, id);
  `,
  // Sessions end by themselves 12 hours after they started; the page says when that happened.
  `
  ALTER TABLE sessions ADD COLUMN ended_automatically INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX sessions_active ON sessions(status, created_at);
  `,
  // Sign-ups: members put their names down for a time the club plays. Times are wall-clock
  // times in the club's time zone. Entries are kept in the order players signed up; the first
  // ones up to the number of spots are the list and the rest are the waiting list.
  `
  CREATE TABLE signups (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL REFERENCES clubs(id),
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    venue TEXT NOT NULL DEFAULT '',
    spots INTEGER NOT NULL,
    deadline TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX signups_club ON signups(club_id, date, start_time);
  CREATE TABLE signup_entries (
    signup_id TEXT NOT NULL REFERENCES signups(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    added_by TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (signup_id, player_id)
  );
  CREATE INDEX signup_entries_player ON signup_entries(player_id);
  `,
  // A session started from a sign-up belongs to it. Deleting the sign-up keeps its sessions,
  // which become independent.
  `
  ALTER TABLE sessions ADD COLUMN signup_id TEXT REFERENCES signups(id) ON DELETE SET NULL;
  CREATE INDEX sessions_signup ON sessions(signup_id, status);
  `,
  // Related sessions are played one after another: the sessions of a sign-up, and a session
  // with its clones, share a line, named after its first session. A session created while
  // another of its line is being played waits ('waiting') and starts when that one ends, so
  // its 12 hours count from started_at.
  `
  ALTER TABLE sessions ADD COLUMN line_id TEXT;
  ALTER TABLE sessions ADD COLUMN started_at INTEGER;
  UPDATE sessions SET started_at = created_at;
  UPDATE sessions SET line_id = COALESCE(
    (SELECT f.id FROM sessions f WHERE f.signup_id = sessions.signup_id ORDER BY f.created_at, f.rowid LIMIT 1),
    id
  );
  CREATE INDEX sessions_line ON sessions(line_id, status, created_at);
  `,
  // Usage statistics for the platform owner: which screen each account opened and when, and
  // each day an account used the app (a date in the platform time zone). Both are trimmed
  // daily: page views after 90 days, daily activity after 13 months.
  `
  CREATE TABLE page_views (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    club_id TEXT,
    screen TEXT NOT NULL,
    tab TEXT,
    at INTEGER NOT NULL
  );
  CREATE INDEX page_views_at ON page_views(at);
  CREATE INDEX page_views_account ON page_views(account_id, at);
  CREATE INDEX page_views_club ON page_views(club_id, at);
  CREATE TABLE daily_activity (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    PRIMARY KEY (account_id, day)
  );
  CREATE INDEX daily_activity_day ON daily_activity(day);
  `,
  // A join request sent from a sign-up's shared link: approving it also signs the person up.
  `
  ALTER TABLE join_requests ADD COLUMN signup_id TEXT REFERENCES signups(id) ON DELETE SET NULL;
  `,
]

export function openDb(path: string): Db {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout = 5000')
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA synchronous = NORMAL')
  db.exec('PRAGMA foreign_keys = ON')
  migrate(db)
  return db
}

// Each step reads the version inside its own write transaction, so two processes
// opening the same new database (the app and the tests) never run a step twice.
function migrate(db: Db) {
  for (;;) {
    const applied = tx(db, () => {
      const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
      if (version >= MIGRATIONS.length) return false
      db.exec(MIGRATIONS[version])
      db.exec(`PRAGMA user_version = ${version + 1}`)
      return true
    })
    if (!applied) return
  }
}

const globalStore = globalThis as unknown as { __badmintonDbs?: Map<string, Db> }

export function getDb(path: string): Db {
  globalStore.__badmintonDbs ??= new Map()
  let db = globalStore.__badmintonDbs.get(path)
  if (!db) {
    db = openDb(path)
    globalStore.__badmintonDbs.set(path, db)
  }
  return db
}

const depth = new WeakMap<Db, number>()

// Runs fn in one write transaction; nested calls join the outer transaction.
export function tx<T>(db: Db, fn: () => T): T {
  const level = depth.get(db) ?? 0
  if (level > 0) {
    depth.set(db, level + 1)
    try {
      return fn()
    } finally {
      depth.set(db, level)
    }
  }
  db.exec('BEGIN IMMEDIATE')
  depth.set(db, 1)
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  } finally {
    depth.set(db, 0)
  }
}

// Rows come back as plain objects, so they can be passed to client components.
export function all<T>(db: Db, sql: string, ...params: Param[]): T[] {
  return db.prepare(sql).all(...params).map((row) => ({ ...row }) as T)
}

export function get<T>(db: Db, sql: string, ...params: Param[]): T | undefined {
  const row = db.prepare(sql).get(...params)
  return row ? ({ ...row } as T) : undefined
}

export function run(db: Db, sql: string, ...params: Param[]) {
  return db.prepare(sql).run(...params)
}

const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'

export function newId(length = 16): string {
  const bytes = randomBytes(length)
  let id = ''
  for (const byte of bytes) id += ID_ALPHABET[byte % ID_ALPHABET.length]
  return id
}

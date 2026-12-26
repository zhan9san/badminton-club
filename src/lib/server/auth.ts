import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'
import { isValidEmail, normalizeEmail } from '@/lib/domain/email'
import { isLang, t, type Lang } from '@/lib/i18n/messages'
import { DAY, MINUTE, type Ctx } from './context'
import { all, get, newId, run, tx } from './db'
import { AppError } from './errors'
import { verifyHumanCheck } from './humanCheck'
import { sendMail } from './mail'
import { signUpFromRequest } from './signupEntries'

export const CODE_TTL = 10 * MINUTE
export const RESEND_WAIT = MINUTE
export const MAX_CODE_TRIES = 5
export const LOGIN_TTL = 30 * DAY
export const PASSWORD_WINDOW = 15 * MINUTE
export const PASSWORD_LOCK = 15 * MINUTE
export const MAX_PASSWORD_FAILS = 5
export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 200

export type CodePurpose = 'login' | 'change_email'

export interface AccountRow {
  id: string
  email: string
  password_hash: string | null
  language: string
  last_club_id: string | null
  created_at: number
  updated_at: number
}

interface CodeRow {
  id: string
  email: string
  purpose: CodePurpose
  account_id: string | null
  code_hash: string
  created_at: number
  expires_at: number
  wrong_count: number
  closed_at: number | null
}

interface LoginRow {
  id: string
  account_id: string
  last_used_at: number
  expires_at: number
}

export interface Viewer {
  accountId: string
  email: string
  language: Lang
  lastClubId: string | null
  hasPassword: boolean
  isOwner: boolean
  loginId: string
}

function hashCode(ctx: Ctx, purpose: CodePurpose, email: string, code: string): string {
  return createHmac('sha256', ctx.config.authSecret).update(`${purpose}:${email}:${code}`).digest('hex')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const key = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 })
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

const DUMMY_HASH = hashPassword('not-a-real-password')

export function verifyPassword(password: string, stored: string | null): boolean {
  const [scheme, saltText, keyText] = (stored ?? DUMMY_HASH).split('$')
  if (scheme !== 'scrypt' || !saltText || !keyText) return false
  const expected = Buffer.from(keyText, 'base64')
  const actual = scryptSync(password, Buffer.from(saltText, 'base64'), expected.length, { N: 16384, r: 8, p: 1 })
  return stored !== null && timingSafeEqual(actual, expected)
}

export function accountByEmail(ctx: Ctx, email: string): AccountRow | undefined {
  return get<AccountRow>(ctx.db, 'SELECT * FROM accounts WHERE email = ?', normalizeEmail(email))
}

export function accountById(ctx: Ctx, id: string): AccountRow | undefined {
  return get<AccountRow>(ctx.db, 'SELECT * FROM accounts WHERE id = ?', id)
}

function startOfUtcDay(now: number): number {
  return now - (now % DAY)
}

export interface CodeRequest {
  email: string
  purpose: CodePurpose
  accountId?: string
  ip: string
  lang: Lang
  humanToken?: string | null
}

// Sends a 6-digit code by email after the rate limits and human check pass.
export async function requestCode(ctx: Ctx, request: CodeRequest): Promise<{ email: string; resendAt: number }> {
  const email = normalizeEmail(request.email)
  if (!isValidEmail(email)) throw new AppError('email.invalid')

  let lang = request.lang
  if (request.purpose === 'change_email') {
    const self = request.accountId ? accountById(ctx, request.accountId) : undefined
    if (!self) throw new AppError('auth.required')
    if (self.email === email) throw new AppError('email.same')
    if (accountByEmail(ctx, email)) throw new AppError('email.taken')
    lang = isLang(self.language) ? self.language : lang
  } else {
    if (!(await verifyHumanCheck(ctx.config, request.humanToken, request.ip))) throw new AppError('human.failed')
    const existing = accountByEmail(ctx, email)
    if (existing && isLang(existing.language)) lang = existing.language
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const codeId = tx(ctx.db, () => {
    const last = get<{ created_at: number }>(
      ctx.db,
      'SELECT created_at FROM login_codes WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1',
      email,
      request.purpose,
    )
    if (last && ctx.now - last.created_at < RESEND_WAIT) {
      throw new AppError('code.wait', { seconds: Math.ceil((last.created_at + RESEND_WAIT - ctx.now) / 1000) })
    }
    const since = ctx.now - DAY
    const perEmail = get<{ n: number }>(
      ctx.db,
      'SELECT COUNT(*) AS n FROM login_codes WHERE email = ? AND created_at > ?',
      email,
      since,
    )!.n
    if (perEmail >= ctx.config.codesPerEmailPerDay) throw new AppError('code.emailLimit')
    const perIp = get<{ n: number }>(
      ctx.db,
      'SELECT COUNT(*) AS n FROM login_codes WHERE ip = ? AND created_at > ?',
      request.ip,
      since,
    )!.n
    if (perIp >= ctx.config.codesPerIpPerDay) throw new AppError('code.ipLimit')
    const today = get<{ n: number }>(
      ctx.db,
      'SELECT COUNT(*) AS n FROM login_codes WHERE created_at >= ?',
      startOfUtcDay(ctx.now),
    )!.n
    if (today >= ctx.config.emailDailyLimit) throw new AppError('mail.unavailable')

    run(
      ctx.db,
      'UPDATE login_codes SET closed_at = ? WHERE email = ? AND purpose = ? AND closed_at IS NULL',
      ctx.now,
      email,
      request.purpose,
    )
    const id = newId()
    run(
      ctx.db,
      `INSERT INTO login_codes (id, email, purpose, account_id, code_hash, ip, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      email,
      request.purpose,
      request.accountId ?? null,
      hashCode(ctx, request.purpose, email, code),
      request.ip,
      ctx.now,
      ctx.now + CODE_TTL,
    )
    return id
  })

  const kind = request.purpose === 'login' ? 'mail.loginCode' : 'mail.changeEmailCode'
  try {
    await sendMail(ctx, {
      to: email,
      subject: t(lang, `${kind}.subject`, { code }),
      text: t(lang, `${kind}.body`, { code, minutes: CODE_TTL / MINUTE }),
    })
  } catch (error) {
    run(ctx.db, 'UPDATE login_codes SET closed_at = ? WHERE id = ?', ctx.now, codeId)
    throw error instanceof AppError ? error : new AppError('mail.failed')
  }
  return { email, resendAt: ctx.now + RESEND_WAIT }
}

// Checks a code against the latest open code; wrong entries count toward the limit.
function consumeCode(ctx: Ctx, open: CodeRow | undefined, email: string, input: string): CodeRow {
  const code = String(input ?? '').replace(/\s+/g, '')
  if (!open || open.expires_at <= ctx.now) throw new AppError('code.expired')
  if (!/^\d{6}$/.test(code)) throw new AppError('code.format')
  if (!safeEqual(hashCode(ctx, open.purpose, email, code), open.code_hash)) {
    const wrong = open.wrong_count + 1
    run(
      ctx.db,
      'UPDATE login_codes SET wrong_count = ?, closed_at = ? WHERE id = ?',
      wrong,
      wrong >= MAX_CODE_TRIES ? ctx.now : null,
      open.id,
    )
    if (wrong >= MAX_CODE_TRIES) throw new AppError('code.locked')
    throw new AppError('code.wrong', { left: MAX_CODE_TRIES - wrong })
  }
  run(ctx.db, 'UPDATE login_codes SET closed_at = ? WHERE id = ?', ctx.now, open.id)
  return open
}

export function verifyLoginCode(
  ctx: Ctx,
  input: { email: string; code: string; lang: Lang; userAgent?: string | null },
): { token: string; accountId: string } {
  const email = normalizeEmail(input.email)
  // Wrong entries must be recorded even though the login fails, so this is not one transaction.
  const open = get<CodeRow>(
    ctx.db,
    `SELECT * FROM login_codes WHERE email = ? AND purpose = 'login' AND closed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    email,
  )
  consumeCode(ctx, open, email, input.code)
  return tx(ctx.db, () => {
    let account = accountByEmail(ctx, email)
    if (!account) {
      const id = newId()
      run(
        ctx.db,
        'INSERT INTO accounts (id, email, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        id,
        email,
        input.lang,
        ctx.now,
        ctx.now,
      )
      account = accountById(ctx, id)!
    }
    return { token: createLogin(ctx, account.id, input.userAgent), accountId: account.id }
  })
}

export function createLogin(ctx: Ctx, accountId: string, userAgent?: string | null): string {
  const token = randomBytes(32).toString('base64url')
  run(
    ctx.db,
    `INSERT INTO logins (id, token_hash, account_id, user_agent, created_at, last_used_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    newId(),
    hashToken(token),
    accountId,
    (userAgent ?? '').slice(0, 300),
    ctx.now,
    ctx.now,
    ctx.now + LOGIN_TTL,
  )
  return token
}

export function passwordLogin(
  ctx: Ctx,
  input: { email: string; password: string; userAgent?: string | null },
): { token: string; accountId: string } {
  const email = normalizeEmail(input.email)
  const lock = get<{ until: number }>(ctx.db, 'SELECT until FROM password_locks WHERE email = ?', email)
  if (lock && lock.until > ctx.now) {
    throw new AppError('password.locked', { minutes: Math.ceil((lock.until - ctx.now) / MINUTE) })
  }
  const account = accountByEmail(ctx, email)
  const ok = verifyPassword(String(input.password ?? ''), account?.password_hash ?? null)
  if (!ok || !account) {
    tx(ctx.db, () => {
      run(ctx.db, 'INSERT INTO password_failures (email, at) VALUES (?, ?)', email, ctx.now)
      const recent = get<{ n: number }>(
        ctx.db,
        'SELECT COUNT(*) AS n FROM password_failures WHERE email = ? AND at > ?',
        email,
        ctx.now - PASSWORD_WINDOW,
      )!.n
      if (recent >= MAX_PASSWORD_FAILS) {
        run(
          ctx.db,
          'INSERT INTO password_locks (email, until) VALUES (?, ?) ON CONFLICT(email) DO UPDATE SET until = excluded.until',
          email,
          ctx.now + PASSWORD_LOCK,
        )
        run(ctx.db, 'DELETE FROM password_failures WHERE email = ?', email)
      }
    })
    throw new AppError('password.incorrect')
  }
  return tx(ctx.db, () => {
    run(ctx.db, 'DELETE FROM password_failures WHERE email = ?', email)
    return { token: createLogin(ctx, account.id, input.userAgent), accountId: account.id }
  })
}

export function setPassword(ctx: Ctx, viewer: Viewer, password: string) {
  const value = String(password ?? '')
  if (value.length < MIN_PASSWORD) throw new AppError('password.tooShort', { min: MIN_PASSWORD })
  if (value.length > MAX_PASSWORD) throw new AppError('password.tooLong')
  tx(ctx.db, () => {
    run(
      ctx.db,
      'UPDATE accounts SET password_hash = ?, updated_at = ? WHERE id = ?',
      hashPassword(value),
      ctx.now,
      viewer.accountId,
    )
    run(ctx.db, 'DELETE FROM logins WHERE account_id = ? AND id <> ?', viewer.accountId, viewer.loginId)
    run(ctx.db, 'DELETE FROM password_locks WHERE email = ?', viewer.email)
  })
}

export function confirmEmailChange(ctx: Ctx, viewer: Viewer, code: string): string {
  const open = get<CodeRow>(
    ctx.db,
    `SELECT * FROM login_codes WHERE account_id = ? AND purpose = 'change_email' AND closed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    viewer.accountId,
  )
  const used = consumeCode(ctx, open, open?.email ?? '', code)
  return tx(ctx.db, () => {
    if (accountByEmail(ctx, used.email)) throw new AppError('email.taken')
    run(ctx.db, 'UPDATE accounts SET email = ?, updated_at = ? WHERE id = ?', used.email, ctx.now, viewer.accountId)
    run(ctx.db, 'DELETE FROM logins WHERE account_id = ? AND id <> ?', viewer.accountId, viewer.loginId)
    return used.email
  })
}

export function pendingEmailChange(ctx: Ctx, viewer: Viewer): string | null {
  const open = get<{ email: string }>(
    ctx.db,
    `SELECT email FROM login_codes WHERE account_id = ? AND purpose = 'change_email' AND closed_at IS NULL
     AND expires_at > ? ORDER BY created_at DESC LIMIT 1`,
    viewer.accountId,
    ctx.now,
  )
  return open?.email ?? null
}

export function logout(ctx: Ctx, token: string) {
  run(ctx.db, 'DELETE FROM logins WHERE token_hash = ?', hashToken(token))
}

export function setLanguage(ctx: Ctx, accountId: string, lang: Lang) {
  run(ctx.db, 'UPDATE accounts SET language = ?, updated_at = ? WHERE id = ?', lang, ctx.now, accountId)
}

// Finds the logged-in account for a login token, extends the login, and links invitations.
export function resolveViewer(ctx: Ctx, token: string | null | undefined): Viewer | null {
  if (!token) return null
  const login = get<LoginRow>(
    ctx.db,
    'SELECT id, account_id, last_used_at, expires_at FROM logins WHERE token_hash = ?',
    hashToken(token),
  )
  if (!login || login.expires_at <= ctx.now) return null
  if (ctx.now - login.last_used_at > MINUTE) {
    run(
      ctx.db,
      'UPDATE logins SET last_used_at = ?, expires_at = ? WHERE id = ?',
      ctx.now,
      ctx.now + LOGIN_TTL,
      login.id,
    )
  }
  const account = accountById(ctx, login.account_id)
  if (!account) return null
  linkInvitations(ctx, account)
  return {
    accountId: account.id,
    email: account.email,
    language: isLang(account.language) ? account.language : 'zh',
    lastClubId: account.last_club_id,
    hasPassword: account.password_hash !== null,
    isOwner: ctx.config.platformOwnerEmail !== null && ctx.config.platformOwnerEmail === account.email,
    loginId: login.id,
  }
}

// A player added with this email becomes this account's player, without a join request.
export function linkInvitations(ctx: Ctx, account: { id: string; email: string }) {
  const invites = all<{ id: string; club_id: string }>(
    ctx.db,
    'SELECT id, club_id FROM players WHERE invited_email = ? AND account_id IS NULL',
    account.email,
  )
  for (const invite of invites) {
    tx(ctx.db, () => {
      const already = get(ctx.db, 'SELECT 1 FROM players WHERE club_id = ? AND account_id = ?', invite.club_id, account.id)
      if (already) return
      run(
        ctx.db,
        'UPDATE players SET account_id = ?, invited_email = NULL, updated_at = ? WHERE id = ?',
        account.id,
        ctx.now,
        invite.id,
      )
      const request = get<{ id: string; club_id: string; account_id: string; signup_id: string | null }>(
        ctx.db,
        `SELECT id, club_id, account_id, signup_id FROM join_requests WHERE club_id = ? AND account_id = ? AND status = 'pending'`,
        invite.club_id,
        account.id,
      )
      if (!request) return
      run(ctx.db, `UPDATE join_requests SET status = 'approved', decided_at = ? WHERE id = ?`, ctx.now, request.id)
      signUpFromRequest(ctx, request)
    })
  }
}

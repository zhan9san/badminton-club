import { describe, expect, test, vi } from 'vitest'
import {
  confirmEmailChange,
  createLogin,
  passwordLogin,
  requestCode,
  resolveViewer,
  setPassword,
  verifyLoginCode,
  type Viewer,
} from '@/lib/server/auth'
import type { Ctx } from '@/lib/server/context'
import { get } from '@/lib/server/db'
import { logStuckCheck, verifyHumanCheck } from '@/lib/server/humanCheck'
import { makeAccount, testCtx } from './helpers'

const MINUTE = 60_000

function lastCode(ctx: Ctx, email: string): string {
  const mail = get<{ subject: string }>(ctx.db, 'SELECT subject FROM dev_emails WHERE to_email = ? ORDER BY id DESC LIMIT 1', email)
  return mail!.subject.match(/\d{6}/)![0]
}

function at(ctx: Ctx, minutes: number): Ctx {
  return { ...ctx, now: ctx.now + minutes * MINUTE }
}

const login = (ctx: Ctx, email: string) => requestCode(ctx, { email, purpose: 'login', ip: '1.2.3.4', lang: 'en' })

describe('login codes', () => {
  test('a code works once and creates the account', async () => {
    const ctx = testCtx()
    await login(ctx, 'Nora@Example.test ')
    const code = lastCode(ctx, 'nora@example.test')
    const { token } = verifyLoginCode(ctx, { email: 'nora@example.test', code, lang: 'zh' })
    expect(resolveViewer(ctx, token)?.email).toBe('nora@example.test')
    expect(resolveViewer(ctx, token)?.language).toBe('zh')
    expect(() => verifyLoginCode(ctx, { email: 'nora@example.test', code, lang: 'zh' })).toThrow('code.expired')
  })

  test('the human check is required when it is configured', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const ctx = testCtx({ turnstileSecretKey: 'secret' })
    await expect(login(ctx, 'nora@example.test')).rejects.toThrow('human.failed')
    const fetchOk = vi.fn(async () => Response.json({ success: true }))
    expect(await verifyHumanCheck(ctx.config, 'token', '1.2.3.4', fetchOk as unknown as typeof fetch)).toBe(true)
    const fetchNo = vi.fn(async () => Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] }))
    expect(await verifyHumanCheck(ctx.config, 'token', '1.2.3.4', fetchNo as unknown as typeof fetch)).toBe(false)
    expect(warn).toHaveBeenLastCalledWith('Human check refused: timeout-or-duplicate')
    warn.mockRestore()
  })

  test('a stuck human check is logged with known values only, and not without limit', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const report = { reason: 'error', code: '300010', userAgent: 'Phone\nfake line', country: 'SG' }
    expect(logStuckCheck(report, 1e12)).toBe(true)
    expect(warn).toHaveBeenLastCalledWith(
      'Human check stuck: reason=error code=300010 country=SG browser="Phone\\nfake line"',
    )
    expect(logStuckCheck({ ...report, code: 'x\ny', country: null }, 1e12)).toBe(true)
    expect(warn.mock.lastCall![0]).toContain('code=- country=-')
    expect(logStuckCheck({ ...report, reason: 'other' }, 1e12)).toBe(false)
    for (let i = 0; i < 300; i++) logStuckCheck(report, 1e12)
    expect(warn).toHaveBeenCalledTimes(200)
    expect(logStuckCheck(report, 1e12 + 60 * MINUTE)).toBe(true)
    warn.mockRestore()
  })

  test('the site stops sending codes when the daily email limit is reached', async () => {
    const ctx = testCtx({ emailDailyLimit: 3 })
    for (let i = 0; i < 3; i++) await login(ctx, `p${i}@example.test`)
    await expect(login(ctx, 'p9@example.test')).rejects.toThrow('mail.unavailable')
  })

  test('one network can request only a limited number of codes a day', async () => {
    const ctx = testCtx({ codesPerIpPerDay: 2 })
    await login(ctx, 'a@example.test')
    await login(ctx, 'b@example.test')
    await expect(login(ctx, 'c@example.test')).rejects.toThrow('code.ipLimit')
  })

  test('codes are stored only in a one-way form', async () => {
    const ctx = testCtx()
    await login(ctx, 'nora@example.test')
    const row = get<{ code_hash: string }>(ctx.db, 'SELECT code_hash FROM login_codes')!
    expect(row.code_hash).not.toContain(lastCode(ctx, 'nora@example.test'))
    expect(row.code_hash).toHaveLength(64)
  })

  test('a failed email send closes the code and reports the failure', async () => {
    const ctx = testCtx({ mailMode: 'resend', resendApiKey: 'key' })
    const realFetch = globalThis.fetch
    globalThis.fetch = vi.fn(async () => new Response('no', { status: 500 })) as unknown as typeof fetch
    try {
      await expect(login(ctx, 'nora@example.test')).rejects.toThrow('mail.failed')
    } finally {
      globalThis.fetch = realFetch
    }
    expect(get(ctx.db, 'SELECT 1 FROM login_codes WHERE closed_at IS NULL')).toBeUndefined()
  })
})

describe('passwords and logins', () => {
  test('passwords are stored only in a one-way form and checked on login', () => {
    const ctx = testCtx()
    makeAccount(ctx, 'amy@example.test', { password: 'badminton123' })
    const row = get<{ password_hash: string }>(ctx.db, 'SELECT password_hash FROM accounts')!
    expect(row.password_hash).not.toContain('badminton123')
    expect(passwordLogin(ctx, { email: 'AMY@example.test', password: 'badminton123' }).token).toBeTruthy()
    expect(() => passwordLogin(ctx, { email: 'amy@example.test', password: 'nope' })).toThrow('password.incorrect')
  })

  test('an account without a password cannot log in with one', () => {
    const ctx = testCtx()
    makeAccount(ctx, 'amy@example.test')
    expect(() => passwordLogin(ctx, { email: 'amy@example.test', password: '' })).toThrow('password.incorrect')
  })

  test('a login lasts 30 days from last use', () => {
    const ctx = testCtx()
    const amy = makeAccount(ctx, 'amy@example.test')
    const token = createLogin(ctx, amy.accountId)
    expect(resolveViewer(at(ctx, 29 * 24 * 60), token)).not.toBeNull()
    expect(resolveViewer(at(ctx, 58 * 24 * 60), token)).not.toBeNull()
    expect(resolveViewer(at(ctx, 89 * 24 * 60), token)).toBeNull()
  })

  test('setting a password signs out the account everywhere else', () => {
    const ctx = testCtx()
    const amy = makeAccount(ctx, 'amy@example.test')
    const here = createLogin(ctx, amy.accountId)
    const elsewhere = createLogin(ctx, amy.accountId)
    const viewer = resolveViewer(ctx, here)!
    setPassword(ctx, viewer, 'badminton123')
    expect(resolveViewer(ctx, here)).not.toBeNull()
    expect(resolveViewer(ctx, elsewhere)).toBeNull()
  })

  test('changing email needs the code sent to the new address', async () => {
    const ctx = testCtx()
    const amy = makeAccount(ctx, 'amy@example.test')
    const viewer: Viewer = resolveViewer(ctx, createLogin(ctx, amy.accountId))!
    await requestCode(ctx, { email: 'amy.new@example.test', purpose: 'change_email', accountId: amy.accountId, ip: 'x', lang: 'en' })
    expect(() => confirmEmailChange(ctx, viewer, '000000x')).toThrow()
    confirmEmailChange(ctx, viewer, lastCode(ctx, 'amy.new@example.test'))
    expect(get<{ email: string }>(ctx.db, 'SELECT email FROM accounts WHERE id = ?', amy.accountId)!.email).toBe('amy.new@example.test')
  })
})

import { normalizeEmail } from '@/lib/domain/email'
import { isValidTimeZone } from '@/lib/domain/format'

export interface Config {
  databasePath: string
  authSecret: string
  platformOwnerEmail: string | null
  /** Dates and times on the platform owner's Usage screen, and the days of daily activity. */
  platformTimeZone: string
  mailMode: 'dev' | 'resend'
  resendApiKey: string | null
  mailFrom: string
  appUrl: string
  turnstileSiteKey: string | null
  turnstileSecretKey: string | null
  emailDailyLimit: number
  codesPerEmailPerDay: number
  codesPerIpPerDay: number
  maxClubsPerAccount: number
  testClock: boolean
  secureCookies: boolean
}

function intEnv(name: string, fallback: number): number {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === 'production'
  const mailMode = env.MAIL_MODE === 'resend' || env.MAIL_MODE === 'dev' ? env.MAIL_MODE : production ? 'resend' : 'dev'
  const authSecret = env.AUTH_SECRET || ''
  if (!authSecret && production) throw new Error('AUTH_SECRET must be set in production.')
  const appUrl = env.APP_URL || 'http://localhost:3000'
  const platformTimeZone = env.PLATFORM_TIME_ZONE || 'UTC'
  if (!isValidTimeZone(platformTimeZone)) throw new Error(`PLATFORM_TIME_ZONE "${platformTimeZone}" is not a time zone.`)
  return {
    databasePath: env.DATABASE_PATH || 'data/app.db',
    authSecret: authSecret || 'dev-only-secret',
    platformOwnerEmail: env.PLATFORM_OWNER_EMAIL ? normalizeEmail(env.PLATFORM_OWNER_EMAIL) : null,
    platformTimeZone,
    mailMode,
    resendApiKey: env.RESEND_API_KEY || null,
    mailFrom: env.MAIL_FROM || 'Badminton Club <noreply@bm.xiti.fyi>',
    appUrl,
    turnstileSiteKey: env.TURNSTILE_SITE_KEY || null,
    turnstileSecretKey: env.TURNSTILE_SECRET_KEY || null,
    emailDailyLimit: intEnv('EMAIL_DAILY_LIMIT', 100),
    codesPerEmailPerDay: intEnv('CODES_PER_EMAIL_PER_DAY', 10),
    codesPerIpPerDay: intEnv('CODES_PER_IP_PER_DAY', 30),
    maxClubsPerAccount: intEnv('MAX_CLUBS_PER_ACCOUNT', 5),
    testClock: env.TEST_CLOCK === '1',
    secureCookies: appUrl.startsWith('https://'),
  }
}

let cached: Config | null = null

export function config(): Config {
  if (!cached) cached = loadConfig()
  return cached
}

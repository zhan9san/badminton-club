import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { PATH_HEADER } from '@/lib/pathHeader'
import { DEFAULT_LANG, isLang, t, translator, type Lang } from '@/lib/i18n/messages'
import { resolveViewer, type Viewer } from './auth'
import { config } from './config'
import type { Ctx } from './context'
import { getDb } from './db'
import { isAppError } from './errors'
import { endExpiredSessions } from './sessions'
import { recordView, type View } from './usage'

export const SESSION_COOKIE = 'bc_session'
export const LANG_COOKIE = 'bc_lang'
export const CLOCK_COOKIE = 'bc_test_clock'
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60

// Tests may shift the clock for one browser by setting a cookie; only when TEST_CLOCK=1.
async function currentTime(): Promise<number> {
  if (config().testClock) {
    const offset = Number((await cookies()).get(CLOCK_COOKIE)?.value)
    if (Number.isFinite(offset)) return Date.now() + offset
  }
  return Date.now()
}

export const getCtx = cache(async (): Promise<Ctx> => {
  const cfg = config()
  return { db: getDb(cfg.databasePath), now: await currentTime(), config: cfg }
})

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const ctx = await getCtx()
  const viewer = resolveViewer(ctx, (await cookies()).get(SESSION_COOKIE)?.value)
  // Before a member's page or action reads a session, end those of their clubs whose time is up.
  if (viewer) {
    try {
      endExpiredSessions(ctx, viewer.accountId)
    } catch (error) {
      console.error('Could not end expired sessions', error)
    }
  }
  return viewer
})

// Records that the logged-in person opened this screen, for the Usage screen. A link the
// browser fetches ahead of a tap, and the page sent back after a form is saved, are not views.
// A failure here never stops the page from showing.
export async function trackView(screen: View['screen'], options: Omit<View, 'screen'> = {}) {
  const viewer = await getViewer()
  if (!viewer || viewer.isOwner) return
  const h = await headers()
  if (h.has('next-router-prefetch') || h.has('next-action')) return
  try {
    recordView(await getCtx(), viewer, { screen, ...options })
  } catch (error) {
    console.error('Could not record a page view', error)
  }
}

// The address being opened, without its query (see src/proxy.ts).
export async function openedPath(): Promise<string> {
  return (await headers()).get(PATH_HEADER) ?? '/'
}

// The logged-in person. Anyone else logs in first and then comes back to the page they opened.
export async function requireViewer(next?: string): Promise<Viewer> {
  const viewer = await getViewer()
  if (!viewer) {
    const target = safeNext(next ?? (await openedPath()))
    redirect(target === '/' ? '/login' : `/login?next=${encodeURIComponent(target)}`)
  }
  return viewer
}

export const getLang = cache(async (): Promise<Lang> => {
  const viewer = await getViewer()
  if (viewer) return viewer.language
  const value = (await cookies()).get(LANG_COOKIE)?.value
  return isLang(value) ? value : DEFAULT_LANG
})

export async function getT() {
  const lang = await getLang()
  return { lang, t: translator(lang) }
}

export async function clientIp(): Promise<string> {
  const h = await headers()
  return h.get('cf-connecting-ip') || h.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
}

// The address people use to reach the site, for links such as the join link.
export async function siteUrl(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '')
  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host') || 'localhost:3000'
  const proto = h.get('x-forwarded-proto') || (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https')
  return `${proto}://${host}`
}

export async function userAgent(): Promise<string> {
  return (await headers()).get('user-agent') ?? ''
}

export async function setSessionCookie(token: string) {
  ;(await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config().secureCookies,
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  })
}

export async function clearSessionCookie() {
  ;(await cookies()).delete(SESSION_COOKIE)
}

export async function setLangCookie(lang: Lang) {
  ;(await cookies()).set(LANG_COOKIE, lang, { sameSite: 'lax', path: '/', maxAge: COOKIE_MAX_AGE })
}

// A relative path inside the app, never another site.
export function safeNext(value: unknown, fallback = '/'): string {
  const text = String(value ?? '')
  return text.startsWith('/') && !text.startsWith('//') && !text.startsWith('/\\') ? text : fallback
}

export interface ActionState {
  error?: string
  ok?: string
  data?: unknown
}

// Runs an action and turns expected failures into a message in the user's language.
export async function act(fn: () => Promise<ActionState | void> | ActionState | void): Promise<ActionState> {
  try {
    return (await fn()) ?? {}
  } catch (error) {
    if (isAppError(error)) {
      const lang = await getLang()
      return { error: t(lang, error.code, error.vars), data: error.data }
    }
    throw error
  }
}

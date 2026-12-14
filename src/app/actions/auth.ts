'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isLang } from '@/lib/i18n/messages'
import {
  confirmEmailChange,
  logout,
  passwordLogin,
  requestCode,
  setLanguage,
  setPassword,
  verifyLoginCode,
} from '@/lib/server/auth'
import { cookies } from 'next/headers'
import {
  act,
  clearSessionCookie,
  clientIp,
  getCtx,
  getLang,
  getT,
  getViewer,
  requireViewer,
  safeNext,
  SESSION_COOKIE,
  setLangCookie,
  setSessionCookie,
  userAgent,
  type ActionState,
} from '@/lib/server/web'

function field(form: FormData, name: string): string {
  return String(form.get(name) ?? '')
}

export async function sendLoginCodeAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  let target = ''
  const result = await act(async () => {
    const ctx = await getCtx()
    const sent = await requestCode(ctx, {
      email: field(form, 'email'),
      purpose: 'login',
      ip: await clientIp(),
      lang: await getLang(),
      humanToken: field(form, 'cf-turnstile-response') || null,
    })
    target = `/login/code?email=${encodeURIComponent(sent.email)}&next=${encodeURIComponent(safeNext(field(form, 'next')))}`
  })
  if (result.error) return result
  redirect(target)
}

export async function resendLoginCodeAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const ctx = await getCtx()
    await requestCode(ctx, {
      email: field(form, 'email'),
      purpose: 'login',
      ip: await clientIp(),
      lang: await getLang(),
      humanToken: field(form, 'cf-turnstile-response') || null,
    })
    const { t } = await getT()
    return { ok: t('code.resent') }
  })
}

export async function verifyCodeAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const result = await act(async () => {
    const ctx = await getCtx()
    const { token } = verifyLoginCode(ctx, {
      email: field(form, 'email'),
      code: field(form, 'code'),
      lang: await getLang(),
      userAgent: await userAgent(),
    })
    await setSessionCookie(token)
  })
  if (result.error) return result
  redirect(safeNext(field(form, 'next')))
}

export async function passwordLoginAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const result = await act(async () => {
    const ctx = await getCtx()
    const { token } = passwordLogin(ctx, {
      email: field(form, 'email'),
      password: field(form, 'password'),
      userAgent: await userAgent(),
    })
    await setSessionCookie(token)
  })
  if (result.error) return result
  redirect(safeNext(field(form, 'next')))
}

export async function signOutAction() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (token) logout(await getCtx(), token)
  await clearSessionCookie()
  redirect('/login')
}

export async function setLanguageAction(form: FormData) {
  const lang = field(form, 'lang')
  if (!isLang(lang)) return
  await setLangCookie(lang)
  const viewer = await getViewer()
  if (viewer) setLanguage(await getCtx(), viewer.accountId, lang)
  revalidatePath('/', 'layout')
}

export async function setPasswordAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    setPassword(await getCtx(), viewer, field(form, 'password'))
    revalidatePath('/account')
    const { t } = await getT()
    return { ok: t('account.passwordSaved') }
  })
}

export async function requestEmailChangeAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    const sent = await requestCode(await getCtx(), {
      email: field(form, 'email'),
      purpose: 'change_email',
      accountId: viewer.accountId,
      ip: await clientIp(),
      lang: viewer.language,
    })
    revalidatePath('/account/email')
    const { t } = await getT()
    return { ok: t('changeEmail.sent', { email: sent.email }) }
  })
}

export async function confirmEmailChangeAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const result = await act(async () => {
    const viewer = await requireViewer()
    confirmEmailChange(await getCtx(), viewer, field(form, 'code'))
  })
  if (result.error) return result
  revalidatePath('/', 'layout')
  redirect('/account?emailChanged=1')
}

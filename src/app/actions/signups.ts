'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import {
  addToSignup,
  cancelSignUp,
  copyToNextWeek,
  createSignup,
  deleteSignup,
  removeFromSignup,
  requestFromSignup,
  signUp,
  updateSignup,
} from '@/lib/server/signups'
import { act, getCtx, getT, requireViewer, type ActionState } from '@/lib/server/web'

function field(form: FormData, name: string): string {
  return String(form.get(name) ?? '')
}

function fields(form: FormData) {
  return {
    date: field(form, 'date'),
    start: field(form, 'start'),
    end: field(form, 'end'),
    venue: field(form, 'venue'),
    spots: field(form, 'spots'),
    deadline: field(form, 'deadline'),
  }
}

function refresh() {
  revalidatePath('/', 'layout')
}

export async function createSignupAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const clubId = field(form, 'clubId')
  let signupId = ''
  const result = await act(async () => {
    const viewer = await requireViewer()
    signupId = createSignup(await getCtx(), viewer.accountId, clubId, fields(form))
  })
  if (result.error) return result
  refresh()
  redirect(`/c/${clubId}/signups/${signupId}`)
}

export async function updateSignupAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    updateSignup(await getCtx(), viewer.accountId, field(form, 'signupId'), fields(form))
    refresh()
    const { t } = await getT()
    return { ok: t('common.saved') }
  })
}

export async function requestFromSignupAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    requestFromSignup(await getCtx(), viewer.accountId, field(form, 'signupId'), field(form, 'name'))
    refresh()
  })
}

export async function deleteSignupAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  let clubId = ''
  const result = await act(async () => {
    const viewer = await requireViewer()
    clubId = deleteSignup(await getCtx(), viewer.accountId, field(form, 'signupId'))
  })
  if (result.error) return result
  refresh()
  redirect(`/c/${clubId}/signups`)
}

export async function copyToNextWeekAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const clubId = field(form, 'clubId')
  let signupId = ''
  const result = await act(async () => {
    const viewer = await requireViewer()
    signupId = copyToNextWeek(await getCtx(), viewer.accountId, field(form, 'signupId'))
  })
  if (result.error) return result
  refresh()
  redirect(`/c/${clubId}/signups/${signupId}`)
}

export async function signUpAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const state = await act(async () => {
    const viewer = await requireViewer()
    const place = signUp(await getCtx(), viewer.accountId, field(form, 'signupId'))
    const { t } = await getT()
    return { ok: place.kind === 'waiting' ? t('signup.youreWaiting', { n: place.place }) : t('signup.youreIn') }
  })
  // Refresh even when it failed, so the page shows the list as it is now.
  refresh()
  return state
}

export async function cancelSignUpAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const state = await act(async () => {
    const viewer = await requireViewer()
    cancelSignUp(await getCtx(), viewer.accountId, field(form, 'signupId'))
  })
  refresh()
  return state
}

export async function addToSignupAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const state = await act(async () => {
    const viewer = await requireViewer()
    addToSignup(await getCtx(), viewer.accountId, field(form, 'signupId'), field(form, 'playerId'))
  })
  refresh()
  return state
}

export async function removeFromSignupAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const state = await act(async () => {
    const viewer = await requireViewer()
    removeFromSignup(await getCtx(), viewer.accountId, field(form, 'signupId'), field(form, 'playerId'))
  })
  refresh()
  return state
}

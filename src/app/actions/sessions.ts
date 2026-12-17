'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { ScheduledMatch } from '@/lib/domain/schedule'
import { addPlayer } from '@/lib/server/clubs'
import {
  confirmSession,
  correctResult,
  deleteSession,
  editSession,
  endSession,
  myHistory,
  postponeMatch,
  saveResult,
} from '@/lib/server/sessions'
import { act, getCtx, getT, requireViewer, type ActionState } from '@/lib/server/web'

function field(form: FormData, name: string): string {
  return String(form.get(name) ?? '')
}

function refresh() {
  revalidatePath('/', 'layout')
}

export async function quickAddPlayerAction(clubId: string, name: string): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    const player = addPlayer(await getCtx(), viewer.accountId, clubId, { name })
    return { data: player }
  })
}

export async function confirmSessionAction(
  clubId: string,
  input: { title: string; date: string; playerIds: string[]; schedule: ScheduledMatch[]; signupId?: string },
): Promise<ActionState> {
  let sessionId = ''
  const result = await act(async () => {
    const viewer = await requireViewer()
    sessionId = confirmSession(await getCtx(), viewer.accountId, clubId, input)
  })
  if (result.error) return result
  refresh()
  redirect(`/c/${clubId}/sessions/${sessionId}`)
}

export async function saveResultAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const state = await act(async () => {
    const viewer = await requireViewer()
    saveResult(await getCtx(), viewer.accountId, {
      matchId: field(form, 'matchId'),
      scoreA: field(form, 'scoreA'),
      scoreB: field(form, 'scoreB'),
      expectedVersion: Number(field(form, 'version')),
    })
    const { t } = await getT()
    return { ok: t('common.saved') }
  })
  // Refresh even when the save was stale, so the latest saved result is shown.
  refresh()
  return state
}

export async function playLaterAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const state = await act(async () => {
    const viewer = await requireViewer()
    const moved = postponeMatch(await getCtx(), viewer.accountId, { matchId: field(form, 'matchId') })
    const { t } = await getT()
    return { ok: t('session.movedLater', { n: moved.matchNumber, next: moved.nextMatchNumber }) }
  })
  // Refresh even when it failed, so a page that was out of date shows the current match.
  refresh()
  return state
}

export async function correctResultAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const state = await act(async () => {
    const viewer = await requireViewer()
    correctResult(await getCtx(), viewer.accountId, {
      matchId: field(form, 'matchId'),
      scoreA: field(form, 'scoreA'),
      scoreB: field(form, 'scoreB'),
      expectedVersion: Number(field(form, 'version')),
    })
    const { t } = await getT()
    return { ok: t('common.saved') }
  })
  // Refresh even when the save was stale, so the latest saved result is shown.
  refresh()
  return state
}

export async function endSessionAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    endSession(await getCtx(), viewer.accountId, field(form, 'sessionId'))
    refresh()
  })
}

export async function deleteSessionAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  let clubId = ''
  const result = await act(async () => {
    const viewer = await requireViewer()
    clubId = deleteSession(await getCtx(), viewer.accountId, field(form, 'sessionId'))
  })
  if (result.error) return result
  refresh()
  redirect(`/c/${clubId}/sessions`)
}

export async function editSessionAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    editSession(await getCtx(), viewer.accountId, field(form, 'sessionId'), {
      title: field(form, 'title'),
      date: field(form, 'date'),
    })
    refresh()
    const { t } = await getT()
    return { ok: t('common.saved') }
  })
}

export async function loadMoreHistoryAction(clubId: string, offset: number) {
  const viewer = await requireViewer()
  return myHistory(await getCtx(), viewer.accountId, clubId, offset)
}

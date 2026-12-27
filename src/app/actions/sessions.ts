'use server'

import { revalidatePath } from 'next/cache'
import { redirect, RedirectType } from 'next/navigation'
import type { Rotation, ScheduledMatch } from '@/lib/domain/schedule'
import { addPlayer } from '@/lib/server/clubs'
import {
  cloneSession,
  confirmSession,
  correctResult,
  deleteSession,
  editSession,
  endSession,
  myHistory,
  postponeMatch,
  regenerateWaitingSession,
  replaceWaitingSession,
  saveResult,
  startWaitingSession,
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
  input: { title: string; date: string; playerIds: string[]; schedule: ScheduledMatch[]; rotation: Rotation; signupId?: string },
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

// The administrator goes on to the session that started up next, which says this one ended.
function toNextSession(clubId: string, endedId: string, nextId: string): never {
  redirect(`/c/${clubId}/sessions/${nextId}?after=${endedId}`)
}

export async function saveResultAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  let saved: ReturnType<typeof saveResult> | null = null
  const state = await act(async () => {
    const viewer = await requireViewer()
    saved = saveResult(await getCtx(), viewer.accountId, {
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
  const done = saved as ReturnType<typeof saveResult> | null
  if (done?.nextSessionId) toNextSession(done.clubId, done.sessionId, done.nextSessionId)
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
  const sessionId = field(form, 'sessionId')
  let ended: ReturnType<typeof endSession> | null = null
  const result = await act(async () => {
    const viewer = await requireViewer()
    ended = endSession(await getCtx(), viewer.accountId, sessionId)
  })
  refresh()
  const done = ended as ReturnType<typeof endSession> | null
  if (done?.nextSessionId) toNextSession(done.clubId, sessionId, done.nextSessionId)
  return result
}

// A session up next goes back to its sign-up, or to Sessions; one being played makes way for
// the session up next behind it.
export async function deleteSessionAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const sessionId = field(form, 'sessionId')
  let deleted: ReturnType<typeof deleteSession> | null = null
  const result = await act(async () => {
    const viewer = await requireViewer()
    deleted = deleteSession(await getCtx(), viewer.accountId, sessionId)
  })
  if (result.error) return result
  refresh()
  const { clubId, signupId, nextSessionId } = deleted as unknown as ReturnType<typeof deleteSession>
  if (nextSessionId) redirect(`/c/${clubId}/sessions/${nextSessionId}`)
  redirect(signupId ? `/c/${clubId}/signups/${signupId}?tab=sessions` : `/c/${clubId}/sessions`)
}

// Saves a reviewed clone. One that started opens; one that waits goes back to the session it
// was cloned from, which links to it. Either replaces the review screen in the history.
export async function cloneSessionAction(
  sessionId: string,
  input: { title: string; date: string; playerIds: string[]; schedule: ScheduledMatch[]; rotation: Rotation; later: boolean },
): Promise<ActionState> {
  let clone: ReturnType<typeof cloneSession> | null = null
  const result = await act(async () => {
    const viewer = await requireViewer()
    clone = cloneSession(await getCtx(), viewer.accountId, sessionId, input)
  })
  if (result.error) return result
  refresh()
  const { id, clubId, status } = clone as unknown as ReturnType<typeof cloneSession>
  redirect(`/c/${clubId}/sessions/${status === 'active' ? id : `${sessionId}?queued=${id}`}`, RedirectType.replace)
}

// The page shows the first match, ready to be scored.
export async function startWaitingSessionAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const result = await act(async () => {
    const viewer = await requireViewer()
    startWaitingSession(await getCtx(), viewer.accountId, field(form, 'sessionId'))
  })
  // Refresh even when it had already started, so the page shows that.
  refresh()
  return result
}

export async function replaceWaitingSessionAction(
  sessionId: string,
  input: { title: string; date: string; playerIds: string[]; schedule: ScheduledMatch[]; rotation: Rotation },
): Promise<ActionState> {
  let clubId = ''
  const result = await act(async () => {
    const viewer = await requireViewer()
    clubId = replaceWaitingSession(await getCtx(), viewer.accountId, sessionId, input)
  })
  if (result.error) return result
  refresh()
  redirect(`/c/${clubId}/sessions/${sessionId}`)
}

export async function regenerateWaitingSessionAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    regenerateWaitingSession(await getCtx(), viewer.accountId, field(form, 'sessionId'))
    refresh()
    const { t } = await getT()
    return { ok: t('session.regenerated') }
  })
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

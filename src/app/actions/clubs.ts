'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import {
  addPlayer,
  approveAsExistingPlayer,
  approveAsNewPlayer,
  cancelJoinRequest,
  createClub,
  declineRequest,
  leaveClub,
  mergePlayers,
  platformCreateClub,
  removeMember,
  renamePlayer,
  requestToJoin,
  resetJoinCode,
  setAdmin,
  setPlayerActive,
  setPlayerEmail,
  updateClub,
} from '@/lib/server/clubs'
import { act, getCtx, getT, requireViewer, type ActionState } from '@/lib/server/web'

function field(form: FormData, name: string): string {
  return String(form.get(name) ?? '')
}

function refresh() {
  revalidatePath('/', 'layout')
}

export async function createClubAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  let clubId = ''
  const result = await act(async () => {
    const viewer = await requireViewer()
    clubId = createClub(await getCtx(), viewer, {
      name: field(form, 'name'),
      timeZone: field(form, 'timeZone'),
      playerName: field(form, 'playerName'),
    })
  })
  if (result.error) return result
  refresh()
  redirect(`/c/${clubId}`)
}

export async function platformCreateClubAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const result = await act(async () => {
    const viewer = await requireViewer()
    platformCreateClub(await getCtx(), viewer, {
      name: field(form, 'name'),
      timeZone: field(form, 'timeZone'),
      adminName: field(form, 'adminName'),
      adminEmail: field(form, 'adminEmail'),
    })
  })
  if (result.error) return result
  refresh()
  redirect('/platform/clubs?created=1')
}

export async function requestToJoinAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    requestToJoin(await getCtx(), viewer.accountId, field(form, 'code'), field(form, 'name'))
    refresh()
  })
}

export async function cancelJoinRequestAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    cancelJoinRequest(await getCtx(), viewer.accountId, field(form, 'requestId'))
    refresh()
  })
}

export async function approveNewAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    approveAsNewPlayer(await getCtx(), viewer.accountId, field(form, 'requestId'), field(form, 'name'))
    refresh()
  })
}

export async function approveExistingAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    approveAsExistingPlayer(await getCtx(), viewer.accountId, field(form, 'requestId'), field(form, 'playerId'))
    refresh()
  })
}

export async function declineRequestAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    declineRequest(await getCtx(), viewer.accountId, field(form, 'requestId'))
    refresh()
  })
}

export async function addPlayerAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    const player = addPlayer(await getCtx(), viewer.accountId, field(form, 'clubId'), {
      name: field(form, 'name'),
      email: field(form, 'email'),
    })
    refresh()
    const { t } = await getT()
    return { ok: t('members.added', { name: player.name }), data: player }
  })
}

export async function renamePlayerAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    renamePlayer(await getCtx(), viewer.accountId, field(form, 'playerId'), field(form, 'name'))
    refresh()
    const { t } = await getT()
    return { ok: t('common.saved') }
  })
}

export async function setPlayerEmailAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    setPlayerEmail(await getCtx(), viewer.accountId, field(form, 'playerId'), field(form, 'email'))
    refresh()
    const { t } = await getT()
    return { ok: t('common.saved') }
  })
}

export async function setPlayerActiveAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    setPlayerActive(await getCtx(), viewer.accountId, field(form, 'playerId'), field(form, 'active') === '1')
    refresh()
  })
}

export async function setAdminAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    setAdmin(await getCtx(), viewer.accountId, field(form, 'playerId'), field(form, 'admin') === '1')
    refresh()
  })
}

export async function removeMemberAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    removeMember(await getCtx(), viewer.accountId, field(form, 'playerId'))
    refresh()
  })
}

export async function mergePlayersAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const clubId = field(form, 'clubId')
  const result = await act(async () => {
    const viewer = await requireViewer()
    mergePlayers(await getCtx(), viewer.accountId, field(form, 'sourceId'), field(form, 'targetId'))
  })
  if (result.error) return result
  refresh()
  redirect(`/c/${clubId}/members/${field(form, 'targetId')}`)
}

export async function updateClubAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    updateClub(await getCtx(), viewer.accountId, field(form, 'clubId'), {
      name: field(form, 'name'),
      timeZone: field(form, 'timeZone'),
    })
    refresh()
    const { t } = await getT()
    return { ok: t('common.saved') }
  })
}

export async function resetJoinLinkAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  return act(async () => {
    const viewer = await requireViewer()
    resetJoinCode(await getCtx(), viewer.accountId, field(form, 'clubId'))
    refresh()
  })
}

export async function leaveClubAction(_: ActionState | null, form: FormData): Promise<ActionState> {
  const result = await act(async () => {
    const viewer = await requireViewer()
    leaveClub(await getCtx(), viewer.accountId, field(form, 'clubId'))
  })
  if (result.error) return result
  refresh()
  redirect('/')
}

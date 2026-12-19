import { ui } from '@/components/ui'
import { todayIn } from '@/lib/domain/format'
import { activePlayers, requireAdmin } from '@/lib/server/clubs'
import { newSessionStart, waitingSessionDraft } from '@/lib/server/sessions'
import { orNotFound } from '@/lib/server/pages'
import { getCtx, requireViewer, trackView } from '@/lib/server/web'
import { NewSession } from './NewSession'

export default async function NewSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ clubId: string }>
  searchParams: Promise<{ from?: string; signup?: string; replace?: string }>
}) {
  const { clubId } = await params
  // Clone Session links here with a session when fewer than 5 of its players are left, to
  // start with them; Start Session with a sign-up, to start with the players on its list and
  // belong to it; and Change Players with a session up next, to give it other players.
  const { from, signup, replace } = await searchParams
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { club } = orNotFound(() => requireAdmin(ctx, viewer.accountId, clubId))
  const players = activePlayers(ctx, viewer.accountId, clubId)
  await trackView('newSession', { clubId })
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined)
  if (text(replace)) {
    const draft = orNotFound(() => waitingSessionDraft(ctx, viewer.accountId, text(replace)!))
    return (
      <main className={ui.page}>
        <NewSession
          clubId={clubId}
          players={players}
          today={draft.date}
          titlesByDate={{}}
          selected={draft.players}
          replace={{ sessionId: draft.id, title: draft.title }}
        />
      </main>
    )
  }
  const start = newSessionStart(ctx, viewer.accountId, clubId, text(from), text(signup))
  return (
    <main className={ui.page}>
      <NewSession
        clubId={clubId}
        players={players}
        today={start.date ?? todayIn(club.time_zone, ctx.now)}
        titlesByDate={start.titlesByDate}
        selected={start.selected}
        signupId={start.signupId}
      />
    </main>
  )
}

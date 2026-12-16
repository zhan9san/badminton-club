import { ui } from '@/components/ui'
import { todayIn } from '@/lib/domain/format'
import { activePlayers, requireAdmin } from '@/lib/server/clubs'
import { newSessionStart } from '@/lib/server/sessions'
import { orNotFound } from '@/lib/server/pages'
import { getCtx, requireViewer } from '@/lib/server/web'
import { NewSession } from './NewSession'

export default async function NewSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ clubId: string }>
  searchParams: Promise<{ from?: string }>
}) {
  const { clubId } = await params
  // Play Again links here with the finished session, to start with the same players.
  const { from } = await searchParams
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { club } = orNotFound(() => requireAdmin(ctx, viewer.accountId, clubId))
  const players = activePlayers(ctx, viewer.accountId, clubId)
  const start = newSessionStart(ctx, viewer.accountId, clubId, typeof from === 'string' ? from : undefined)
  return (
    <main className={ui.page}>
      <NewSession
        clubId={clubId}
        players={players}
        today={todayIn(club.time_zone, ctx.now)}
        titlesByDate={start.titlesByDate}
        selected={start.selected}
      />
    </main>
  )
}

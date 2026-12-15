import { ui } from '@/components/ui'
import { todayIn } from '@/lib/domain/format'
import { activePlayers, requireAdmin } from '@/lib/server/clubs'
import { orNotFound } from '@/lib/server/pages'
import { getCtx, requireViewer } from '@/lib/server/web'
import { NewSession } from './NewSession'

export default async function NewSessionPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { club } = orNotFound(() => requireAdmin(ctx, viewer.accountId, clubId))
  const players = activePlayers(ctx, viewer.accountId, clubId)
  return (
    <main className={ui.page}>
      <NewSession clubId={clubId} players={players} today={todayIn(club.time_zone, ctx.now)} />
    </main>
  )
}

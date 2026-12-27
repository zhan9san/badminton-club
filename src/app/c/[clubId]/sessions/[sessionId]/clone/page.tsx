import { notFound } from 'next/navigation'
import { ui } from '@/components/ui'
import { formatFor, generateSchedule } from '@/lib/domain/schedule'
import { activePlayers } from '@/lib/server/clubs'
import { orNotFound } from '@/lib/server/pages'
import { cloneStart } from '@/lib/server/sessions'
import { getCtx, requireViewer, trackView } from '@/lib/server/web'
import { CloneReview } from './CloneReview'

export default async function CloneSessionPage({ params }: { params: Promise<{ clubId: string; sessionId: string }> }) {
  const { clubId, sessionId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const start = orNotFound(() => cloneStart(ctx, viewer.accountId, sessionId))
  if (start.clubId !== clubId) notFound()
  const players = activePlayers(ctx, viewer.accountId, clubId)
  await trackView('cloneSession', { clubId })
  return (
    <main className={ui.page}>
      <CloneReview
        clubId={clubId}
        sessionId={sessionId}
        players={players}
        date={start.date}
        titlesByDate={start.titlesByDate}
        selected={start.selected}
        schedule={formatFor(start.selected.length) ? generateSchedule(start.selected, Math.random, start.rotation) : null}
        rotation={start.rotation}
        playing={start.playing}
        canWait={start.canWait}
      />
    </main>
  )
}

import { MatchItem } from '@/components/MatchItem'
import { ui } from '@/components/ui'
import { orNotFound } from '@/lib/server/pages'
import { myMatches } from '@/lib/server/sessions'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

export default async function MyMatchesPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const data = orNotFound(() => myMatches(ctx, viewer.accountId, clubId))
  await trackView('myMatches', { clubId })
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>{t('myMatches.title')}</h1>
      {data.matches.length === 0 ? (
        <p className={ui.card}>{t('myMatches.empty')}</p>
      ) : (
        <ul className={ui.list}>
          {data.matches.map((match) => (
            <MatchItem key={match.id} match={match} names={data.names} myPlayerId={data.myPlayerId} clubId={clubId} t={t} />
          ))}
        </ul>
      )}
    </main>
  )
}

import { History } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { ui } from '@/components/ui'
import { formatWinRate } from '@/lib/domain/format'
import { orNotFound } from '@/lib/server/pages'
import { myHistory } from '@/lib/server/sessions'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import { HistoryList } from './HistoryList'

export default async function HistoryPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const page = orNotFound(() => myHistory(ctx, viewer.accountId, clubId, 0))
  await trackView('myHistory', { clubId })
  const { totals } = page
  const stats = [
    [t('history.total'), totals.matches, 'total'],
    [t('history.wins'), totals.wins, 'wins'],
    [t('history.losses'), totals.losses, 'losses'],
    [t('history.winRate'), formatWinRate(totals.wins, totals.matches), 'rate'],
  ] as const
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>{t('history.title')}</h1>
      <dl className="mb-4 grid grid-cols-4 gap-2 text-center" data-testid="history-totals">
        {stats.map(([label, value, key]) => (
          <div key={key} className="rounded-2xl border border-slate-200 bg-white px-1 py-3">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums" data-testid={`history-${key}`}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {page.matches.length === 0 ? (
        <EmptyState icon={History} title={t('history.empty')} help={t('history.emptyHelp')} />
      ) : (
        <HistoryList clubId={clubId} first={page} />
      )}
    </main>
  )
}

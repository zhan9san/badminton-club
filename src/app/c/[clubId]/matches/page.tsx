import { CalendarDays, Swords } from 'lucide-react'
import Link from 'next/link'
import { EmptyState } from '@/components/EmptyState'
import { Versus } from '@/components/Versus'
import { cx, ui } from '@/components/ui'
import { fromPlayerView } from '@/lib/domain/format'
import { orNotFound } from '@/lib/server/pages'
import { myMatches, type MatchView } from '@/lib/server/sessions'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

export default async function MyMatchesPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const data = orNotFound(() => myMatches(ctx, viewer.accountId, clubId))
  await trackView('myMatches', { clubId })
  // Matches come in the order they are played; each session's are listed under it.
  const groups: { sessionId: string; title: string; date: string; matches: MatchView[] }[] = []
  for (const match of data.matches) {
    const last = groups.at(-1)
    if (last?.sessionId === match.sessionId) last.matches.push(match)
    else groups.push({ sessionId: match.sessionId, title: match.sessionTitle, date: match.date, matches: [match] })
  }
  const people = (ids: string[]) => ids.map((id) => ({ id, name: data.names[id] ?? '?' }))

  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>{t('myMatches.title')}</h1>
      {groups.length === 0 && <EmptyState icon={Swords} title={t('myMatches.empty')} help={t('myMatches.emptyHelp')} />}
      {groups.map((group) => (
        <section key={group.sessionId} className="mb-6">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-medium text-slate-500">
            <CalendarDays aria-hidden className="size-4" />
            {group.title} · {group.date}
          </h2>
          <ul className="space-y-3">
            {group.matches.map((match) => {
              const view = fromPlayerView(match, data.myPlayerId)
              const current = match.status === 'current'
              return (
                <li key={match.id}>
                  <Link
                    href={`/c/${clubId}/sessions/${match.sessionId}`}
                    className={cx(
                      'block rounded-2xl bg-white p-4 shadow-sm',
                      current ? 'border-2 border-emerald-500' : 'border border-slate-200',
                    )}
                    data-testid="match-item"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <p className="font-semibold">{t('match.label', { n: match.number, total: match.matchCount })}</p>
                      <span
                        className={cx(
                          'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold',
                          current ? 'bg-emerald-50 text-emerald-700' : match.later ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600',
                        )}
                      >
                        {current && <span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />}
                        {t(current ? 'status.current' : match.later ? 'status.later' : 'status.pending')}
                      </span>
                    </div>
                    <Versus a={people(view.myTeam)} b={people(view.opponents)} meId={data.myPlayerId} vs={t('common.vs')} />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </main>
  )
}

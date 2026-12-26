import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { pageLog, screenLabel, usageSummary } from '@/lib/server/usage'
import { getCtx, getT, requireViewer } from '@/lib/server/web'

export default async function UsagePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; account?: string; club?: string }>
}) {
  const viewer = await requireViewer('/platform/usage')
  if (!viewer.isOwner) notFound()
  const { t } = await getT()
  const ctx = await getCtx()
  const query = await searchParams
  const summary = usageSummary(ctx, viewer)
  const log = pageLog(ctx, viewer, { page: Number(query.page) || 1, accountId: query.account, clubId: query.club })
  const filter = log.account ? `account=${log.account.id}&` : log.club ? `club=${log.club.id}&` : ''
  const pageLink = (page: number) => `/platform/usage?${filter}page=${page}`

  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <Link href="/platform" className={cx(ui.link, 'text-sm')}>
          ‹ {t('platform.title')}
        </Link>
        <div className="mb-4 mt-2 flex items-baseline justify-between gap-2">
          <h1 className="text-xl font-semibold">{t('usage.title')}</h1>
          <span className={ui.muted}>{t('usage.timeZone', { zone: summary.timeZone })}</span>
        </div>

        <dl className={cx(ui.list, 'text-sm')} data-testid="usage-summary">
          <div className={ui.row}>
            <dt className="text-slate-600">{t('usage.activeAccounts')}</dt>
            <dd className="text-right tabular-nums">
              {t('usage.days7', { count: summary.activeAccounts7 })} · {t('usage.days30', { count: summary.activeAccounts30 })}
            </dd>
          </div>
          <div className={ui.row}>
            <dt className="text-slate-600">{t('usage.newAccounts')}</dt>
            <dd className="text-right tabular-nums">{t('usage.days30', { count: summary.newAccounts30 })}</dd>
          </div>
          <div className={ui.row}>
            <dt className="text-slate-600">{t('usage.activeClubs')}</dt>
            <dd className="text-right tabular-nums">
              {t('usage.days30Of', { count: summary.activeClubs30, total: summary.totalClubs })}
            </dd>
          </div>
        </dl>

        <h2 className={ui.h2}>{t('usage.weekly')}</h2>
        <ul className={cx(ui.list, 'text-sm')} data-testid="usage-weeks">
          {summary.weeks.map((week) => (
            <li key={week.start} className={cx(ui.row, 'py-2')}>
              <span className="tabular-nums">
                {week.start}
                {week.current && <span className="ml-2 text-slate-500">{t('usage.soFar')}</span>}
              </span>
              <span className="tabular-nums">{week.accounts}</span>
            </li>
          ))}
        </ul>

        <h2 className={ui.h2}>{t('usage.clubs')}</h2>
        {summary.clubs.length === 0 ? (
          <p className={ui.card}>{t('platform.none')}</p>
        ) : (
          <ul className={cx(ui.list, 'text-sm')}>
            {summary.clubs.map((club) => (
              <li key={club.id} className="px-4 py-3" data-testid="usage-club" data-club={club.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <Link href={`/platform/usage?club=${club.id}`} className="min-w-0 truncate font-medium">
                    {club.name}
                  </Link>
                  <span className="shrink-0 text-slate-500">{t('usage.lastUsed', { date: club.lastUsed })}</span>
                </div>
                <p className="mt-1 text-slate-600">
                  {t('usage.clubMembers', { active: club.activeMembers, members: club.members })} ·{' '}
                  {t('usage.clubSignups', { count: club.signups })}
                </p>
                <p className="text-slate-600">
                  {t('usage.clubSessions', { count: club.sessions })} · {t('usage.clubScores', { count: club.scores })}
                </p>
              </li>
            ))}
          </ul>
        )}

        <div className="mb-2 mt-6 flex items-baseline justify-between gap-2">
          <h2 id="log" className="scroll-mt-20 text-base font-semibold text-slate-700">{t('usage.log')}</h2>
          <span className={cx(ui.muted, 'min-w-0 truncate')} data-testid="usage-filter">
            {t('usage.showing', { who: log.account?.email ?? log.club?.name ?? t('usage.everyone') })}
            {filter && (
              <Link href="/platform/usage" className={cx(ui.link, 'ml-2')}>
                {t('usage.showAll')}
              </Link>
            )}
          </span>
        </div>
        {log.views.length === 0 ? (
          <p className={ui.card}>{t('usage.noViews')}</p>
        ) : (
          <ul className={cx(ui.list, 'text-sm')}>
            {log.views.map((view) => (
              <li key={view.id} className="px-4 py-2.5" data-testid="usage-view">
                <div className="flex items-baseline gap-3">
                  <span className="shrink-0 tabular-nums text-slate-500">{view.at}</span>
                  <Link href={`/platform/usage?account=${view.accountId}`} className="min-w-0 truncate">
                    {view.email}
                  </Link>
                </div>
                <p className="mt-0.5 text-slate-700">
                  {view.clubId && (
                    <>
                      <Link href={`/platform/usage?club=${view.clubId}`} className="font-medium">
                        {view.clubName}
                      </Link>
                      {view.playerName && ` · ${view.playerName}`} ·{' '}
                    </>
                  )}
                  {screenLabel(t, view.screen, view.tab)}
                </p>
              </li>
            ))}
          </ul>
        )}
        {log.pages > 1 && (
          <nav className="mt-4 flex items-center justify-between text-sm">
            {log.page > 1 ? (
              <Link href={pageLink(log.page - 1)} className={ui.link}>
                {t('sessions.newer')}
              </Link>
            ) : (
              <span />
            )}
            <span className="text-slate-500">{t('sessions.page', { page: log.page, pages: log.pages })}</span>
            {log.page < log.pages ? (
              <Link href={pageLink(log.page + 1)} className={ui.link}>
                {t('sessions.older')}
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </main>
    </>
  )
}

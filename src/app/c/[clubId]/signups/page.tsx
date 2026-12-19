import { ChevronRight, CirclePlus, ClipboardList } from 'lucide-react'
import Link from 'next/link'
import { DateTile } from '@/components/DateTile'
import { EmptyState } from '@/components/EmptyState'
import { cx, ui } from '@/components/ui'
import { dayLabel } from '@/lib/domain/signups'
import { orNotFound } from '@/lib/server/pages'
import { listSignups } from '@/lib/server/signups'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import { PhaseLabel } from './SignupActions'

export default async function SignupsPage({
  params,
  searchParams,
}: {
  params: Promise<{ clubId: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const { clubId } = await params
  const { page } = await searchParams
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const data = orNotFound(() => listSignups(ctx, viewer.accountId, clubId, Number(page) || 1))
  await trackView('signups', { clubId })
  const base = `/c/${clubId}/signups`

  return (
    <main className={ui.page}>
      <div className={ui.titleRow}>
        <h1 className={ui.title}>{t('signups.title')}</h1>
        {data.isAdmin && (
          <Link href={`${base}/new`} className={cx(ui.button, ui.primary, 'gap-1.5 px-3')}>
            <CirclePlus aria-hidden className="size-5" />
            {t('signups.new')}
          </Link>
        )}
      </div>
      {data.signups.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={t('signups.empty')}
          help={t(data.isAdmin ? 'signups.emptyAdmin' : 'signups.emptyMember')}
        />
      ) : (
        <ul className={ui.list}>
          {data.signups.map((s) => (
            <li key={s.id}>
              <Link href={`${base}/${s.id}`} className="flex items-center gap-3 px-4 py-3" data-testid="signup-item">
                <DateTile date={s.date} t={t} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      <span className="sr-only">{dayLabel(s.date, t)} · </span>
                      {s.start}–{s.end}
                    </span>
                    <PhaseLabel phase={s.phase} t={t} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {[s.venue, t('signup.count', { count: s.list.length, spots: s.spots })].filter(Boolean).join(' · ')}
                    {s.waiting.length > 0 && ` · ${t('signup.waitingCount', { count: s.waiting.length })}`}
                  </p>
                  {s.mine.kind !== 'none' && (
                    <p className="mt-1 text-sm font-medium text-emerald-700">
                      {s.mine.kind === 'list' ? t('signup.youreIn') : t('signup.youreWaiting', { n: s.mine.place })}
                    </p>
                  )}
                </div>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-300" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data.pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm">
          {data.page > 1 ? (
            <Link href={`${base}?page=${data.page - 1}`} className={ui.link}>
              {t('sessions.newer')}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-slate-500">{t('sessions.page', { page: data.page, pages: data.pages })}</span>
          {data.page < data.pages ? (
            <Link href={`${base}?page=${data.page + 1}`} className={ui.link}>
              {t('sessions.older')}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </main>
  )
}

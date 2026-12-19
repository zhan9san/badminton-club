import { CalendarPlus, ChevronRight, CirclePlus } from 'lucide-react'
import Link from 'next/link'
import { EmptyState } from '@/components/EmptyState'
import { SessionBadge } from '@/components/SessionBadge'
import { cx, ui } from '@/components/ui'
import { orNotFound } from '@/lib/server/pages'
import { listSessions } from '@/lib/server/sessions'
import { requireMember } from '@/lib/server/clubs'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

export default async function SessionsPage({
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
  const data = orNotFound(() => listSessions(ctx, viewer.accountId, clubId, Number(page) || 1))
  const { me } = requireMember(ctx, viewer.accountId, clubId)
  await trackView('sessions', { clubId })
  const base = `/c/${clubId}/sessions`

  return (
    <main className={ui.page}>
      <div className={ui.titleRow}>
        <h1 className={ui.title}>{t('sessions.title')}</h1>
        {me.role === 'admin' && (
          <Link href={`${base}/new`} className={cx(ui.button, ui.primary, 'gap-1.5 px-3')}>
            <CirclePlus aria-hidden className="size-5" />
            {t('sessions.new')}
          </Link>
        )}
      </div>
      {data.sessions.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title={t('sessions.empty')}
          help={t(me.role === 'admin' ? 'sessions.emptyAdmin' : 'sessions.emptyMember')}
        />
      ) : (
        <ul className={ui.list}>
          {data.sessions.map((s) => (
            <li key={s.id}>
              <Link href={`${base}/${s.id}`} className="flex items-center gap-3 px-4 py-3" data-testid="session-item">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium">{s.title}</span>
                    <SessionBadge status={s.status} t={t} />
                  </span>
                  <span className="mt-1 block text-sm text-slate-500">
                    {s.date} · {t('sessions.progress', { finished: s.finished, total: s.matchCount })}
                  </span>
                </span>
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

import Link from 'next/link'
import { cx, ui } from '@/components/ui'
import { orNotFound } from '@/lib/server/pages'
import { listSessions } from '@/lib/server/sessions'
import { requireMember } from '@/lib/server/clubs'
import { getCtx, getT, requireViewer } from '@/lib/server/web'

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
  const base = `/c/${clubId}/sessions`

  return (
    <main className={ui.page}>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">{t('sessions.title')}</h1>
        {me.role === 'admin' && (
          <Link href={`${base}/new`} className={cx(ui.button, ui.primary)}>
            {t('sessions.new')}
          </Link>
        )}
      </div>
      {data.sessions.length === 0 ? (
        <p className={ui.card}>{t('sessions.empty')}</p>
      ) : (
        <ul className={ui.list}>
          {data.sessions.map((s) => (
            <li key={s.id}>
              <Link href={`${base}/${s.id}`} className="block px-4 py-3" data-testid="session-item">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{s.title}</span>
                  <span className={s.status === 'active' ? 'rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800' : ui.badge}>
                    {t(s.status === 'active' ? 'sessions.active' : 'sessions.completed')}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {s.date} · {t('sessions.progress', { finished: s.finished, total: s.matchCount })}
                </p>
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

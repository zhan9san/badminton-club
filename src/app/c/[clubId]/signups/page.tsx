import Link from 'next/link'
import { cx, ui } from '@/components/ui'
import { orNotFound } from '@/lib/server/pages'
import { listSignups } from '@/lib/server/signups'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import { signupHeading } from './SignupActions'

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
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">{t('signups.title')}</h1>
        {data.isAdmin && (
          <Link href={`${base}/new`} className={cx(ui.button, ui.primary)}>
            {t('signups.new')}
          </Link>
        )}
      </div>
      {data.signups.length === 0 ? (
        <p className={ui.card}>{t('signups.empty')}</p>
      ) : (
        <ul className={ui.list}>
          {data.signups.map((s) => (
            <li key={s.id}>
              <Link href={`${base}/${s.id}`} className="block px-4 py-3" data-testid="signup-item">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{signupHeading(s, t, false)}</span>
                  <span
                    className={
                      s.phase === 'open' ? 'rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800' : ui.badge
                    }
                  >
                    {t(`signup.phase.${s.phase}`)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {[s.venue, t('signup.count', { count: s.list.length, spots: s.spots })].filter(Boolean).join(' · ')}
                  {s.waiting.length > 0 && ` · ${t('signup.waitingCount', { count: s.waiting.length })}`}
                </p>
                {s.mine.kind !== 'none' && (
                  <p className="mt-1 text-sm text-emerald-700">
                    {s.mine.kind === 'list' ? t('signup.youreIn') : t('signup.youreWaiting', { n: s.mine.place })}
                  </p>
                )}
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

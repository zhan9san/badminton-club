import { Search, X } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Avatar } from '@/components/Avatar'
import { PlatformHeader } from '@/components/PlatformHeader'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { platformUsers, type UserFilter, type UserItem } from '@/lib/server/users'
import { getCtx, getT, requireViewer } from '@/lib/server/web'

const FILTERS: UserFilter[] = ['all', 'stuck', 'waiting']

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; show?: string; club?: string; page?: string }>
}) {
  const viewer = await requireViewer('/platform/users')
  if (!viewer.isOwner) notFound()
  const { t } = await getT()
  const query = await searchParams
  const { users, counts, filter, club, search, page, pages } = platformUsers(await getCtx(), viewer, {
    filter: query.show,
    clubId: query.club,
    search: query.q,
    page: Number(query.page) || 1,
  })
  const link = (show: UserFilter, toPage = 1) => {
    const params = new URLSearchParams()
    if (show !== 'all') params.set('show', show)
    if (club) params.set('club', club.id)
    if (search) params.set('q', search)
    if (toPage > 1) params.set('page', String(toPage))
    return params.size ? `/platform/users?${params}` : '/platform/users'
  }

  const details = (user: UserItem) => [
    ...(user.clubs.length
      ? [user.clubs.map((c) => (c.role === 'admin' ? t('users.clubAdmin', { club: c.name }) : c.name)).join(' · ')]
      : []),
    ...user.waiting.map((r) => t('users.asked', r)),
    ...(user.declinedBy ? [t('users.declined', { club: user.declinedBy })] : []),
    ...(user.openedSignupOf ? [t('users.openedSignup', { club: user.openedSignupOf })] : []),
  ]

  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <PlatformHeader viewer={viewer} tab="users" />

        <form action="/platform/users" className="mt-4 flex gap-2">
          {filter !== 'all' && <input type="hidden" name="show" value={filter} />}
          {club && <input type="hidden" name="club" value={club.id} />}
          <input
            type="search"
            name="q"
            defaultValue={search}
            aria-label={t('users.search')}
            placeholder={t('users.search')}
            className={cx(ui.input, 'min-w-0')}
          />
          <button type="submit" aria-label={t('users.searchButton')} className={cx(ui.button, ui.secondary, 'shrink-0')}>
            <Search aria-hidden className="size-5" />
          </button>
        </form>
        <nav className="mt-3 mb-4 flex flex-wrap gap-2" data-testid="user-filters">
          {club && (
            <Link
              href="/platform/users"
              aria-label={t('users.allClubs', { club: club.name })}
              className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-full bg-emerald-600 px-3 text-sm font-medium text-white"
            >
              <span className="truncate">{club.name}</span>
              <X aria-hidden className="size-4 shrink-0" />
            </Link>
          )}
          {!club && FILTERS.map((show) => (
            <Link
              key={show}
              href={link(show)}
              aria-current={show === filter ? 'page' : undefined}
              className={cx(
                'inline-flex min-h-9 items-center rounded-full px-3 text-sm font-medium',
                show === filter ? 'bg-emerald-600 text-white' : 'border border-slate-300 bg-white text-slate-700',
              )}
            >
              {t(`users.show.${show}`, { count: counts[show] })}
            </Link>
          ))}
        </nav>

        {users.length === 0 ? (
          <p className={ui.card}>{t('users.none')}</p>
        ) : (
          <ul className={ui.list}>
            {users.map((user) => {
              const name = user.names.join(' / ')
              return (
                <li key={user.id} data-testid="user">
                  <Link href={`/platform/usage?account=${user.id}#log`} className="flex items-center gap-3 px-4 py-3">
                    <Avatar name={name || user.email} className="self-start" />
                    <span className="min-w-0 flex-1 text-sm">
                      {name && <span className="block text-base font-medium break-words">{name}</span>}
                      <span className={cx('block', name ? 'truncate text-slate-500' : 'text-base font-medium break-words')}>
                        {user.email}
                      </span>
                      {user.status !== 'member' && (
                        <span
                          className={cx(
                            'my-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold',
                            user.status === 'stuck' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-700',
                          )}
                        >
                          {t(`users.status.${user.status}`)}
                        </span>
                      )}
                      {details(user).map((line) => (
                        <span key={line} className="mt-0.5 block break-words text-slate-700">
                          {line}
                        </span>
                      ))}
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {t('users.dates', { joined: user.joined, seen: user.lastSeen })}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        {pages > 1 && (
          <nav className="mt-4 flex items-center justify-between text-sm">
            {page > 1 ? (
              <Link href={link(filter, page - 1)} className={ui.link}>
                {t('users.previous')}
              </Link>
            ) : (
              <span />
            )}
            <span className="text-slate-500">{t('sessions.page', { page, pages })}</span>
            {page < pages ? (
              <Link href={link(filter, page + 1)} className={ui.link}>
                {t('users.next')}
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

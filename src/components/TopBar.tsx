import Link from 'next/link'
import { signOutAction } from '@/app/actions/auth'
import { myClubs } from '@/lib/server/clubs'
import { getCtx, getT, getViewer } from '@/lib/server/web'
import { Dropdown } from './Dropdown'
import { LanguageSwitch } from './LanguageSwitch'

// Current club (tap to switch) on the left, menu on the right.
export async function TopBar({ clubId, clubName }: { clubId?: string; clubName?: string }) {
  const { lang, t } = await getT()
  const viewer = await getViewer()
  const clubs = viewer ? myClubs(await getCtx(), viewer.accountId) : []
  const title = clubName ?? t('app.name')

  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-md items-center justify-between gap-2 px-4">
        {viewer && clubs.length > 1 ? (
          <Dropdown
            className="relative min-w-0"
            summaryClassName="flex cursor-pointer list-none items-center gap-1 truncate font-semibold"
            label={t('menu.switchClub')}
            summary={
              <>
                <span className="truncate">{title}</span>
                <span aria-hidden className="text-slate-400">
                  ▾
                </span>
              </>
            }
          >
            <nav className="absolute left-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              {clubs.map((club) => (
                <Link
                  key={club.id}
                  href={`/c/${club.id}`}
                  className={`block px-4 py-2.5 ${club.id === clubId ? 'font-semibold' : ''}`}
                >
                  {club.name}
                </Link>
              ))}
            </nav>
          </Dropdown>
        ) : (
          <Link href={clubId ? `/c/${clubId}` : '/'} className="truncate font-semibold">
            {title}
          </Link>
        )}
        {viewer ? (
          <Dropdown
            className="relative"
            summaryClassName="cursor-pointer list-none rounded-lg px-2 py-1 text-sm text-slate-700"
            label={t('menu.menu')}
            summary={<>☰ {t('menu.menu')}</>}
          >
            <nav className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              <Link href={clubId ? `/c/${clubId}` : '/'} className="block px-4 py-2.5">
                {t('menu.home')}
              </Link>
              <Link href="/account" className="block px-4 py-2.5">
                {t('menu.account')}
              </Link>
              {viewer.isOwner && (
                <Link href="/platform" className="block px-4 py-2.5">
                  {t('menu.platform')}
                </Link>
              )}
              <div className="px-3 py-2">
                <LanguageSwitch lang={lang} />
              </div>
              <form action={signOutAction}>
                <button type="submit" className="block w-full px-4 py-2.5 text-left text-red-700">
                  {t('menu.signOut')}
                </button>
              </form>
            </nav>
          </Dropdown>
        ) : (
          <LanguageSwitch lang={lang} />
        )}
      </div>
    </header>
  )
}

import { ChevronDown, CircleUserRound } from 'lucide-react'
import Link from 'next/link'
import { myClubs } from '@/lib/server/clubs'
import { getCtx, getT, getViewer } from '@/lib/server/web'
import { Dropdown } from './Dropdown'
import { LanguageSwitch } from './LanguageSwitch'
import { Logo } from './Logo'
import { TabBar } from './TabBar'

// The logo and the current club (tap to switch) at the top, and once the user is in a club, the
// tab bar at the bottom. Screens outside a club, such as Account, use the club last opened.
// Before the user is in any club, Me sits at the right of the top bar instead of in the tab bar.
export async function TopBar({ clubId, clubName }: { clubId?: string; clubName?: string }) {
  const { lang, t } = await getT()
  const viewer = await getViewer()
  const clubs = viewer ? myClubs(await getCtx(), viewer.accountId) : []
  const tabClub = clubId ?? (clubs.find((c) => c.id === viewer?.lastClubId) ?? clubs[0])?.id
  const title = clubName ?? t('app.name')

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-md items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Logo />
            {viewer && clubs.length > 1 ? (
              <Dropdown
                className="relative min-w-0"
                summaryClassName="flex cursor-pointer list-none items-center gap-1 truncate font-semibold"
                label={t('menu.switchClub')}
                summary={
                  <>
                    <span className="truncate">{title}</span>
                    <ChevronDown aria-hidden className="size-4 shrink-0 text-slate-400" />
                  </>
                }
              >
                <nav className="absolute left-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                  {clubs.map((club) => (
                    <Link
                      key={club.id}
                      href={`/c/${club.id}`}
                      className={`flex items-center gap-2 px-4 py-2.5 ${club.id === clubId ? 'font-semibold text-emerald-700' : ''}`}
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
          </div>
          {!viewer && <LanguageSwitch lang={lang} />}
          {viewer && !tabClub && (
            <Link href="/me" className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-700">
              <CircleUserRound aria-hidden className="size-5" />
              {t('tab.me')}
            </Link>
          )}
        </div>
      </header>
      {viewer && tabClub && <TabBar clubId={tabClub} />}
    </>
  )
}

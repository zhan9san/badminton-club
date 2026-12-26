import { ChevronRight, CirclePlus } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PlatformHeader } from '@/components/PlatformHeader'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { platformClubs } from '@/lib/server/clubs'
import { usageSummary } from '@/lib/server/usage'
import { getCtx, getT, requireViewer } from '@/lib/server/web'

export default async function PlatformClubsPage({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const viewer = await requireViewer('/platform/clubs')
  if (!viewer.isOwner) notFound()
  const { t } = await getT()
  const ctx = await getCtx()
  const details = new Map(platformClubs(ctx, viewer).map((club) => [club.id, club]))
  // Most recently used first.
  const clubs = usageSummary(ctx, viewer).clubs.map((club) => ({ ...details.get(club.id)!, lastUsed: club.lastUsed }))
  const { created } = await searchParams
  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <PlatformHeader viewer={viewer} tab="clubs">
          <Link href="/platform/clubs/new" className={cx(ui.button, ui.primary, 'gap-1.5 px-3')}>
            <CirclePlus aria-hidden className="size-5" />
            {t('platform.create')}
          </Link>
        </PlatformHeader>
        {created && (
          <p role="status" className={cx(ui.ok, 'mt-4')}>
            {t('platform.created')}
          </p>
        )}
        {clubs.length === 0 ? (
          <p className={cx(ui.card, 'mt-4')}>{t('platform.none')}</p>
        ) : (
          <ul className={cx(ui.list, 'mt-4')} data-testid="platform-clubs">
            {clubs.map((club) => {
              const admins = club.admins.filter((a) => a.joined)
              const invited = club.admins.filter((a) => !a.joined)
              return (
                <li key={club.id}>
                  <Link
                    href={`/platform/users?club=${club.id}`}
                    className="flex items-center gap-3 px-4 py-3"
                    data-testid="platform-club"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium break-words">{club.name}</span>
                      <span className={cx(ui.muted, 'mt-0.5 block')}>
                        {t('platform.members', { count: club.members })} · {t('platform.admins', { count: admins.length })}
                      </span>
                      {invited.map((a) => (
                        <span key={a.email} className="block text-sm break-words text-amber-700">
                          {t('platform.awaiting', { who: `${a.name} · ${a.email}` })}
                        </span>
                      ))}
                      <span className={cx(ui.muted, 'block')}>{t('usage.lastUsed', { date: club.lastUsed })}</span>
                    </span>
                    <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-300" />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </main>
    </>
  )
}

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { platformCreateClubAction } from '@/app/actions/clubs'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { TimeZoneSelect } from '@/components/TimeZoneSelect'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { allTimeZones } from '@/lib/domain/format'
import { platformClubs } from '@/lib/server/clubs'
import { getCtx, getT, requireViewer } from '@/lib/server/web'

export default async function PlatformPage() {
  const viewer = await requireViewer('/platform')
  if (!viewer.isOwner) notFound()
  const { t } = await getT()
  const clubs = platformClubs(await getCtx(), viewer)
  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold">{t('platform.title')}</h1>
          <div className="flex gap-2">
            <Link href="/platform/users" className={cx(ui.button, ui.secondary)}>
              {t('users.title')}
            </Link>
            <Link href="/platform/usage" className={cx(ui.button, ui.secondary)}>
              {t('usage.title')}
            </Link>
          </div>
        </div>
        <h2 className={ui.h2}>{t('platform.clubs')}</h2>
        {clubs.length === 0 ? (
          <p className={ui.muted}>{t('platform.none')}</p>
        ) : (
          <ul className={ui.list} data-testid="platform-clubs">
            {clubs.map((club) => (
              <li key={club.id} className="px-4 py-3" data-testid="platform-club">
                <p className="font-medium">{club.name}</p>
                <p className={ui.muted}>
                  {t('platform.admins', { names: club.admins.map((a) => `${a.name} <${a.email}>`).join(', ') || '—' })}
                </p>
                <p className={ui.muted}>{t('platform.members', { count: club.members })}</p>
              </li>
            ))}
          </ul>
        )}
        <h2 className={ui.h2}>{t('platform.create')}</h2>
        <ActionForm action={platformCreateClubAction} className={cx(ui.card, 'space-y-3')} resetOnSuccess>
          <div>
            <label htmlFor="name" className={ui.label}>
              {t('createClub.name')}
            </label>
            <input id="name" name="name" required maxLength={40} className={ui.input} />
          </div>
          <div>
            <label htmlFor="timeZone" className={ui.label}>
              {t('createClub.timeZone')}
            </label>
            <TimeZoneSelect zones={allTimeZones()} />
          </div>
          <div>
            <label htmlFor="adminName" className={ui.label}>
              {t('platform.adminName')}
            </label>
            <input id="adminName" name="adminName" required maxLength={20} className={ui.input} />
          </div>
          <div>
            <label htmlFor="adminEmail" className={ui.label}>
              {t('platform.adminEmail')}
            </label>
            <input id="adminEmail" name="adminEmail" type="email" required className={ui.input} />
          </div>
          <SubmitButton className="w-full">{t('platform.create')}</SubmitButton>
        </ActionForm>
      </main>
    </>
  )
}

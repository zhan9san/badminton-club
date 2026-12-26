import Link from 'next/link'
import { notFound } from 'next/navigation'
import { platformCreateClubAction } from '@/app/actions/clubs'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { TimeZoneSelect } from '@/components/TimeZoneSelect'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { allTimeZones } from '@/lib/domain/format'
import { getT, requireViewer } from '@/lib/server/web'

export default async function PlatformNewClubPage() {
  const viewer = await requireViewer('/platform/clubs/new')
  if (!viewer.isOwner) notFound()
  const { t } = await getT()
  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <Link href="/platform/clubs" className={cx(ui.link, 'text-sm')}>
          ‹ {t('platform.clubs')}
        </Link>
        <h1 className={cx(ui.h1, 'mt-2')}>{t('platform.create')}</h1>
        <ActionForm action={platformCreateClubAction} className={cx(ui.card, 'space-y-3')}>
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

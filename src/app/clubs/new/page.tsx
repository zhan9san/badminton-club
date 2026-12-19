import { createClubAction } from '@/app/actions/clubs'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { TimeZoneSelect } from '@/components/TimeZoneSelect'
import { TopBar } from '@/components/TopBar'
import { ui } from '@/components/ui'
import { allTimeZones } from '@/lib/domain/format'
import { getT, requireViewer, trackView } from '@/lib/server/web'

export default async function NewClubPage() {
  await requireViewer('/clubs/new')
  await trackView('createClub')
  const { t } = await getT()
  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <h1 className={ui.h1}>{t('createClub.title')}</h1>
        <ActionForm action={createClubAction} className={`${ui.card} space-y-4`}>
          <div>
            <label htmlFor="name" className={ui.label}>
              {t('createClub.name')}
            </label>
            <input id="name" name="name" required maxLength={40} className={ui.input} />
          </div>
          <div>
            <label htmlFor="playerName" className={ui.label}>
              {t('createClub.playerName')}
            </label>
            <input id="playerName" name="playerName" required maxLength={20} className={ui.input} />
          </div>
          <div>
            <label htmlFor="timeZone" className={ui.label}>
              {t('createClub.timeZone')}
            </label>
            <TimeZoneSelect zones={allTimeZones()} />
          </div>
          <SubmitButton className="w-full">{t('createClub.submit')}</SubmitButton>
        </ActionForm>
      </main>
    </>
  )
}

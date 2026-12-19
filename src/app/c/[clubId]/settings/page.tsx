import { leaveClubAction, renamePlayerAction, resetJoinLinkAction, updateClubAction } from '@/app/actions/clubs'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { CopyButton } from '@/components/CopyButton'
import { TimeZoneSelect } from '@/components/TimeZoneSelect'
import { cx, ui } from '@/components/ui'
import { allTimeZones } from '@/lib/domain/format'
import { requireMember } from '@/lib/server/clubs'
import { orNotFound } from '@/lib/server/pages'
import { getCtx, getT, requireViewer, siteUrl, trackView } from '@/lib/server/web'

export default async function SettingsPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const { club, me } = orNotFound(() => requireMember(ctx, viewer.accountId, clubId))
  await trackView('settings', { clubId })
  const isAdmin = me.role === 'admin'
  const joinLink = `${await siteUrl()}/j/${club.join_code}`

  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>{t('settings.title')}</h1>

      <ActionForm action={renamePlayerAction} className={cx(ui.card, 'space-y-2')}>
        <input type="hidden" name="playerId" value={me.id} />
        <label htmlFor="myName" className={ui.label}>
          {t('settings.myName')}
        </label>
        <div className="flex gap-2">
          <input id="myName" name="name" defaultValue={me.display_name} maxLength={20} className={ui.input} />
          <SubmitButton className="shrink-0">{t('common.save')}</SubmitButton>
        </div>
      </ActionForm>

      {isAdmin && (
        <>
          <h2 className={ui.h2}>{t('settings.club')}</h2>
          <ActionForm action={updateClubAction} className={cx(ui.card, 'space-y-3')}>
            <input type="hidden" name="clubId" value={club.id} />
            <div>
              <label htmlFor="clubName" className={ui.label}>
                {t('settings.clubName')}
              </label>
              <input id="clubName" name="name" defaultValue={club.name} maxLength={40} className={ui.input} />
            </div>
            <div>
              <label htmlFor="timeZone" className={ui.label}>
                {t('settings.timeZone')}
              </label>
              <TimeZoneSelect zones={allTimeZones()} value={club.time_zone} />
            </div>
            <SubmitButton className="w-full">{t('common.save')}</SubmitButton>
          </ActionForm>

          <h2 className={ui.h2}>{t('settings.joinLink')}</h2>
          <div className={cx(ui.card, 'space-y-3')}>
            <p className={ui.muted}>{t('settings.joinHint')}</p>
            <div className="flex gap-2">
              <input readOnly value={joinLink} className={ui.input} aria-label={t('settings.joinLink')} data-testid="join-link" />
              <CopyButton text={joinLink} />
            </div>
            <ActionForm
              action={resetJoinLinkAction}
              confirm={t('settings.resetConfirm')}
              confirmLabel={t('settings.resetLink')}
              danger
            >
              <input type="hidden" name="clubId" value={club.id} />
              <SubmitButton kind="danger">{t('settings.resetLink')}</SubmitButton>
            </ActionForm>
          </div>
        </>
      )}

      <ActionForm
        action={leaveClubAction}
        className="mt-8"
        confirm={t('settings.leaveConfirm', { club: club.name })}
        confirmLabel={t('settings.leave')}
        danger
      >
        <input type="hidden" name="clubId" value={club.id} />
        <SubmitButton kind="danger" className="w-full">
          {t('settings.leave')}
        </SubmitButton>
      </ActionForm>
    </main>
  )
}

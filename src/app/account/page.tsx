import Link from 'next/link'
import { setPasswordAction } from '@/app/actions/auth'
import { cancelJoinRequestAction, leaveClubAction } from '@/app/actions/clubs'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { LanguageSwitch } from '@/components/LanguageSwitch'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { MIN_PASSWORD } from '@/lib/server/auth'
import { myClubs, myJoinRequests } from '@/lib/server/clubs'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import { signOutAction } from '@/app/actions/auth'

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ emailChanged?: string }> }) {
  const { emailChanged } = await searchParams
  const viewer = await requireViewer('/account')
  const ctx = await getCtx()
  const { lang, t } = await getT()
  const clubs = myClubs(ctx, viewer.accountId)
  const requests = myJoinRequests(ctx, viewer.accountId)
  await trackView('account')

  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <h1 className={ui.h1}>{t('account.title')}</h1>
        {emailChanged && (
          <p role="status" className={cx(ui.ok, 'mb-4')}>
            {t('changeEmail.done', { email: viewer.email })}
          </p>
        )}
        <div className={ui.list}>
          <div className={ui.row}>
            <div className="min-w-0">
              <p className={ui.muted}>{t('account.email')}</p>
              <p className="truncate" data-testid="account-email">
                {viewer.email}
              </p>
            </div>
            <Link href="/account/email" className={cx(ui.button, ui.secondary)}>
              {t('account.change')}
            </Link>
          </div>
          <div className="px-4 py-3">
            <p className={ui.muted}>
              {t('account.password')}: {viewer.hasPassword ? t('account.passwordIsSet') : t('account.passwordNotSet')}
            </p>
            <ActionForm action={setPasswordAction} className="mt-2 space-y-2" resetOnSuccess>
              <label htmlFor="password" className={ui.label}>
                {t('account.newPassword', { min: MIN_PASSWORD })}
              </label>
              <input id="password" name="password" type="password" autoComplete="new-password" className={ui.input} />
              <SubmitButton kind="secondary">
                {viewer.hasPassword ? t('account.changePassword') : t('account.setPassword')}
              </SubmitButton>
            </ActionForm>
          </div>
          <div className={ui.row}>
            <p>{t('account.language')}</p>
            <LanguageSwitch lang={lang} />
          </div>
        </div>

        <h2 className={ui.h2}>{t('account.myClubs')}</h2>
        {clubs.length === 0 ? (
          <p className={ui.muted}>{t('account.noClubs')}</p>
        ) : (
          <ul className={ui.list}>
            {clubs.map((club) => (
              <li key={club.id} className={ui.row}>
                <Link href={`/c/${club.id}`} className="min-w-0 truncate font-medium">
                  {club.name}
                </Link>
                <ActionForm
                  action={leaveClubAction}
                  confirm={t('settings.leaveConfirm', { club: club.name })}
                  confirmLabel={t('settings.leave')}
                  danger
                >
                  <input type="hidden" name="clubId" value={club.id} />
                  <SubmitButton kind="secondary">{t('settings.leave')}</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
        {requests.length > 0 && (
          <>
            <h2 className={ui.h2}>{t('account.requests')}</h2>
            <ul className={ui.list}>
              {requests.map((r) => (
                <li key={r.id} className={ui.row}>
                  <span>
                    {r.clubName} · {t(r.status === 'pending' ? 'account.pending' : 'account.declined')}
                  </span>
                  {r.status === 'pending' && (
                    <ActionForm action={cancelJoinRequestAction}>
                      <input type="hidden" name="requestId" value={r.id} />
                      <SubmitButton kind="secondary">{t('noClub.cancelRequest')}</SubmitButton>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        <Link href="/clubs/new" className={cx(ui.button, ui.secondary, 'mt-4 w-full')}>
          {t('noClub.create')}
        </Link>
        <form action={signOutAction} className="mt-8">
          <button type="submit" className={cx(ui.button, ui.danger, 'w-full')}>
            {t('menu.signOut')}
          </button>
        </form>
        <p className={cx(ui.muted, 'mt-6')}>{t('usage.notice')}</p>
      </main>
    </>
  )
}

import Link from 'next/link'
import { confirmEmailChangeAction, requestEmailChangeAction } from '@/app/actions/auth'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { pendingEmailChange } from '@/lib/server/auth'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

export default async function ChangeEmailPage() {
  const viewer = await requireViewer('/account/email')
  await trackView('changeEmail')
  const { t } = await getT()
  const pending = pendingEmailChange(await getCtx(), viewer)
  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <Link href="/account" className={cx(ui.link, 'text-sm')}>
          ‹ {t('account.title')}
        </Link>
        <h1 className={cx(ui.h1, 'mt-2')}>{t('changeEmail.title')}</h1>
        <ActionForm action={requestEmailChangeAction} className={cx(ui.card, 'space-y-3')}>
          <label htmlFor="email" className={ui.label}>
            {t('changeEmail.new')}
          </label>
          <input id="email" name="email" type="email" required className={ui.input} />
          <SubmitButton className="w-full">{t('changeEmail.send')}</SubmitButton>
        </ActionForm>
        {pending && (
          <ActionForm action={confirmEmailChangeAction} className={cx(ui.card, 'mt-4 space-y-3')}>
            <p>{t('changeEmail.sent', { email: pending })}</p>
            <label htmlFor="code" className={ui.label}>
              {t('code.label')}
            </label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" className={ui.input} />
            <SubmitButton className="w-full">{t('changeEmail.confirm')}</SubmitButton>
          </ActionForm>
        )}
      </main>
    </>
  )
}

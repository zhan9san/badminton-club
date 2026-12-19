import Link from 'next/link'
import { cancelJoinRequestAction, requestToJoinAction } from '@/app/actions/clubs'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { joinPage } from '@/lib/server/clubs'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const viewer = await requireViewer(`/j/${code}`)
  const { t } = await getT()
  const page = joinPage(await getCtx(), viewer.accountId, code)
  if (page) await trackView('join', { clubId: page.club.id })

  return (
    <>
      <TopBar />
      <main className={ui.page}>
        {!page ? (
          <p className={ui.error}>{t('join.invalid')}</p>
        ) : (
          <>
            <h1 className={ui.h1}>{t('join.title', { club: page.club.name })}</h1>
            {page.state === 'member' && (
              <div className={ui.card}>
                <p>{t('join.member', { club: page.club.name })}</p>
                <Link href={`/c/${page.club.id}`} className={cx(ui.button, ui.primary, 'mt-4 w-full')}>
                  {t('join.open')}
                </Link>
              </div>
            )}
            {page.state === 'pending' && (
              <div className={ui.card}>
                <p>{t('join.waiting', { club: page.club.name })}</p>
                <ActionForm action={cancelJoinRequestAction} className="mt-4">
                  <input type="hidden" name="requestId" value={page.requestId ?? ''} />
                  <SubmitButton kind="secondary">{t('noClub.cancelRequest')}</SubmitButton>
                </ActionForm>
              </div>
            )}
            {(page.state === 'open' || page.state === 'declined') && (
              <>
                {page.state === 'declined' && (
                  <p className={cx(ui.error, 'mb-4')}>
                    {t('join.declined', { club: page.club.name })} {t('join.again')}
                  </p>
                )}
                <ActionForm action={requestToJoinAction} className={`${ui.card} space-y-4`}>
                  <input type="hidden" name="code" value={code} />
                  <div>
                    <label htmlFor="name" className={ui.label}>
                      {t('join.nameQuestion')}
                    </label>
                    <input
                      id="name"
                      name="name"
                      required
                      maxLength={20}
                      defaultValue={page.suggestedName}
                      className={ui.input}
                    />
                  </div>
                  <SubmitButton className="w-full">{t('join.submit')}</SubmitButton>
                </ActionForm>
              </>
            )}
          </>
        )}
      </main>
    </>
  )
}

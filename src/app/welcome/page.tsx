import Link from 'next/link'
import { redirect } from 'next/navigation'
import { cancelJoinRequestAction } from '@/app/actions/clubs'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { myClubs, myJoinRequests } from '@/lib/server/clubs'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

export default async function WelcomePage() {
  const viewer = await requireViewer()
  const ctx = await getCtx()
  if (myClubs(ctx, viewer.accountId).length > 0) redirect('/')
  await trackView('welcome')
  const { t } = await getT()
  const requests = myJoinRequests(ctx, viewer.accountId)
  const pending = requests.filter((r) => r.status === 'pending')
  const declined = requests.filter((r) => r.status === 'declined')

  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <div className={ui.card}>
          <p className="text-lg font-semibold">{t('noClub.title')}</p>
          <p className="mt-1 text-slate-600">{t('noClub.hint')}</p>
          <Link href="/clubs/new" className={cx(ui.button, ui.secondary, 'mt-4 w-full')}>
            {t('noClub.create')}
          </Link>
        </div>
        {declined.map((r) => (
          <p key={r.id} className={ui.error}>
            {t('noClub.declined', { club: r.clubName })}
          </p>
        ))}
        {pending.length > 0 && (
          <>
            <h2 className={ui.h2}>{t('noClub.waiting')}</h2>
            <ul className={ui.list}>
              {pending.map((r) => (
                <li key={r.id} className={ui.row}>
                  <span>{r.clubName}</span>
                  <ActionForm action={cancelJoinRequestAction}>
                    <input type="hidden" name="requestId" value={r.id} />
                    <SubmitButton kind="secondary">{t('noClub.cancelRequest')}</SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          </>
        )}
        {viewer.isOwner && (
          <Link href="/platform" className={cx(ui.link, 'mt-6 inline-block')}>
            {t('menu.platform')}
          </Link>
        )}
      </main>
    </>
  )
}

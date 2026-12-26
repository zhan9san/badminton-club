import { Clock, MapPin } from 'lucide-react'
import { redirect } from 'next/navigation'
import { cancelJoinRequestAction } from '@/app/actions/clubs'
import { requestFromSignupAction } from '@/app/actions/signups'
import { PhaseLabel } from '@/app/c/[clubId]/signups/SignupActions'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { DateTile, SpotsBar } from '@/components/DateTile'
import { TopBar } from '@/components/TopBar'
import { cx, ui } from '@/components/ui'
import { dayLabel } from '@/lib/domain/signups'
import { signupLink } from '@/lib/server/signups'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

// The link a sign-up shares in the group chat. It logs the person in first, then opens the
// sign-up for members. Anyone else sees when and where it is, without names, and asks to join
// the club; once an administrator approves, they are on the sign-up too.
export default async function SignupLinkPage({ params }: { params: Promise<{ signupId: string }> }) {
  const { signupId } = await params
  const viewer = await requireViewer(`/s/${signupId}`)
  const { t } = await getT()
  const found = signupLink(await getCtx(), viewer.accountId, signupId)
  if (found?.member) redirect(`/c/${found.club.id}/signups/${signupId}`)
  await trackView('signupLink', { clubId: found?.club.id })
  if (!found) {
    return (
      <>
        <TopBar />
        <main className={ui.page}>
          <p className={ui.card}>{t('signup.gone')}</p>
        </main>
      </>
    )
  }

  const { club, signup, state, wants } = found
  const open = signup.phase === 'open'
  const full = signup.count >= signup.spots
  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <h1 className={cx(ui.h1, 'break-words')}>{club.name}</h1>
        <div className={ui.card}>
          <div className="flex items-start gap-4">
            <DateTile date={signup.date} t={t} large />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xl font-bold">
                  <span className="sr-only">{dayLabel(signup.date, t)} </span>
                  <span className="flex items-center gap-1.5">
                    <Clock aria-hidden className="size-5 text-slate-400" />
                    {signup.start}–{signup.end}
                  </span>
                </p>
                <PhaseLabel phase={signup.phase} t={t} />
              </div>
              {signup.venue && (
                <p className="mt-1 flex items-center gap-1.5">
                  <MapPin aria-hidden className="size-4 shrink-0 text-slate-400" />
                  <span className="min-w-0 break-words">{signup.venue}</span>
                </p>
              )}
              <p className={cx(ui.muted, 'mt-1')}>{t('signup.closes', { time: signup.deadline })}</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="font-medium">
              {t('signup.count', { count: signup.count, spots: signup.spots })}
              {signup.waitingCount > 0 && (
                <span className={ui.muted}> · {t('signup.waitingCount', { count: signup.waitingCount })}</span>
              )}
            </p>
            <SpotsBar filled={signup.count} spots={signup.spots} className="w-28" />
          </div>
        </div>

        {state === 'pending' ? (
          <div className={cx(ui.card, 'mt-4 space-y-4')}>
            <div>
              <p className="font-medium">{t('join.waiting', { club: club.name })}</p>
              {wants === 'this' && open && <p className="mt-1 text-slate-600">{t('signup.link.thenSignedUp')}</p>}
            </div>
            {wants === 'club' && open && (
              <ActionForm action={requestFromSignupAction}>
                <input type="hidden" name="signupId" value={signupId} />
                <SubmitButton className="w-full">{t('signup.link.addSignup')}</SubmitButton>
              </ActionForm>
            )}
            <ActionForm action={cancelJoinRequestAction}>
              <input type="hidden" name="requestId" value={found.requestId ?? ''} />
              <SubmitButton kind="secondary">{t('noClub.cancelRequest')}</SubmitButton>
            </ActionForm>
          </div>
        ) : (
          <>
            {state === 'declined' && (
              <p className={cx(ui.error, 'mt-4')}>
                {t('join.declined', { club: club.name })} {t('join.again')}
              </p>
            )}
            <ActionForm action={requestFromSignupAction} className={cx(ui.card, 'mt-4 space-y-4')}>
              <input type="hidden" name="signupId" value={signupId} />
              <p className="text-slate-600">
                {t(open ? 'signup.link.intro' : 'signup.link.introClosed', { club: club.name })}
                {open && full && <> {t('signup.link.full')}</>}
              </p>
              <div>
                <label htmlFor="name" className={ui.label}>
                  {t('join.nameQuestion')}
                </label>
                <input id="name" name="name" required maxLength={20} defaultValue={found.suggestedName} className={ui.input} />
              </div>
              <SubmitButton className="w-full">{t(open ? 'signup.link.submit' : 'join.submit')}</SubmitButton>
            </ActionForm>
          </>
        )}
      </main>
    </>
  )
}

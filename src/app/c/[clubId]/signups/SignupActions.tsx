import { CircleCheck, Hourglass, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { cancelSignUpAction, signUpAction } from '@/app/actions/signups'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { cx, ui } from '@/components/ui'
import { dayLabel } from '@/lib/domain/signups'
import type { Translate } from '@/lib/i18n/messages'
import type { Phase } from '@/lib/domain/signups'
import type { MyPlace, SignupView } from '@/lib/server/signups'

// What the viewer can do on a sign-up: sign up, join the waiting list or cancel, with their
// place on it; and for administrators on the day, Start Session, or Open Session while its
// session is being played, unless the page lists the sign-up's sessions (`withSession` false).
export function SignupActions({
  signup,
  mine,
  meActive,
  isAdmin,
  t,
  withSession = true,
}: {
  signup: SignupView
  mine: MyPlace
  meActive: boolean
  isAdmin: boolean
  t: Translate
  withSession?: boolean
}) {
  const canCancel = mine.kind !== 'none' && (signup.phase === 'open' || signup.phase === 'closed')
  const status =
    mine.kind === 'list'
      ? t('signup.youreIn')
      : mine.kind === 'waiting'
        ? t('signup.youreWaiting', { n: mine.place })
        : signup.phase === 'closed'
          ? t('signup.closed')
          : null
  const full = signup.list.length >= signup.spots

  // The forms stay on the page after the list changes, so a refusal (such as sign-up having
  // just closed) is still shown next to the updated status.
  return (
    <div className="mt-3 space-y-2" data-testid="signup-actions">
      {mine.kind !== 'none' && (
        <ActionForm action={cancelSignUpAction} showOk={false}>
          <input type="hidden" name="signupId" value={signup.id} />
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 font-semibold text-emerald-700">
              {mine.kind === 'list' ? (
                <CircleCheck aria-hidden className="size-5 shrink-0" />
              ) : (
                <Hourglass aria-hidden className="size-5 shrink-0" />
              )}
              {status}
            </p>
            {canCancel && (
              <SubmitButton kind="secondary" className="min-h-10 shrink-0 px-3 py-2 text-sm whitespace-nowrap">
                {t('signup.cancelMine')}
              </SubmitButton>
            )}
          </div>
        </ActionForm>
      )}
      {mine.kind === 'none' && status && <p className="font-medium">{status}</p>}
      {mine.kind === 'none' && meActive && signup.phase !== 'started' && signup.phase !== 'ended' && (
        <ActionForm action={signUpAction} showOk={false}>
          <input type="hidden" name="signupId" value={signup.id} />
          {signup.phase === 'open' && (
            <SubmitButton className="w-full gap-2">
              <UserPlus aria-hidden className="size-5" />
              {t(full ? 'signup.joinWaiting' : 'signup.signUp')}
            </SubmitButton>
          )}
        </ActionForm>
      )}
      {isAdmin && signup.isToday && withSession && (
        <Link
          href={
            signup.liveSessionId
              ? `/c/${signup.clubId}/sessions/${signup.liveSessionId}`
              : `/c/${signup.clubId}/sessions/new?signup=${signup.id}`
          }
          className={cx(ui.button, ui.primary, 'w-full')}
        >
          {t(signup.liveSessionId ? 'signup.openSession' : 'signup.startSession')}
        </Link>
      )}
    </div>
  )
}

const PHASE_STYLE: Record<Phase, string> = {
  open: 'bg-emerald-50 text-emerald-700',
  closed: 'bg-slate-100 text-slate-600',
  started: 'bg-amber-50 text-amber-800',
  ended: 'bg-slate-100 text-slate-500',
}

// The sign-up's state as a small coloured label.
export function PhaseLabel({ phase, t }: { phase: Phase; t: Translate }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${PHASE_STYLE[phase]}`}>
      {t(`signup.phase.${phase}`)}
    </span>
  )
}

export function signupHeading(
  signup: Pick<SignupView, 'date' | 'start' | 'end' | 'venue'>,
  t: Translate,
  withVenue = true,
): string {
  const parts = [dayLabel(signup.date, t), `${signup.start}–${signup.end}`]
  if (withVenue && signup.venue) parts.push(signup.venue)
  return parts.join(' · ')
}

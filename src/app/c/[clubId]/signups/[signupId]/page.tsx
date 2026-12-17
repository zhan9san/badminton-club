import Link from 'next/link'
import { notFound } from 'next/navigation'
import { addToSignupAction, copyToNextWeekAction, deleteSignupAction, removeFromSignupAction } from '@/app/actions/signups'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { CopyButton } from '@/components/CopyButton'
import { cx, ui } from '@/components/ui'
import { copyText } from '@/lib/domain/signups'
import { orNotFound } from '@/lib/server/pages'
import { signupDetail } from '@/lib/server/signups'
import { getCtx, getT, requireViewer, siteUrl } from '@/lib/server/web'
import { SignupActions, signupHeading } from '../SignupActions'
import { EditSignup } from '../SignupForm'

export default async function SignupPage({ params }: { params: Promise<{ clubId: string; signupId: string }> }) {
  const { clubId, signupId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const detail = orNotFound(() => signupDetail(ctx, viewer.accountId, signupId))
  const { signup, me } = detail
  if (signup.clubId !== clubId) notFound()
  const link = `${await siteUrl()}/s/${signup.id}`
  const text = copyText(
    {
      ...signup,
      clubName: detail.clubName,
      list: signup.list.map((e) => e.name),
      waiting: signup.waiting.map((e) => e.name),
      link,
    },
    t,
  )

  const names = (entries: { playerId: string; name: string }[], testId: string) => (
    <ol className={ui.list} data-testid={testId}>
      {entries.map((entry, index) => (
        <li key={entry.playerId} className={cx(ui.row, 'py-2')}>
          <span data-testid="signup-name">
            {index + 1}. {entry.name}
          </span>
          {me.isAdmin && (
            <ActionForm action={removeFromSignupAction} showOk={false}>
              <input type="hidden" name="signupId" value={signup.id} />
              <input type="hidden" name="playerId" value={entry.playerId} />
              <SubmitButton kind="secondary" className="min-h-9 px-3 py-1 text-sm">
                <span aria-hidden>{t('signup.remove')}</span>
                <span className="sr-only">{t('signup.removeName', { name: entry.name })}</span>
              </SubmitButton>
            </ActionForm>
          )}
        </li>
      ))}
    </ol>
  )

  return (
    <main className={ui.page}>
      <h1 className="mb-1 text-xl font-semibold">{signupHeading(signup, t, false)}</h1>
      {signup.venue && <p className="mb-1">{signup.venue}</p>}
      <p className={ui.muted}>
        {t('signup.closes', { time: signup.deadline })} · {t(`signup.phase.${signup.phase}`)}
      </p>

      <SignupActions signup={signup} mine={me.place} meActive={me.active} isAdmin={me.isAdmin} t={t} />
      <CopyButton text={text} label={t('signup.copy')} className="mt-2 w-full" />

      {detail.sessions.length > 0 && (
        <>
          <h2 className={ui.h2}>{t('sessions.title')}</h2>
          <ul className={ui.list} data-testid="signup-sessions">
            {detail.sessions.map((s) => (
              <li key={s.id}>
                <Link href={`/c/${clubId}/sessions/${s.id}`} className="block px-4 py-3" data-testid="signup-session">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{s.title}</span>
                    <span
                      className={s.status === 'active' ? 'rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800' : ui.badge}
                    >
                      {t(s.status === 'active' ? 'sessions.active' : 'sessions.completed')}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {t('sessions.progress', { finished: s.finished, total: s.matchCount })}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className={ui.h2}>{t('signup.count', { count: signup.list.length, spots: signup.spots })}</h2>
      {signup.list.length === 0 ? <p className={ui.card}>{t('signup.listEmpty')}</p> : names(signup.list, 'signup-list')}
      {signup.waiting.length > 0 && (
        <>
          <h2 className={ui.h2}>{t('signup.waitingTitle')}</h2>
          {names(signup.waiting, 'signup-waiting')}
        </>
      )}

      {me.isAdmin && (
        <div className="mt-6 space-y-3">
          {detail.addable.length > 0 && (
            <ActionForm action={addToSignupAction} className={cx(ui.card, 'space-y-2')} showOk={false}>
              <input type="hidden" name="signupId" value={signup.id} />
              <label htmlFor="addPlayer" className={ui.label}>
                {t('signup.addPlayer')}
              </label>
              <div className="flex gap-2">
                <select id="addPlayer" name="playerId" className={ui.input}>
                  {detail.addable.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <SubmitButton kind="secondary" className="shrink-0">
                  {t('signup.add')}
                </SubmitButton>
              </div>
            </ActionForm>
          )}
          <EditSignup
            clubId={clubId}
            signupId={signup.id}
            values={{
              date: signup.date,
              start: signup.start,
              end: signup.end,
              venue: signup.venue,
              spots: signup.spots,
              deadline: signup.deadline,
            }}
          />
          <ActionForm action={copyToNextWeekAction}>
            <input type="hidden" name="clubId" value={clubId} />
            <input type="hidden" name="signupId" value={signup.id} />
            <SubmitButton kind="secondary" className="w-full">
              {t('signup.copyNextWeek')}
            </SubmitButton>
          </ActionForm>
          <ActionForm
            action={deleteSignupAction}
            confirm={t(detail.sessions.length > 0 ? 'signup.deleteConfirmSessions' : 'signup.deleteConfirm', {
              count: signup.list.length + signup.waiting.length,
            })}
            confirmLabel={t('signup.delete')}
            danger
          >
            <input type="hidden" name="signupId" value={signup.id} />
            <SubmitButton kind="danger" className="w-full">
              {t('signup.delete')}
            </SubmitButton>
          </ActionForm>
        </div>
      )}
    </main>
  )
}

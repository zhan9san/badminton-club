import Link from 'next/link'
import {
  addPlayerAction,
  approveExistingAction,
  approveNewAction,
  declineRequestAction,
} from '@/app/actions/clubs'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { cx, ui } from '@/components/ui'
import { dayLabel } from '@/lib/domain/signups'
import { listJoinRequests, listPlayers, type PlayerListItem } from '@/lib/server/clubs'
import { orNotFound } from '@/lib/server/pages'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import { playerTags } from '@/components/playerTags'


export default async function MembersPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const requests = orNotFound(() => listJoinRequests(ctx, viewer.accountId, clubId))
  await trackView('members', { clubId })
  const players = listPlayers(ctx, viewer.accountId, clubId)

  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>{t('members.title')}</h1>

      <h2 className={ui.h2}>{t('members.requests')}</h2>
      {requests.length === 0 ? (
        <p className={ui.muted}>{t('members.noRequests')}</p>
      ) : (
        <ul className="space-y-3">
          {requests.map((r) => (
            <li key={r.id} className={ui.card} data-testid="join-request">
              <p className="font-medium">
                {r.name} <span className="font-normal text-slate-500">· {r.email}</span>
              </p>
              {r.signup && (
                <p className="text-sm text-slate-600">
                  {t('members.wantsSignup', { time: `${dayLabel(r.signup.date, t)} ${r.signup.start}–${r.signup.end}` })}
                </p>
              )}
              {r.match && <p className="text-sm text-amber-700">{t('members.sameName', { name: r.match.name })}</p>}
              <div className="mt-3 space-y-3">
                {r.match && (
                  <ActionForm action={approveExistingAction}>
                    <input type="hidden" name="requestId" value={r.id} />
                    <input type="hidden" name="playerId" value={r.match.id} />
                    <SubmitButton className="w-full">{t('members.approveAs', { name: r.match.name })}</SubmitButton>
                  </ActionForm>
                )}
                <ActionForm action={approveNewAction} className="space-y-2">
                  <input type="hidden" name="requestId" value={r.id} />
                  <label htmlFor={`name-${r.id}`} className="sr-only">
                    {t('members.name')}
                  </label>
                  <input id={`name-${r.id}`} name="name" defaultValue={r.name} maxLength={20} className={ui.input} />
                  <SubmitButton kind={r.match ? 'secondary' : 'primary'} className="w-full">
                    {t('members.approveNew')}
                  </SubmitButton>
                </ActionForm>
                {r.candidates.length > 0 && (
                  <ActionForm action={approveExistingAction} className="space-y-2">
                    <input type="hidden" name="requestId" value={r.id} />
                    <label htmlFor={`existing-${r.id}`} className="sr-only">
                      {t('members.chooseExisting')}
                    </label>
                    <select id={`existing-${r.id}`} name="playerId" className={ui.input} defaultValue="">
                      <option value="" disabled>
                        {t('members.chooseExisting')}
                      </option>
                      {r.candidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <SubmitButton kind="secondary" className="w-full">
                      {t('members.approveExisting')}
                    </SubmitButton>
                  </ActionForm>
                )}
                <ActionForm action={declineRequestAction}>
                  <input type="hidden" name="requestId" value={r.id} />
                  <SubmitButton kind="danger" className="w-full">
                    {t('members.decline')}
                  </SubmitButton>
                </ActionForm>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className={ui.h2}>{t('members.players')}</h2>
      <ul className={ui.list} data-testid="players">
        {players.map((p) => (
          <li key={p.id}>
            <Link href={`/c/${clubId}/members/${p.id}`} className={ui.row} data-testid="player-row">
              <span className="min-w-0">
                <span className={cx('block font-medium', !p.active && 'text-slate-400')}>{p.name}</span>
                {p.email && <span className="block truncate text-xs text-slate-500">{p.email}</span>}
              </span>
              <span className="shrink-0 text-right text-sm text-slate-500">{playerTags(p, t)}</span>
            </Link>
          </li>
        ))}
      </ul>

      <h2 className={ui.h2}>{t('members.addPlayer')}</h2>
      <ActionForm action={addPlayerAction} className={cx(ui.card, 'space-y-3')} resetOnSuccess>
        <input type="hidden" name="clubId" value={clubId} />
        <div>
          <label htmlFor="new-name" className={ui.label}>
            {t('members.name')}
          </label>
          <input id="new-name" name="name" required maxLength={20} className={ui.input} />
        </div>
        <div>
          <label htmlFor="new-email" className={ui.label}>
            {t('members.emailOptional')}
          </label>
          <input id="new-email" name="email" type="email" className={ui.input} />
        </div>
        <SubmitButton className="w-full">{t('members.add')}</SubmitButton>
      </ActionForm>
    </main>
  )
}

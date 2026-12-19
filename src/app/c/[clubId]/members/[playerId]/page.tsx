import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  mergePlayersAction,
  removeMemberAction,
  renamePlayerAction,
  setAdminAction,
  setPlayerActiveAction,
  setPlayerEmailAction,
} from '@/app/actions/clubs'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { playerTags } from '@/components/playerTags'
import { cx, ui } from '@/components/ui'
import { listPlayers, mergePreview, playerDetail } from '@/lib/server/clubs'
import { orNotFound } from '@/lib/server/pages'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

export default async function PlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ clubId: string; playerId: string }>
  searchParams: Promise<{ mergeInto?: string }>
}) {
  const { clubId, playerId } = await params
  const { mergeInto } = await searchParams
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const player = orNotFound(() => playerDetail(ctx, viewer.accountId, playerId))
  if (player.clubId !== clubId) notFound()
  const others = listPlayers(ctx, viewer.accountId, clubId).filter((p) => p.id !== player.id)
  const preview = mergeInto ? orNotFound(() => mergePreview(ctx, viewer.accountId, player.id, mergeInto)) : null
  await trackView('player', { clubId })
  const accountText = (status: string) => t(status === 'account' ? 'merge.hasAccount' : 'merge.noAccount')

  return (
    <main className={ui.page}>
      <Link href={`/c/${clubId}/members`} className={cx(ui.link, 'text-sm')}>
        ‹ {t('members.title')}
      </Link>
      <h1 className="mt-2 text-xl font-semibold">{player.name}</h1>
      <p className={ui.muted} data-testid="player-tags">
        {playerTags(player, t)} · {t('player.matches', { count: player.matchCount })}
      </p>

      {preview ? (
        <section className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950" role="alertdialog">
          <p className="font-semibold">{t('merge.title', { source: preview.source.name, target: preview.target.name })}</p>
          <p className="mt-2">
            {t('merge.line', {
              name: preview.source.name,
              count: preview.source.matchCount,
              account: accountText(preview.source.status),
            })}
          </p>
          <p>
            {t('merge.line', {
              name: preview.target.name,
              count: preview.target.matchCount,
              account: accountText(preview.target.status),
            })}
          </p>
          {preview.problem ? (
            <p role="alert" className={ui.error}>
              {t(preview.problem)}
            </p>
          ) : (
            <>
              <p className="mt-2">
                {preview.source.status === 'account' || preview.target.status === 'account'
                  ? t('merge.afterAccount', { target: preview.target.name, count: preview.resultMatches })
                  : t('merge.after', { target: preview.target.name, count: preview.resultMatches })}
              </p>
              <p className="mt-1 font-medium">{t('merge.undo')}</p>
            </>
          )}
          <div className="mt-3 flex gap-2">
            <Link href={`/c/${clubId}/members/${player.id}`} className={cx(ui.button, ui.secondary)}>
              {t('common.cancel')}
            </Link>
            {!preview.problem && (
              <ActionForm action={mergePlayersAction}>
                <input type="hidden" name="clubId" value={clubId} />
                <input type="hidden" name="sourceId" value={preview.source.id} />
                <input type="hidden" name="targetId" value={preview.target.id} />
                <SubmitButton kind="danger">{t('merge.submit')}</SubmitButton>
              </ActionForm>
            )}
          </div>
        </section>
      ) : null}

      <ActionForm action={renamePlayerAction} className={cx(ui.card, 'mt-4 space-y-3')}>
        <input type="hidden" name="playerId" value={player.id} />
        <label htmlFor="name" className={ui.label}>
          {t('player.name')}
        </label>
        <div className="flex gap-2">
          <input id="name" name="name" defaultValue={player.name} maxLength={20} className={ui.input} />
          <SubmitButton className="shrink-0">{t('player.rename')}</SubmitButton>
        </div>
      </ActionForm>

      <div className={cx(ui.card, 'mt-3 space-y-2')}>
        <label htmlFor="email" className={ui.label}>
          {t('player.email')}
        </label>
        {player.status === 'account' ? (
          <>
            <p data-testid="player-email">{player.email}</p>
            <p className={ui.muted}>{t('player.emailLockedHint')}</p>
          </>
        ) : (
          <ActionForm action={setPlayerEmailAction} className="space-y-2">
            <input type="hidden" name="playerId" value={player.id} />
            <div className="flex gap-2">
              <input id="email" name="email" type="email" defaultValue={player.email ?? ''} className={ui.input} />
              <SubmitButton kind="secondary" className="shrink-0">
                {t('player.saveEmail')}
              </SubmitButton>
            </div>
            <p className={ui.muted}>{t('player.emailHint')}</p>
          </ActionForm>
        )}
      </div>

      <div className="mt-3 grid gap-2">
        {player.status === 'account' && (
          <ActionForm action={setAdminAction}>
            <input type="hidden" name="playerId" value={player.id} />
            <input type="hidden" name="admin" value={player.role === 'admin' ? '0' : '1'} />
            <SubmitButton kind="secondary" className="w-full">
              {player.role === 'admin' ? t('player.removeAdmin') : t('player.makeAdmin')}
            </SubmitButton>
          </ActionForm>
        )}
        <ActionForm action={setPlayerActiveAction}>
          <input type="hidden" name="playerId" value={player.id} />
          <input type="hidden" name="active" value={player.active ? '0' : '1'} />
          <SubmitButton kind="secondary" className="w-full">
            {player.active ? t('player.deactivate') : t('player.reactivate')}
          </SubmitButton>
        </ActionForm>
        {player.status === 'account' && (
          <ActionForm
            action={removeMemberAction}
            confirm={t('player.removeConfirm', { name: player.name })}
            confirmLabel={t('player.remove')}
            danger
          >
            <input type="hidden" name="playerId" value={player.id} />
            <SubmitButton kind="danger" className="w-full">
              {t('player.remove')}
            </SubmitButton>
          </ActionForm>
        )}
      </div>

      {others.length > 0 && (
        <form className={cx(ui.card, 'mt-4 space-y-2')} method="get">
          <label htmlFor="mergeInto" className={ui.label}>
            {t('merge.choose', { name: player.name })}
          </label>
          <div className="flex gap-2">
            <select id="mergeInto" name="mergeInto" className={ui.input} defaultValue={mergeInto ?? ''} required>
              <option value="" disabled>
                {t('player.mergeInto')}
              </option>
              {others.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="submit" className={cx(ui.button, ui.secondary, 'shrink-0')}>
              {t('merge.preview')}
            </button>
          </div>
        </form>
      )}
    </main>
  )
}

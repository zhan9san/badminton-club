import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteSessionAction, endSessionAction } from '@/app/actions/sessions'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { cx, ui } from '@/components/ui'
import { formatDiff, pairLabel } from '@/lib/domain/format'
import { orNotFound } from '@/lib/server/pages'
import { sessionDetail, type MatchView } from '@/lib/server/sessions'
import { getCtx, getT, requireViewer } from '@/lib/server/web'
import { signupHeading } from '../../signups/SignupActions'
import { EditSession } from './EditSession'
import { CorrectScore, ScorePanel, type ScoreTarget } from './ScoreForms'

export default async function SessionPage({ params }: { params: Promise<{ clubId: string; sessionId: string }> }) {
  const { clubId, sessionId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const detail = orNotFound(() => sessionDetail(ctx, viewer.accountId, sessionId))
  if (detail.session.clubId !== clubId) notFound()
  const { session, names, matches, standings, isAdmin } = detail
  const current = matches.find((m) => m.status === 'current') ?? null
  const finished = matches.filter((m) => m.status === 'finished').length
  const unplayed = matches.length - finished
  const active = session.status === 'active'
  const label = (team: string[]) => pairLabel(team, names)
  const target = (m: MatchView): ScoreTarget => ({
    id: m.id,
    version: m.version,
    labelA: label(m.teamA),
    labelB: label(m.teamB),
    scoreA: m.scoreA,
    scoreB: m.scoreB,
  })
  const statusText = (m: MatchView) => t(m.later ? 'status.later' : `status.${m.status}`)

  return (
    <main className={ui.page}>
      <h1 className="text-xl font-semibold">{session.title}</h1>
      <p className={cx(ui.muted, 'mb-1')}>
        {session.date} · {t('format.summary', { players: session.playerCount, matches: session.matchCount })}
      </p>
      {session.endsAt && <p className={cx(ui.muted, 'mb-1')}>{t('session.endsAt', { time: session.endsAt })}</p>}
      {session.signup && (
        <p className="mb-1">
          <Link href={`/c/${session.clubId}/signups/${session.signup.id}`} className={ui.link}>
            {t('session.fromSignup', { signup: signupHeading(session.signup, t) })}
          </Link>
        </p>
      )}
      {isAdmin && <EditSession sessionId={session.id} title={session.title} date={session.date} />}

      <section className={cx(ui.card, 'mt-4')} data-testid="current-match">
        {current ? (
          <>
            <p className="font-semibold">{t('session.current', { n: current.number, total: session.matchCount })}</p>
            <p className="mt-1">
              {label(current.teamA)} {t('common.vs')} {label(current.teamB)}
            </p>
          </>
        ) : (
          <p className="font-semibold">
            {t(session.endedAutomatically ? 'session.endedAutomatically' : 'session.completedNote')}
          </p>
        )}
        {isAdmin && (
          <div className="mt-4">
            <ScorePanel match={current ? target(current) : null} canPlayLater={active && unplayed > 1} />
          </div>
        )}
        {isAdmin && !active && (
          <Link
            href={`/c/${session.clubId}/sessions/new?from=${session.id}`}
            className={cx(ui.button, ui.primary, 'mt-3 w-full')}
          >
            {t('session.playAgain')}
          </Link>
        )}
        {isAdmin && active && finished > 0 && (
          <ActionForm
            action={endSessionAction}
            className="mt-3"
            confirm={t('session.endConfirm', { count: unplayed })}
            confirmLabel={t('session.end')}
            danger
          >
            <input type="hidden" name="sessionId" value={session.id} />
            <SubmitButton kind="danger" className="w-full">
              {t('session.end')}
            </SubmitButton>
          </ActionForm>
        )}
        {isAdmin && active && finished === 0 && (
          <ActionForm
            action={deleteSessionAction}
            className="mt-3"
            confirm={t('session.deleteConfirm')}
            confirmLabel={t('session.delete')}
            danger
          >
            <input type="hidden" name="sessionId" value={session.id} />
            <SubmitButton kind="danger" className="w-full">
              {t('session.delete')}
            </SubmitButton>
          </ActionForm>
        )}
      </section>

      <h2 className={ui.h2}>{t('session.allMatches')}</h2>
      <ol className={ui.list} data-testid="all-matches">
        {matches.map((m) => (
          <li key={m.id} className="px-4 py-3" data-testid="match-row" data-status={m.status}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm text-slate-500">
                  {t('session.matchRow', { n: m.number, status: statusText(m) })}
                </p>
                <p>
                  {label(m.teamA)}{' '}
                  {m.status === 'finished' ? (
                    <span className="mx-1 font-semibold tabular-nums">
                      {m.scoreA} : {m.scoreB}
                    </span>
                  ) : (
                    <span className="mx-1 text-slate-400">{t('common.vs')}</span>
                  )}{' '}
                  {label(m.teamB)}
                </p>
              </div>
            </div>
            {isAdmin && m.status === 'finished' && <CorrectScore match={target(m)} />}
          </li>
        ))}
      </ol>

      <h2 className={ui.h2}>
        {detail.standingsAfter
          ? t('session.standingsAfter', { n: detail.standingsAfter, total: session.matchCount })
          : t('standings.title')}
      </h2>
      {detail.standingsAfter ? (
        <table className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-left" data-testid="standings">
          <thead className="bg-slate-50 text-sm text-slate-500">
            <tr>
              <th className="px-3 py-2">{t('standings.rank')}</th>
              <th className="px-3 py-2">{t('standings.player')}</th>
              <th className="px-3 py-2 text-right">{t('standings.w')}</th>
              <th className="px-3 py-2 text-right">{t('standings.l')}</th>
              <th className="px-3 py-2 text-right">{t('standings.diff')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {standings.map((row) => (
              <tr key={row.playerId} data-testid="standing-row">
                <td className="px-3 py-2">{row.rank}</td>
                <td className="px-3 py-2">{names[row.playerId] ?? '?'}</td>
                <td className="px-3 py-2 text-right">{row.wins}</td>
                <td className="px-3 py-2 text-right">{row.losses}</td>
                <td className="px-3 py-2 text-right">{formatDiff(row.diff)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={ui.muted}>{t('session.noResults')}</p>
      )}
    </main>
  )
}

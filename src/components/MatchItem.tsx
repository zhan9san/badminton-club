import Link from 'next/link'
import { fromPlayerView, pairLabel } from '@/lib/domain/format'
import type { Translate } from '@/lib/i18n/messages'
import type { MatchView } from '@/lib/server/sessions'

// One match from the viewer's side: their pair first. Used by My Matches and My History.
export function MatchItem({
  match,
  names,
  myPlayerId,
  clubId,
  t,
  finished,
}: {
  match: MatchView
  names: Record<string, string>
  myPlayerId: string
  clubId: string
  t: Translate
  finished?: boolean
}) {
  const view = fromPlayerView(match, myPlayerId)
  const mine = pairLabel(view.myTeam, names)
  const theirs = pairLabel(view.opponents, names)
  return (
    <li>
      <Link href={`/c/${clubId}/sessions/${match.sessionId}`} className="block px-4 py-3" data-testid="match-item">
        {finished ? (
          <>
            <p className="text-sm text-slate-500">
              {match.date} · {match.sessionTitle} · {t('match.labelShort', { n: match.number })}
            </p>
            <p className="mt-1 font-medium">
              {mine}{' '}
              <span className="mx-1 tabular-nums">
                {view.myScore} : {view.opponentScore}
              </span>{' '}
              {theirs}
            </p>
            <p className={`mt-1 text-sm ${view.won ? 'text-emerald-700' : 'text-slate-600'}`}>
              {t('history.result', { result: view.won ? t('result.win') : t('result.loss') })}
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-500">
              {match.sessionTitle} · {match.date} · {t('match.label', { n: match.number, total: match.matchCount })}
            </p>
            <p className="mt-1 font-medium">{mine}</p>
            <p className="text-sm text-slate-500">{t('common.vs')}</p>
            <p className="font-medium">{theirs}</p>
            <p className="mt-1 text-sm">
              {t('match.status', {
                status: t(match.status === 'current' ? 'status.current' : match.later ? 'status.later' : 'status.pending'),
              })}
            </p>
          </>
        )}
      </Link>
    </li>
  )
}

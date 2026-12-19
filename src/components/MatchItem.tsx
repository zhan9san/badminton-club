import Link from 'next/link'
import { Fragment } from 'react'
import { fromPlayerView } from '@/lib/domain/format'
import type { Translate } from '@/lib/i18n/messages'
import type { MatchView } from '@/lib/server/sessions'
import { cx } from './ui'

// One finished match from the viewer's side, for My History: their pair first, with the result.
export function MatchItem({
  match,
  names,
  myPlayerId,
  clubId,
  t,
}: {
  match: MatchView
  names: Record<string, string>
  myPlayerId: string
  clubId: string
  t: Translate
}) {
  const view = fromPlayerView(match, myPlayerId)
  const pair = (ids: string[]) =>
    ids.map((id, index) => (
      <Fragment key={id}>
        {index > 0 && ' + '}
        <span className={id === myPlayerId ? 'text-emerald-700' : undefined}>{names[id] ?? '?'}</span>
      </Fragment>
    ))
  return (
    <li>
      <Link href={`/c/${clubId}/sessions/${match.sessionId}`} className="block px-4 py-3" data-testid="match-item">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-slate-500">
            {match.date} · {match.sessionTitle} · {t('match.labelShort', { n: match.number })}
          </p>
          <span
            className={cx(
              'shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold',
              view.won ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600',
            )}
          >
            {t(view.won ? 'result.win' : 'result.loss')}
          </span>
        </div>
        <p className="mt-1">
          <span className={view.won ? 'font-semibold' : 'text-slate-600'}>{pair(view.myTeam)}</span>{' '}
          <span className="mx-1 whitespace-nowrap tabular-nums">
            <span className={view.won ? 'font-bold' : 'text-slate-400'}>{view.myScore}</span>
            <span className="text-slate-300"> : </span>
            <span className={view.won ? 'text-slate-400' : 'font-bold'}>{view.opponentScore}</span>
          </span>{' '}
          <span className={view.won ? 'text-slate-600' : 'font-semibold'}>{pair(view.opponents)}</span>
        </p>
      </Link>
    </li>
  )
}

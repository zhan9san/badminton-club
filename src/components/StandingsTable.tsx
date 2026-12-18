import { formatDiff } from '@/lib/domain/format'
import type { StandingRow } from '@/lib/domain/standings'
import type { Translate } from '@/lib/i18n/messages'
import { cx } from './ui'

// A ranking: the viewer's own row is highlighted. A sign-up's standings also show matches
// played and mark the players who missed one of its sessions.
export function StandingsTable({
  rows,
  names,
  myPlayerId,
  t,
  played = false,
  missed = [],
}: {
  rows: StandingRow[]
  names: Record<string, string>
  myPlayerId: string
  t: Translate
  played?: boolean
  missed?: string[]
}) {
  const marked = new Set(missed)
  const num = 'px-3 py-2 text-right'
  return (
    <table className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-left" data-testid="standings">
      <thead className="bg-slate-50 text-sm text-slate-500">
        <tr>
          <th className="px-3 py-2">{t('standings.rank')}</th>
          <th className="px-3 py-2">{t('standings.player')}</th>
          {played && <th className={num}>{t('standings.p')}</th>}
          <th className={num}>{t('standings.w')}</th>
          <th className={num}>{t('standings.l')}</th>
          <th className={num}>{t('standings.diff')}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 tabular-nums">
        {rows.map((row) => {
          const me = row.playerId === myPlayerId
          return (
            <tr key={row.playerId} data-testid="standing-row" className={cx(me && 'bg-emerald-50')}>
              <td className="px-3 py-2">{row.rank}</td>
              <td className="px-3 py-2">
                {names[row.playerId] ?? '?'}
                {marked.has(row.playerId) && <span className="text-slate-400"> *</span>}
                {me && <span className="text-xs text-slate-500"> {t('standings.you')}</span>}
              </td>
              {played && <td className={num}>{row.played}</td>}
              <td className={num}>{row.wins}</td>
              <td className={num}>{row.losses}</td>
              <td className={num}>{formatDiff(row.diff)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

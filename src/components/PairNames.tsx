import { Fragment } from 'react'
import type { PlayerName } from './Versus'
import { cx } from './ui'

// The two players of a pair, one name per line, for lists of matches. Long names wrap inside
// their column. Screen readers still hear the names joined with a plus.
export function PairNames({ team, meId, className }: { team: PlayerName[]; meId?: string; className?: string }) {
  return (
    <span className={cx('block min-w-0 leading-snug break-words', className)} data-testid="pair">
      {team.map((player, index) => (
        <Fragment key={player.id}>
          {index > 0 && <span className="sr-only"> + </span>}
          <span className={cx('block', player.id === meId && 'font-semibold text-emerald-700')}>{player.name}</span>
        </Fragment>
      ))}
    </span>
  )
}

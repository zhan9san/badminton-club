import { Avatar } from './Avatar'
import { cx } from './ui'

export interface PlayerName {
  id: string
  name: string
}

// A match on its own: two pairs facing each other, each player with their circle. The viewer's
// own name stands out. `dark` is for the green card on Home.
export function Versus({
  a,
  b,
  meId,
  dark = false,
  vs,
}: {
  a: PlayerName[]
  b: PlayerName[]
  meId?: string | null
  dark?: boolean
  vs: string
}) {
  const side = (team: PlayerName[], right: boolean) => (
    <div className={cx('flex min-w-0 flex-1 flex-col gap-1.5', right && 'items-end')}>
      {team.map((player) => (
        <span key={player.id} className={cx('flex max-w-full items-center gap-2', right && 'flex-row-reverse')}>
          <Avatar name={player.name} size="sm" className={dark ? 'ring-2 ring-white/30' : undefined} />
          <span
            className={cx(
              'truncate',
              player.id === meId && (dark ? 'font-bold' : 'font-semibold text-emerald-700'),
            )}
          >
            {player.name}
          </span>
        </span>
      ))}
    </div>
  )
  return (
    <div className="flex items-center gap-3">
      {side(a, false)}
      <span
        className={cx(
          'shrink-0 rounded-full px-2 py-1 text-xs font-bold uppercase',
          dark ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500',
        )}
      >
        {vs}
      </span>
      {side(b, true)}
    </div>
  )
}

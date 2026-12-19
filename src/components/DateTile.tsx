import { dateTile } from '@/lib/domain/signups'
import type { Translate } from '@/lib/i18n/messages'
import { cx } from './ui'

// A sign-up's date at a glance: day of the week, the day in large type, and the month.
export function DateTile({ date, t, large = false }: { date: string; t: Translate; large?: boolean }) {
  const { weekday, day, month } = dateTile(date, t)
  return (
    <div
      aria-hidden
      className={cx(
        'flex shrink-0 flex-col items-center justify-center rounded-xl bg-emerald-50 text-emerald-700',
        large ? 'w-16 py-2.5' : 'w-14 py-2',
      )}
    >
      <span className="text-[11px] font-semibold uppercase">{weekday}</span>
      <span className={cx('leading-none font-bold tabular-nums', large ? 'text-3xl' : 'text-2xl')}>{day}</span>
      <span className="text-[11px] font-medium">{month}</span>
    </div>
  )
}

// One segment per spot, filled for each player signed up.
export function SpotsBar({ filled, spots, className }: { filled: number; spots: number; className?: string }) {
  return (
    <div aria-hidden className={cx('flex gap-1', className)}>
      {Array.from({ length: spots }, (_, i) => (
        <span key={i} className={cx('h-1.5 flex-1 rounded-full', i < filled ? 'bg-emerald-500' : 'bg-slate-200')} />
      ))}
    </div>
  )
}

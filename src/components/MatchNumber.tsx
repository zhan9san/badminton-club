import { cx } from './ui'

// A match's number in a small circle, filled green for the match being played.
export function MatchNumber({ number, status }: { number: number; status: 'pending' | 'current' | 'finished' }) {
  return (
    <span
      className={cx(
        'inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
        status === 'current'
          ? 'bg-emerald-600 text-white'
          : status === 'finished'
            ? 'bg-slate-100 text-slate-500'
            : 'border border-slate-200 text-slate-400',
      )}
    >
      {number}
    </span>
  )
}

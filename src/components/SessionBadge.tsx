import type { Translate } from '@/lib/i18n/messages'
import { cx } from './ui'

const LABEL = {
  active: 'sessions.active',
  waiting: 'sessions.waiting',
  completed: 'sessions.completed',
} as const

const STYLE = {
  active: 'bg-emerald-50 text-emerald-700',
  waiting: 'bg-amber-50 text-amber-800',
  completed: 'bg-slate-100 text-slate-600',
} as const

// Whether a session is being played, up next or completed, as a small coloured label.
export function SessionBadge({ status, t }: { status: keyof typeof LABEL; t: Translate }) {
  return (
    <span
      className={cx('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold', STYLE[status])}
      data-testid="session-status"
    >
      {status === 'active' && <span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />}
      {t(LABEL[status])}
    </span>
  )
}

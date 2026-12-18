import type { Translate } from '@/lib/i18n/messages'
import { ui } from './ui'

const LABEL = {
  active: 'sessions.active',
  waiting: 'sessions.waiting',
  completed: 'sessions.completed',
} as const

// Whether a session is being played, up next or completed.
export function SessionBadge({ status, t }: { status: keyof typeof LABEL; t: Translate }) {
  const style =
    status === 'active'
      ? 'rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800'
      : status === 'waiting'
        ? 'rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900'
        : ui.badge
  return (
    <span className={style} data-testid="session-status">
      {t(LABEL[status])}
    </span>
  )
}

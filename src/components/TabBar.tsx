'use client'

import { CalendarDays, CircleUserRound, ClipboardList, House, Swords, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { tabOf, type TabKey } from '@/lib/domain/tabs'
import type { MessageKey } from '@/lib/i18n/messages'
import { useT } from './I18nProvider'
import { cx } from './ui'

const TABS: { key: TabKey; label: MessageKey; icon: LucideIcon; path: string }[] = [
  { key: 'home', label: 'tab.home', icon: House, path: '' },
  { key: 'matches', label: 'tab.matches', icon: Swords, path: '/matches' },
  { key: 'signups', label: 'tab.signups', icon: ClipboardList, path: '/signups' },
  { key: 'sessions', label: 'tab.sessions', icon: CalendarDays, path: '/sessions' },
  { key: 'me', label: 'tab.me', icon: CircleUserRound, path: '/me' },
]

// The tab bar at the bottom of every screen once the user is in a club.
export function TabBar({ clubId }: { clubId: string }) {
  const { t } = useT()
  const current = tabOf(usePathname(), clubId)
  return (
    <nav
      aria-label={t('tab.label')}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white"
      style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
      data-testid="tab-bar"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 pt-1">
        {TABS.map(({ key, label, icon: Icon, path }) => {
          const on = key === current
          return (
            <Link
              key={key}
              href={`/c/${clubId}${path}`}
              aria-current={on ? 'page' : undefined}
              className={cx(
                'flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium',
                on ? 'text-emerald-600' : 'text-slate-500',
              )}
            >
              <Icon aria-hidden className="size-6" strokeWidth={on ? 2.25 : 1.75} />
              {t(label)}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

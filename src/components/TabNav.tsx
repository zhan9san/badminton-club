import Link from 'next/link'
import type { ReactNode } from 'react'
import { cx } from './ui'

export interface TabLink {
  key: string
  label: string
  href: string
  count?: string
  icon?: ReactNode
}

// The row of tabs under a page's header. Switching tabs replaces the history entry, so Back
// leaves the page instead of stepping through its tabs.
export function TabNav({ label, items, current }: { label: string; items: TabLink[]; current: string }) {
  return (
    <nav aria-label={label} className="mt-4 grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-slate-200/70 p-1" data-testid="tabs">
      {items.map((item) => {
        const on = item.key === current
        return (
          <Link
            key={item.key}
            href={item.href}
            replace
            scroll={false}
            aria-current={on ? 'page' : undefined}
            className={cx(
              'flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-center text-sm',
              on ? 'bg-white font-semibold text-emerald-700 shadow-sm' : 'font-medium text-slate-500',
            )}
          >
            {item.icon}
            {item.label}
            {item.count && (
              <span
                className={cx(
                  'rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums',
                  on ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600',
                )}
              >
                {item.count}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

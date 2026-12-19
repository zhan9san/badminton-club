'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { cx } from './ui'

export interface TabItem<K extends string> {
  key: K
  label: string
  count?: string
  icon?: ReactNode
  panel: ReactNode
}

// A two- or three-part switch under a page's header, and the open tab's content. Each tab is a link with
// ?tab=..., so going back to the page or sharing its link keeps the tab; switching tabs replaces
// the history entry, so Back leaves the page instead of stepping through its tabs.
// Without ?tab=, the page opens on `fallback`, and stays there while it refreshes: when the
// session ends under an admin's eyes, they keep the message that says so instead of being moved.
export function Tabs<K extends string>({
  label,
  base,
  items,
  chosen,
  fallback,
}: {
  label: string
  base: string
  items: TabItem<K>[]
  chosen: K | null
  fallback: K
}) {
  const [opened] = useState(fallback)
  const current = chosen ?? opened
  return (
    <>
      <nav aria-label={label} className="mt-4 grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-slate-200/70 p-1" data-testid="tabs">
        {items.map((item) => {
          const on = item.key === current
          return (
            <Link
              key={item.key}
              href={`${base}?tab=${item.key}`}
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
      {items.find((item) => item.key === current)?.panel}
    </>
  )
}

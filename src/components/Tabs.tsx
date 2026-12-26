'use client'

import { useState, type ReactNode } from 'react'
import { TabNav } from './TabNav'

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
      <TabNav label={label} items={items.map(({ panel: _panel, ...item }) => ({ ...item, href: `${base}?tab=${item.key}` }))} current={current} />
      {items.find((item) => item.key === current)?.panel}
    </>
  )
}

import type { ReactNode } from 'react'
import type { Viewer } from '@/lib/server/auth'
import { platformCounts } from '@/lib/server/users'
import { getCtx, getT } from '@/lib/server/web'
import { TabNav } from './TabNav'
import { cx, ui } from './ui'

// The title and tabs shared by the platform owner's pages, with the open tab's button, if any.
export async function PlatformHeader({
  viewer,
  tab,
  children,
}: {
  viewer: Viewer
  tab: 'users' | 'clubs' | 'usage'
  children?: ReactNode
}) {
  const { t } = await getT()
  const counts = platformCounts(await getCtx(), viewer)
  return (
    <>
      <div className={cx(ui.titleRow, 'mb-0 min-h-11')}>
        <h1 className={ui.title}>{t('platform.title')}</h1>
        {children}
      </div>
      <TabNav
        label={t('platform.title')}
        current={tab}
        items={[
          { key: 'users', label: t('users.title'), href: '/platform/users', count: String(counts.users) },
          { key: 'clubs', label: t('platform.clubs'), href: '/platform/clubs', count: String(counts.clubs) },
          { key: 'usage', label: t('usage.title'), href: '/platform/usage' },
        ]}
      />
    </>
  )
}

import Link from 'next/link'
import { cx, ui } from '@/components/ui'
import { getT } from '@/lib/server/web'

export default async function NotFound() {
  const { t } = await getT()
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>{t('notFound.title')}</h1>
      <Link href="/" className={cx(ui.button, ui.primary)}>
        {t('notFound.home')}
      </Link>
    </main>
  )
}

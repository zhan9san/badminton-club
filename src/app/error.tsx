'use client'

import { useEffect } from 'react'
import { useT } from '@/components/I18nProvider'
import { cx, ui } from '@/components/ui'

// Shown instead of a page that failed, in the reader's language. A full reload is the
// sure way back, also when the app was updated while the page was open.
export default function ErrorPage({ error }: { error: unknown }) {
  const { t } = useT()
  useEffect(() => console.error(error), [error])
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>{t('error.title')}</h1>
      <p className="mb-4">{t('error.text')}</p>
      <div className="flex gap-2">
        <button type="button" className={cx(ui.button, ui.primary)} onClick={() => window.location.reload()}>
          {t('error.reload')}
        </button>
        <a href="/" className={cx(ui.button, ui.secondary)}>
          {t('notFound.home')}
        </a>
      </div>
    </main>
  )
}

import Script from 'next/script'
import { redirect } from 'next/navigation'
import { TopBar } from '@/components/TopBar'
import { ui } from '@/components/ui'
import { config } from '@/lib/server/config'
import { getT, getViewer, safeNext } from '@/lib/server/web'
import { LoginForm } from './LoginForm'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const target = safeNext(next)
  if (await getViewer()) redirect(target)
  const { t } = await getT()
  const siteKey = config().turnstileSiteKey
  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <h1 className={ui.h1}>{t('login.title')}</h1>
        <div className={ui.card}>
          <LoginForm next={target} siteKey={siteKey} />
        </div>
        <p className={`${ui.muted} mt-4`}>{t('login.hint')}</p>
      </main>
      {siteKey && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />}
    </>
  )
}

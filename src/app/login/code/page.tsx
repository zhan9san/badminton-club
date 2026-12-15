import Script from 'next/script'
import { redirect } from 'next/navigation'
import { TopBar } from '@/components/TopBar'
import { ui } from '@/components/ui'
import { normalizeEmail } from '@/lib/domain/email'
import { config } from '@/lib/server/config'
import { getT, getViewer, safeNext } from '@/lib/server/web'
import { CodeForm } from './CodeForm'

export default async function CodePage({ searchParams }: { searchParams: Promise<{ email?: string; next?: string }> }) {
  const params = await searchParams
  const next = safeNext(params.next)
  if (await getViewer()) redirect(next)
  const email = normalizeEmail(params.email)
  if (!email) redirect('/login')
  const { t } = await getT()
  const siteKey = config().turnstileSiteKey
  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <h1 className={ui.h1}>{t('code.title')}</h1>
        <p className="mb-4 text-slate-700">{t('code.sent', { email })}</p>
        <div className={ui.card}>
          <CodeForm email={email} next={next} siteKey={siteKey} />
        </div>
      </main>
      {siteKey && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />}
    </>
  )
}

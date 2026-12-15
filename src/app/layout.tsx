import type { Metadata, Viewport } from 'next'
import { I18nProvider } from '@/components/I18nProvider'
import { getLang } from '@/lib/server/web'
import { t } from '@/lib/i18n/messages'
import './globals.css'

// Every page depends on who is logged in and their language.
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang()
  return { title: t(lang, 'app.name') }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#059669',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang()
  return (
    <html lang={lang === 'zh' ? 'zh-CN' : 'en'}>
      <body className="min-h-screen antialiased">
        <I18nProvider lang={lang}>{children}</I18nProvider>
      </body>
    </html>
  )
}

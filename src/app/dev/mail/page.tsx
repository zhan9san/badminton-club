import { notFound } from 'next/navigation'
import { ui } from '@/components/ui'
import { devMailEnabled, recentDevEmails } from '@/lib/server/devMail'
import { getCtx } from '@/lib/server/web'

// Local inbox: emails are stored here instead of being sent when MAIL_MODE=dev.
export default async function DevMailPage() {
  const ctx = await getCtx()
  if (!devMailEnabled(ctx)) notFound()
  const emails = recentDevEmails(ctx)
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>Local inbox (development only)</h1>
      {emails.length === 0 && <p className={ui.muted}>No emails yet.</p>}
      <ul className="space-y-3">
        {emails.map((mail) => (
          <li key={mail.id} className={ui.card}>
            <p className={ui.muted}>
              To {mail.to_email} · {new Date(mail.created_at).toLocaleString()}
            </p>
            <p className="font-medium">{mail.subject}</p>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-sm">{mail.body}</pre>
          </li>
        ))}
      </ul>
    </main>
  )
}

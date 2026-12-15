import type { Ctx } from './context'
import { AppError } from './errors'
import { run } from './db'

export interface Mail {
  to: string
  subject: string
  text: string
}

export async function sendMail(ctx: Ctx, mail: Mail, fetchImpl: typeof fetch = fetch): Promise<void> {
  if (ctx.config.mailMode === 'dev') {
    run(
      ctx.db,
      'INSERT INTO dev_emails (to_email, subject, body, created_at) VALUES (?, ?, ?, ?)',
      mail.to,
      mail.subject,
      mail.text,
      ctx.now,
    )
    if (process.env.NODE_ENV !== 'test' && !process.env.QUIET_DEV_MAIL) {
      console.log(`\n[dev mail] to ${mail.to}\n${mail.subject}\n${mail.text}\n`)
    }
    return
  }
  if (!ctx.config.resendApiKey) throw new AppError('mail.failed')
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ctx.config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: ctx.config.mailFrom, to: [mail.to], subject: mail.subject, text: mail.text }),
  })
  if (!response.ok) throw new AppError('mail.failed')
}

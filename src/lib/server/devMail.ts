import type { Ctx } from './context'
import { all, get } from './db'

export interface DevEmail {
  id: number
  to_email: string
  subject: string
  body: string
  created_at: number
}

export function devMailEnabled(ctx: Ctx): boolean {
  return ctx.config.mailMode === 'dev'
}

export function recentDevEmails(ctx: Ctx, limit = 50): DevEmail[] {
  return all<DevEmail>(ctx.db, 'SELECT * FROM dev_emails ORDER BY id DESC LIMIT ?', limit)
}

export function latestDevEmail(ctx: Ctx, to: string): DevEmail | undefined {
  return get<DevEmail>(ctx.db, 'SELECT * FROM dev_emails WHERE to_email = ? ORDER BY id DESC LIMIT 1', to)
}

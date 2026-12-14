import { normalizeEmail } from '@/lib/domain/email'
import { devMailEnabled, latestDevEmail } from '@/lib/server/devMail'
import { getCtx } from '@/lib/server/web'

export async function GET(request: Request) {
  const ctx = await getCtx()
  if (!devMailEnabled(ctx)) return new Response('Not found', { status: 404 })
  const to = normalizeEmail(new URL(request.url).searchParams.get('to'))
  const mail = latestDevEmail(ctx, to)
  return Response.json(mail ?? null)
}

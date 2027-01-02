import { logStuckCheck } from '@/lib/server/humanCheck'

// The login pages report here when the human check gets stuck in the browser.
export async function POST(request: Request) {
  const params = new URL(request.url).searchParams
  logStuckCheck({
    reason: params.get('reason'),
    code: params.get('code'),
    userAgent: request.headers.get('user-agent'),
    country: request.headers.get('cf-ipcountry'),
  })
  return new Response(null, { status: 204 })
}

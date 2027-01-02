import type { Config } from './config'

// Cloudflare Turnstile. When no secret key is configured (local use), the check is skipped.
// Each refusal is logged with its reason, never with the email or the network address.
export async function verifyHumanCheck(
  config: Config,
  token: string | null | undefined,
  ip: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!config.turnstileSecretKey) return true
  if (!token) {
    console.warn('Human check refused: sent without a pass')
    return false
  }
  try {
    const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: config.turnstileSecretKey, response: token, remoteip: ip }),
    })
    const data = (await response.json()) as { success?: boolean; 'error-codes'?: string[] }
    if (data.success === true) return true
    console.warn(`Human check refused: ${data['error-codes']?.join(', ') || 'no reason given'}`)
    return false
  } catch (error) {
    console.error('Human check could not reach Cloudflare', error)
    return false
  }
}

const HOUR = 60 * 60 * 1000
const REPORTS_PER_HOUR = 200
let reports = { since: 0, count: 0 }

// Logs that a check got stuck in someone's browser. Anyone can send such a report, so only
// known values are logged, and only so many an hour.
export function logStuckCheck(
  report: { reason: string | null; code: string | null; userAgent: string | null; country: string | null },
  now = Date.now(),
): boolean {
  if (!['script', 'slow', 'error'].includes(report.reason ?? '')) return false
  if (now - reports.since >= HOUR) reports = { since: now, count: 0 }
  if (++reports.count > REPORTS_PER_HOUR) return false
  const code = /^\d{1,10}$/.test(report.code ?? '') ? report.code : '-'
  const country = /^[A-Z][A-Z0-9]$/.test(report.country ?? '') ? report.country : '-'
  const browser = JSON.stringify((report.userAgent ?? '').slice(0, 300))
  console.warn(`Human check stuck: reason=${report.reason} code=${code} country=${country} browser=${browser}`)
  return true
}

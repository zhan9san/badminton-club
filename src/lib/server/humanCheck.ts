import type { Config } from './config'

// Cloudflare Turnstile. When no secret key is configured (local use), the check is skipped.
export async function verifyHumanCheck(
  config: Config,
  token: string | null | undefined,
  ip: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!config.turnstileSecretKey) return true
  if (!token) return false
  try {
    const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: config.turnstileSecretKey, response: token, remoteip: ip }),
    })
    const data = (await response.json()) as { success?: boolean }
    return data.success === true
  } catch {
    return false
  }
}

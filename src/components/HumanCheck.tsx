'use client'

import { useEffect, useRef } from 'react'
import { useT } from './I18nProvider'

interface TurnstileApi {
  render(container: HTMLElement, options: { sitekey: string; language?: string }): string | undefined
  reset(widgetId: string): void
  remove(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

// "explicit": Cloudflare's script only draws the boxes this component asks for.
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let loading: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not load')))
    script.onerror = () => {
      loading = null // try again next time a box appears
      script.remove()
      reject(new Error('Turnstile did not load'))
    }
    document.head.appendChild(script)
  })
  return loading
}

// Cloudflare Turnstile, the check that a person and not a script asks for a login code.
// The box is drawn whenever it appears, such as on the resend button once its countdown ends.
// The server uses up a check's pass even when the request then fails, for example because a
// code was sent less than a minute ago, so each submit gets the box a fresh check.
export function HumanCheck({ siteKey }: { siteKey: string }) {
  const { lang } = useT()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = ref.current
    if (!container) return
    let active = true
    let widgetId: string | undefined
    loadTurnstile()
      .then((turnstile) => {
        if (active) widgetId = turnstile.render(container, { sitekey: siteKey, language: lang === 'zh' ? 'zh-cn' : 'en' })
      })
      // Without the box there is no pass, and the server asks to complete the check.
      .catch(() => {})

    // The form has read the pass by the time this runs.
    const form = container.closest('form')
    const freshCheck = () =>
      setTimeout(() => {
        if (active && widgetId) window.turnstile?.reset(widgetId)
      })
    form?.addEventListener('submit', freshCheck)
    return () => {
      active = false
      form?.removeEventListener('submit', freshCheck)
      if (widgetId) window.turnstile?.remove(widgetId)
    }
  }, [siteKey, lang])

  // Keeps the space of Cloudflare's box, so the button below doesn't jump when it appears.
  return <div ref={ref} className="min-h-[65px]" />
}

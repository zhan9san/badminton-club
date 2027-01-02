'use client'

import { RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useT } from './I18nProvider'
import { cx, ui } from './ui'

interface TurnstileOptions {
  sitekey: string
  language?: string
  callback?: () => void
  'error-callback'?: (code?: string) => void
  'expired-callback'?: () => void
  'before-interactive-callback'?: () => void
  'after-interactive-callback'?: () => void
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileOptions): string | undefined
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
// How long a check may take before the user is offered another try.
const SLOW_AFTER = 10_000

let loading: { script: HTMLScriptElement; api: Promise<TurnstileApi> } | null = null

// Gives up on a script that has not arrived, so the next box asks for it again.
function forgetScript(script = loading?.script) {
  script?.remove()
  if (loading?.script === script) loading = null
}

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!loading) {
    const script = document.createElement('script')
    const api = new Promise<TurnstileApi>((resolve, reject) => {
      const failed = () => {
        forgetScript(script)
        reject(new Error('Turnstile did not load'))
      }
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : failed())
      script.onerror = failed
    })
    script.src = SCRIPT_URL
    script.async = true
    loading = { script, api }
    document.head.appendChild(script)
  }
  return loading.api
}

// Tells the server's log that a check got stuck, which it cannot see by itself.
function report(reason: 'script' | 'slow' | 'error', code = '') {
  navigator.sendBeacon?.(`/api/human-check?${new URLSearchParams({ reason, code })}`)
}

// Cloudflare Turnstile, the check that a person and not a script asks for a login code.
// The box is drawn whenever it appears, such as on the resend button once its countdown ends.
// The server uses up a check's pass even when the request then fails, for example because a
// code was sent less than a minute ago, so each submit gets the box a fresh check.
// A check that fails or takes too long gets a notice with a Try again button below the box;
// the box stays, since a slow check can still pass.
export function HumanCheck({ siteKey }: { siteKey: string }) {
  const { lang, t } = useT()
  const ref = useRef<HTMLDivElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    const container = ref.current
    if (!container) return
    let active = true
    let widgetId: string | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let reported = false

    const showStuck = (reason: 'script' | 'slow' | 'error', code?: string) => {
      if (!active) return
      clearTimeout(timer)
      setStuck(true)
      if (!reported) report(reason, code)
      reported = true
    }
    const startTimer = () => {
      clearTimeout(timer)
      if (active) timer = setTimeout(() => showStuck('slow'), SLOW_AFTER)
    }
    // It passed, or it waits for the user to tick the box: nothing is stuck.
    const notStuck = () => {
      clearTimeout(timer)
      if (active) setStuck(false)
    }

    startTimer()
    loadTurnstile().then(
      (turnstile) => {
        if (!active) return
        widgetId = turnstile.render(container, {
          sitekey: siteKey,
          language: lang === 'zh' ? 'zh-cn' : 'en',
          callback: notStuck,
          'error-callback': (code) => showStuck('error', code),
          'expired-callback': startTimer,
          'before-interactive-callback': notStuck,
          'after-interactive-callback': startTimer,
        })
      },
      () => showStuck('script'),
    )

    // The form has read the pass by the time this runs.
    const form = container.closest('form')
    const freshCheck = () =>
      setTimeout(() => {
        if (!active || !widgetId) return
        startTimer()
        window.turnstile?.reset(widgetId)
      })
    form?.addEventListener('submit', freshCheck)
    return () => {
      active = false
      clearTimeout(timer)
      form?.removeEventListener('submit', freshCheck)
      if (widgetId) window.turnstile?.remove(widgetId)
    }
  }, [siteKey, lang, attempt])

  function tryAgain() {
    if (!window.turnstile) forgetScript()
    setStuck(false)
    setAttempt(attempt + 1)
  }

  return (
    <div>
      {/* Keeps the space of Cloudflare's box, so the button below doesn't jump when it appears. */}
      <div ref={ref} className="min-h-[65px]" />
      {stuck && (
        <div role="status" className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p>{t('human.stuck')}</p>
          <button type="button" className={cx(ui.button, ui.secondary, 'mt-3 gap-2')} onClick={tryAgain}>
            <RefreshCw aria-hidden className="size-5" />
            {t('human.retry')}
          </button>
        </div>
      )}
    </div>
  )
}

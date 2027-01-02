'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { resendLoginCodeAction, verifyCodeAction } from '@/app/actions/auth'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { HumanCheck } from '@/components/HumanCheck'
import { useT } from '@/components/I18nProvider'
import { ui } from '@/components/ui'

const WAIT_SECONDS = 60

export function CodeForm({ email, next, siteKey }: { email: string; next: string; siteKey: string | null }) {
  const { t } = useT()
  const [left, setLeft] = useState(WAIT_SECONDS)

  useEffect(() => {
    if (left <= 0) return
    const timer = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [left])

  const time = `0:${String(left).padStart(2, '0')}`
  return (
    <div className="space-y-6">
      <ActionForm action={verifyCodeAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <div>
          <label htmlFor="code" className={ui.label}>
            {t('code.label')}
          </label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={7}
            required
            autoFocus
            className={`${ui.input} text-center text-2xl tracking-[0.4em]`}
          />
        </div>
        <SubmitButton className="w-full">{t('code.submit')}</SubmitButton>
      </ActionForm>
      <ActionForm action={resendLoginCodeAction} onDone={(state) => !state.error && setLeft(WAIT_SECONDS)}>
        <input type="hidden" name="email" value={email} />
        {siteKey && left <= 0 && (
          <div className="mb-4">
            <HumanCheck siteKey={siteKey} />
          </div>
        )}
        <SubmitButton kind="secondary" className="w-full" disabled={left > 0}>
          {left > 0 ? t('code.resendIn', { time }) : t('code.resend')}
        </SubmitButton>
      </ActionForm>
      <Link href={`/login?next=${encodeURIComponent(next)}`} className={ui.link}>
        {t('code.otherEmail')}
      </Link>
    </div>
  )
}

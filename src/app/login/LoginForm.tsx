'use client'

import { useState } from 'react'
import { passwordLoginAction, sendLoginCodeAction } from '@/app/actions/auth'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { HumanCheck } from '@/components/HumanCheck'
import { useT } from '@/components/I18nProvider'
import { ui } from '@/components/ui'

export function LoginForm({ next, siteKey }: { next: string; siteKey: string | null }) {
  const { t } = useT()
  const [mode, setMode] = useState<'code' | 'password'>('code')
  const [email, setEmail] = useState('')

  const emailField = (
    <div>
      <label htmlFor="email" className={ui.label}>
        {t('login.email')}
      </label>
      <input
        id="email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className={ui.input}
      />
    </div>
  )

  return (
    <div className="space-y-4">
      {mode === 'code' ? (
        <ActionForm action={sendLoginCodeAction} className="space-y-4">
          <input type="hidden" name="next" value={next} />
          {emailField}
          {siteKey && <HumanCheck siteKey={siteKey} />}
          <SubmitButton className="w-full">{t('login.sendCode')}</SubmitButton>
        </ActionForm>
      ) : (
        <ActionForm action={passwordLoginAction} className="space-y-4">
          <input type="hidden" name="next" value={next} />
          {emailField}
          <div>
            <label htmlFor="password" className={ui.label}>
              {t('login.password')}
            </label>
            <input id="password" name="password" type="password" autoComplete="current-password" required className={ui.input} />
          </div>
          <SubmitButton className="w-full">{t('login.submitPassword')}</SubmitButton>
        </ActionForm>
      )}
      <button type="button" className={ui.link} onClick={() => setMode(mode === 'code' ? 'password' : 'code')}>
        {mode === 'code' ? t('login.usePassword') : t('login.useCode')}
      </button>
    </div>
  )
}

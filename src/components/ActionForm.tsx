'use client'

import { unstable_rethrow } from 'next/navigation'
import { createContext, useContext, useRef, useState, useTransition, type ReactNode } from 'react'
import type { ActionState } from '@/lib/server/web'
import { useT } from './I18nProvider'
import { cx, ui } from './ui'

const PendingContext = createContext(false)

export type FormAction = (state: ActionState | null, form: FormData) => Promise<ActionState>

interface Props {
  action: FormAction
  children: ReactNode
  className?: string
  confirm?: ReactNode
  confirmLabel?: string
  danger?: boolean
  showOk?: boolean
  resetOnSuccess?: boolean
  /** Return true when the result was handled, so the form does not show it. */
  onDone?: (state: ActionState) => boolean | void
}

// A form that calls a server action, shows its error or success message, and can ask for confirmation first.
export function ActionForm({
  action,
  children,
  className,
  confirm,
  confirmLabel,
  danger,
  showOk = true,
  resetOnSuccess,
  onDone,
}: Props) {
  const { t } = useT()
  const [state, setState] = useState<ActionState | null>(null)
  const [asking, setAsking] = useState(false)
  const [pending, startTransition] = useTransition()
  const formRef = useRef<HTMLFormElement>(null)

  function submit() {
    const data = new FormData(formRef.current!)
    startTransition(async () => {
      let result: ActionState
      try {
        result = (await action(state, data)) ?? {}
      } catch (error) {
        // The request failed: no connection, the app restarting for an update, or a page
        // older than the running version. Say so and keep what was entered, so a second
        // tap can send it. Redirects and "not found" are errors too, and go through.
        unstable_rethrow(error)
        console.error(error)
        result = { error: t('common.failed') }
      }
      const handled = onDone?.(result)
      setState(handled ? null : result)
      if (resetOnSuccess && !result.error) formRef.current?.reset()
    })
  }

  return (
    <form
      ref={formRef}
      className={className}
      data-confirm={confirm ? '' : undefined}
      onSubmit={(event) => {
        event.preventDefault()
        if (pending) return
        if (confirm && !asking) {
          setAsking(true)
          setState(null)
          return
        }
        setAsking(false)
        submit()
      }}
    >
      <PendingContext.Provider value={pending}>{children}</PendingContext.Provider>
      {asking && (
        <div role="alertdialog" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <div className="whitespace-pre-line">{confirm}</div>
          <div className="mt-3 flex gap-2">
            <button type="button" className={cx(ui.button, ui.secondary)} onClick={() => setAsking(false)}>
              {t('common.cancel')}
            </button>
            <button type="submit" className={cx(ui.button, danger ? 'bg-red-600 text-white' : ui.primary)}>
              {confirmLabel ?? t('common.confirm')}
            </button>
          </div>
        </div>
      )}
      {state?.error && (
        <p role="alert" className={ui.error}>
          {state.error}
        </p>
      )}
      {showOk && state?.ok && (
        <p role="status" className={ui.ok}>
          {state.ok}
        </p>
      )}
    </form>
  )
}

export function SubmitButton({
  children,
  kind = 'primary',
  className,
  disabled,
  pendingLabel,
}: {
  children: ReactNode
  kind?: 'primary' | 'secondary' | 'danger'
  className?: string
  disabled?: boolean
  /** Shown instead of the label while the form is being sent. */
  pendingLabel?: string
}) {
  const pending = useContext(PendingContext)
  return (
    <button type="submit" disabled={pending || disabled} className={cx(ui.button, ui[kind], className)}>
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  )
}

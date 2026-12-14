'use client'

import { useState } from 'react'
import { editSessionAction } from '@/app/actions/sessions'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { useT } from '@/components/I18nProvider'
import { cx, ui } from '@/components/ui'

export function EditSession({ sessionId, title, date }: { sessionId: string; title: string; date: string }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button type="button" className={cx(ui.link, 'text-sm')} onClick={() => setOpen(true)}>
        {t('session.edit')}
      </button>
    )
  }
  return (
    <ActionForm action={editSessionAction} className={cx(ui.card, 'mt-2 space-y-3')} onDone={(s) => void (!s.error && setOpen(false))}>
      <input type="hidden" name="sessionId" value={sessionId} />
      <div>
        <label htmlFor="title" className={ui.label}>
          {t('newSession.name')}
        </label>
        <input id="title" name="title" defaultValue={title} maxLength={40} className={ui.input} />
      </div>
      <div>
        <label htmlFor="date" className={ui.label}>
          {t('newSession.date')}
        </label>
        <input id="date" name="date" type="date" defaultValue={date} className={ui.input} />
      </div>
      <div className="flex gap-2">
        <button type="button" className={cx(ui.button, ui.secondary)} onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </button>
        <SubmitButton>{t('common.save')}</SubmitButton>
      </div>
    </ActionForm>
  )
}

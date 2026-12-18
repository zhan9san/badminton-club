'use client'

import Link from 'next/link'
import { useState } from 'react'
import { cloneSessionAction } from '@/app/actions/sessions'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { useT } from '@/components/I18nProvider'
import { cx, ui } from '@/components/ui'

// Clone Session: one tap. A clone that waits up next is announced here with a link, and the
// administrator stays to clone again or keep scoring; one that started at once opens.
export function CloneSession({
  clubId,
  sessionId,
  primary,
  className = 'mt-3',
}: {
  clubId: string
  sessionId: string
  primary: boolean
  className?: string
}) {
  const { t } = useT()
  const [made, setMade] = useState<{ id: string; title: string } | null>(null)
  return (
    <ActionForm
      action={cloneSessionAction}
      className={className}
      onDone={(state) => {
        if (state.error) return false
        setMade(state.data as { id: string; title: string })
        return true
      }}
    >
      <input type="hidden" name="clubId" value={clubId} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <SubmitButton kind={primary ? 'primary' : 'secondary'} className="w-full">
        {t('session.clone')}
      </SubmitButton>
      {made && (
        <p role="status" className={cx(ui.ok, 'flex items-center justify-between gap-3')}>
          <span>{t('session.clonedUpNext', { title: made.title })}</span>
          <Link href={`/c/${clubId}/sessions/${made.id}`} className={ui.link}>
            {t('session.openClone')}
          </Link>
        </p>
      )}
    </ActionForm>
  )
}

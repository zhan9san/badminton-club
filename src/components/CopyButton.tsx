'use client'

import { useState } from 'react'
import { useT } from './I18nProvider'
import { cx, ui } from './ui'

export function CopyButton({ text, label, className }: { text: string; label?: string; className?: string }) {
  const { t } = useT()
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className={cx(ui.button, ui.secondary, 'shrink-0', className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? t('common.copied') : (label ?? t('common.copy'))}
    </button>
  )
}

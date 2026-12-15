'use client'

import { useState } from 'react'
import { correctResultAction, saveResultAction } from '@/app/actions/sessions'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { useT } from '@/components/I18nProvider'
import { cx, ui } from '@/components/ui'

export interface ScoreTarget {
  id: string
  version: number
  labelA: string
  labelB: string
  scoreA: number | null
  scoreB: number | null
}

function ScoreInputs({
  match,
  a,
  b,
  setA,
  setB,
}: {
  match: ScoreTarget
  a: string
  b: string
  setA: (v: string) => void
  setB: (v: string) => void
}) {
  return (
    <div className="space-y-3">
      <input type="hidden" name="matchId" value={match.id} />
      <input type="hidden" name="version" value={match.version} />
      {(
        [
          ['scoreA', match.labelA, a, setA],
          ['scoreB', match.labelB, b, setB],
        ] as const
      ).map(([name, label, value, set]) => (
        <div key={name} className="flex items-center justify-between gap-3">
          <label htmlFor={`${match.id}-${name}`} className="min-w-0 flex-1 truncate font-medium">
            {label}
          </label>
          <input
            id={`${match.id}-${name}`}
            name={name}
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(e) => set(e.target.value)}
            className={cx(ui.inputFixed, 'w-24 shrink-0 text-center text-lg tabular-nums')}
          />
        </div>
      ))}
    </div>
  )
}

// Score entry for the current match. Stays mounted while the page refreshes, so a
// "someone else saved first" notice survives the refresh that shows the latest result.
export function ScorePanel({ match }: { match: ScoreTarget | null }) {
  const { t } = useT()
  const [notice, setNotice] = useState<string | null>(null)
  return (
    <div>
      {notice && (
        <p role="alert" className={cx(ui.error, 'mb-3')}>
          {notice}
        </p>
      )}
      {match && <CurrentScoreForm key={match.id} match={match} onStale={setNotice} label={t('session.saveResult')} />}
    </div>
  )
}

function CurrentScoreForm({
  match,
  onStale,
  label,
}: {
  match: ScoreTarget
  onStale: (message: string | null) => void
  label: string
}) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  return (
    <ActionForm
      action={saveResultAction}
      showOk={false}
      onDone={(state) => {
        if (state.data && state.error) {
          onStale(state.error)
          return true
        }
        onStale(null)
      }}
      className="space-y-3"
    >
      <ScoreInputs match={match} a={a} b={b} setA={setA} setB={setB} />
      <SubmitButton className="w-full">{label}</SubmitButton>
    </ActionForm>
  )
}

export function CorrectScore({ match }: { match: ScoreTarget }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [a, setA] = useState(String(match.scoreA ?? ''))
  const [b, setB] = useState(String(match.scoreB ?? ''))
  if (!open) {
    return (
      <button type="button" className={cx(ui.link, 'text-sm')} onClick={() => setOpen(true)}>
        {t('session.editResult')}
      </button>
    )
  }
  return (
    <ActionForm
      action={correctResultAction}
      className="mt-2 w-full space-y-3 rounded-lg bg-slate-50 p-3"
      confirm={t('session.correctConfirm', {
        old: `${match.labelA} ${match.scoreA} : ${match.scoreB} ${match.labelB}`,
        new: `${match.labelA} ${a} : ${b} ${match.labelB}`,
      })}
      onDone={(state) => {
        if (!state.error) setOpen(false)
      }}
    >
      <ScoreInputs match={match} a={a} b={b} setA={setA} setB={setB} />
      <div className="flex gap-2">
        <button type="button" className={cx(ui.button, ui.secondary)} onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </button>
        <SubmitButton>{t('common.save')}</SubmitButton>
      </div>
    </ActionForm>
  )
}

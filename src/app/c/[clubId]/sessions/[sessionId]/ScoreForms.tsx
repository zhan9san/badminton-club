'use client'

import { useId, useState } from 'react'
import { correctResultAction, playLaterAction, saveResultAction } from '@/app/actions/sessions'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { useT } from '@/components/I18nProvider'
import { ScoreWheel } from '@/components/ScoreWheel'
import { cx, ui } from '@/components/ui'

// Both wheels start here: a usual result needs only the losing pair's wheel moved, and
// forgetting both is caught because equal scores are refused.
const START = 21
// Games to 21 end by 30 at the latest; shorter games fit too.
const MAX = 30

export interface ScoreTarget {
  id: string
  version: number
  labelA: string
  labelB: string
  scoreA: number | null
  scoreB: number | null
}

// One scroll wheel per pair, side by side, each under its players' names.
function ScoreWheels({
  match,
  a,
  b,
  setA,
  setB,
}: {
  match: ScoreTarget
  a: number
  b: number
  setA: (v: number) => void
  setB: (v: number) => void
}) {
  const id = useId()
  // An older score above 30 still shows when it is corrected.
  const max = Math.max(MAX, match.scoreA ?? 0, match.scoreB ?? 0)
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-x-3 gap-y-1">
      <input type="hidden" name="matchId" value={match.id} />
      <input type="hidden" name="version" value={match.version} />
      <p id={`${id}-a`} className="text-center font-medium break-words">
        {match.labelA}
      </p>
      <span />
      <p id={`${id}-b`} className="text-center font-medium break-words">
        {match.labelB}
      </p>
      <ScoreWheel name="scoreA" labelId={`${id}-a`} value={a} max={max} onChange={setA} />
      <span aria-hidden className="self-center text-2xl font-semibold text-slate-400">
        :
      </span>
      <ScoreWheel name="scoreB" labelId={`${id}-b`} value={b} max={max} onChange={setB} />
    </div>
  )
}

interface Notice {
  kind: 'ok' | 'error'
  text: string
}

// Score entry for the current match, and Play Later. Stays mounted while the page refreshes,
// so a notice such as "someone else saved first" survives the refresh that shows the latest state.
export function ScorePanel({ match, canPlayLater }: { match: ScoreTarget | null; canPlayLater: boolean }) {
  const { t } = useT()
  const [notice, setNotice] = useState<Notice | null>(null)
  return (
    <div>
      {notice && (
        <p role={notice.kind === 'error' ? 'alert' : 'status'} className={cx(notice.kind === 'error' ? ui.error : ui.ok, 'mb-3')}>
          {notice.text}
        </p>
      )}
      {match && (
        <CurrentScoreForm
          key={match.id}
          match={match}
          onStale={(text) => setNotice(text ? { kind: 'error', text } : null)}
          label={t('session.saveResult')}
        />
      )}
      {match && canPlayLater && (
        <ActionForm
          key={`later-${match.id}`}
          action={playLaterAction}
          className="mt-3"
          onDone={(state) => {
            setNotice(state.error ? { kind: 'error', text: state.error } : state.ok ? { kind: 'ok', text: state.ok } : null)
            return true
          }}
        >
          <input type="hidden" name="matchId" value={match.id} />
          <SubmitButton kind="secondary" className="w-full">
            {t('session.playLater')}
          </SubmitButton>
          <p className={cx(ui.muted, 'mt-1')}>{t('session.playLaterHint')}</p>
        </ActionForm>
      )}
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
  const [a, setA] = useState(START)
  const [b, setB] = useState(START)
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
      <ScoreWheels match={match} a={a} b={b} setA={setA} setB={setB} />
      <SubmitButton className="w-full">{label}</SubmitButton>
    </ActionForm>
  )
}

export function CorrectScore({ match }: { match: ScoreTarget }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [a, setA] = useState(match.scoreA ?? START)
  const [b, setB] = useState(match.scoreB ?? START)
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
      <ScoreWheels match={match} a={a} b={b} setA={setA} setB={setB} />
      <div className="flex gap-2">
        <button type="button" className={cx(ui.button, ui.secondary)} onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </button>
        <SubmitButton>{t('common.save')}</SubmitButton>
      </div>
    </ActionForm>
  )
}

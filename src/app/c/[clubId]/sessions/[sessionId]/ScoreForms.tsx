'use client'

import { Fragment, useId, useState } from 'react'
import { correctResultAction, playLaterAction, saveResultAction } from '@/app/actions/sessions'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { useT } from '@/components/I18nProvider'
import { ScoreWheel } from '@/components/ScoreWheel'
import type { PlayerName } from '@/components/Versus'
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

export interface MatchLineProps {
  number: number
  a: PlayerName[]
  b: PlayerName[]
  /** The viewer's own player, whose name stands out. */
  meId: string
  status: 'pending' | 'current' | 'finished'
  later: boolean
  scoreA: number | null
  scoreB: number | null
  winner: 'A' | 'B' | null
  /** Set for administrators: the finished match they can correct. */
  correct: ScoreTarget | null
  /** Leaves room for Edit on every line, for administrators. */
  editColumn: boolean
}

// One line of the schedule: number, pairs, and the score, Current, Moved to later or vs.
// A finished match shows the winning pair and its score in bold and the losing pair in grey.
// Administrators correct a finished match with Edit, which opens the wheels under the line.
export function MatchLine({ number, a, b, meId, status, later, scoreA, scoreB, winner, correct, editColumn }: MatchLineProps) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const current = status === 'current'
  const finished = status === 'finished'
  const pair = (team: PlayerName[], side: 'A' | 'B') => (
    <span
      className={cx(
        'break-words',
        finished && (winner === side ? 'font-semibold text-slate-900' : 'text-slate-500'),
        side === 'A' && 'text-right',
      )}
    >
      {team.map((player, index) => (
        <Fragment key={player.id}>
          {index > 0 && ' + '}
          <span className={player.id === meId ? 'font-semibold text-emerald-700' : undefined}>{player.name}</span>
        </Fragment>
      ))}
    </span>
  )
  const middle = finished ? (
    <span className="whitespace-nowrap tabular-nums">
      <span className={winner === 'A' ? 'font-bold text-slate-900' : 'text-slate-400'}>{scoreA}</span>
      <span className="text-slate-300"> : </span>
      <span className={winner === 'B' ? 'font-bold text-slate-900' : 'text-slate-400'}>{scoreB}</span>
    </span>
  ) : current ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-xs leading-tight font-semibold text-white">
      <span className="size-1.5 rounded-full bg-lime-300" />
      {t('status.current')}
    </span>
  ) : later ? (
    <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs leading-tight text-amber-900">
      {t('status.later')}
    </span>
  ) : (
    <span className="text-xs text-slate-400">{t('common.vs')}</span>
  )
  return (
    <li className={cx('px-3 py-3', current && 'bg-emerald-50')} data-testid="match-row" data-status={status}>
      <div
        className={cx(
          'grid items-center gap-x-2',
          editColumn ? 'grid-cols-[1.5rem_1fr_minmax(3.5rem,auto)_1fr_2.25rem]' : 'grid-cols-[1.5rem_1fr_minmax(3.5rem,auto)_1fr]',
        )}
      >
        <span
          className={cx(
            'inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
            current ? 'bg-emerald-600 text-white' : finished ? 'bg-slate-100 text-slate-500' : 'border border-slate-200 text-slate-400',
          )}
        >
          {number}
        </span>
        {pair(a, 'A')}
        <span className="text-center">{middle}</span>
        {pair(b, 'B')}
        {editColumn && (
          <span className="text-right">
            {correct && !open && (
              <button type="button" className={cx(ui.link, 'text-sm')} onClick={() => setOpen(true)}>
                <span aria-hidden>{t('common.edit')}</span>
                <span className="sr-only">{t('session.editResult')}</span>
              </button>
            )}
          </span>
        )}
      </div>
      {correct && open && <CorrectScoreForm match={correct} onClose={() => setOpen(false)} />}
    </li>
  )
}

function CorrectScoreForm({ match, onClose }: { match: ScoreTarget; onClose: () => void }) {
  const { t } = useT()
  const [a, setA] = useState(match.scoreA ?? START)
  const [b, setB] = useState(match.scoreB ?? START)
  return (
    <ActionForm
      action={correctResultAction}
      className="mt-2 w-full space-y-3 rounded-lg bg-slate-50 p-3"
      confirm={t('session.correctConfirm', {
        old: `${match.labelA} ${match.scoreA} : ${match.scoreB} ${match.labelB}`,
        new: `${match.labelA} ${a} : ${b} ${match.labelB}`,
      })}
      onDone={(state) => {
        if (!state.error) onClose()
      }}
    >
      <ScoreWheels match={match} a={a} b={b} setA={setA} setB={setB} />
      <div className="flex gap-2">
        <button type="button" className={cx(ui.button, ui.secondary)} onClick={onClose}>
          {t('common.cancel')}
        </button>
        <SubmitButton>{t('common.save')}</SubmitButton>
      </div>
    </ActionForm>
  )
}

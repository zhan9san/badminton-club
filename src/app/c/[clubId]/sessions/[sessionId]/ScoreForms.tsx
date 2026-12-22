'use client'

import { Check } from 'lucide-react'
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

export interface ListedMatch extends ScoreTarget {
  number: number
  a: PlayerName[]
  b: PlayerName[]
  status: 'pending' | 'current' | 'finished'
  later: boolean
  winner: 'A' | 'B' | null
}

// The session's matches in one list. Administrators score the current match inside its own
// line, so a saved score appears where it was entered and the highlight moves on to the next
// match. While the session is played, all finished matches but the last one saved fold into
// one line, which keeps the wheels at about the same height on the screen. Stays mounted
// while the page refreshes, so a notice such as "someone else saved first" survives the
// refresh that shows the latest state.
export function MatchList({
  matches,
  meId,
  isAdmin,
  active,
  lastSavedId,
}: {
  matches: ListedMatch[]
  /** The viewer's own player, whose name stands out. */
  meId: string
  isAdmin: boolean
  active: boolean
  /** The finished match whose score was saved last. */
  lastSavedId: string | null
}) {
  const { t } = useT()
  const [notice, setNotice] = useState<Notice | null>(null)
  // The match this page saved last, marked until the next save.
  const [savedId, setSavedId] = useState<string | null>(null)
  const [unfolded, setUnfolded] = useState(false)
  const current = matches.find((m) => m.status === 'current') ?? null
  const saved = matches.find((m) => m.id === savedId && m.status === 'finished') ?? null
  const earlier = active ? matches.filter((m) => m.status === 'finished' && m.id !== lastSavedId) : []
  // Folding a single match would save no room.
  const folds = earlier.length > 1
  const shown = folds && !unfolded ? matches.filter((m) => !earlier.includes(m)) : matches
  const canPlayLater = matches.filter((m) => m.status !== 'finished').length > 1
  const message = notice && (
    <p role={notice.kind === 'error' ? 'alert' : 'status'} className={cx(notice.kind === 'error' ? ui.error : ui.ok, 'mb-3')}>
      {notice.text}
    </p>
  )
  return (
    <>
      <h2 className={ui.h2}>
        {active && current ? t('session.current', { n: current.number, total: matches.length }) : t('session.allMatches')}
      </h2>
      {!current && message}
      <p role="status" className="sr-only">
        {saved && t('session.savedMatch', { n: saved.number, score: `${saved.scoreA} : ${saved.scoreB}` })}
      </p>
      <ol className={cx(ui.list, '[overflow-anchor:none]')} data-testid="all-matches">
        {folds && (
          <li>
            <button
              type="button"
              aria-expanded={unfolded}
              className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-sm text-slate-500"
              onClick={() => setUnfolded(!unfolded)}
            >
              {t('session.earlierResults', { count: earlier.length })}{' '}
              <span className={ui.link}>{t(unfolded ? 'session.hideEarlier' : 'session.showEarlier')}</span>
            </button>
          </li>
        )}
        {shown.map((m) =>
          isAdmin && m.status === 'current' ? (
            <li
              key={m.id}
              className={cx('bg-emerald-50 p-3 inset-ring-2 inset-ring-emerald-500', savedId && 'match-opens')}
              data-testid="match-row"
              data-number={m.number}
              data-status={m.status}
            >
              <div className="mb-2 flex items-center gap-2">
                <MatchNumber number={m.number} status={m.status} />
                <CurrentLabel />
              </div>
              <div data-testid="current-match">
                {message}
                <CurrentScoreForm
                  match={m}
                  onSaved={() => {
                    setNotice(null)
                    setSavedId(m.id)
                  }}
                  onStale={(text) => {
                    setNotice({ kind: 'error', text })
                    setSavedId(null)
                  }}
                />
                {canPlayLater && (
                  <ActionForm
                    action={playLaterAction}
                    className="mt-3"
                    onDone={(state) => {
                      setNotice(state.error ? { kind: 'error', text: state.error } : state.ok ? { kind: 'ok', text: state.ok } : null)
                      return true
                    }}
                  >
                    <input type="hidden" name="matchId" value={m.id} />
                    <SubmitButton kind="secondary" className="w-full">
                      {t('session.playLater')}
                    </SubmitButton>
                    <p className={cx(ui.muted, 'mt-1')}>{t('session.playLaterHint')}</p>
                  </ActionForm>
                )}
              </div>
            </li>
          ) : (
            <MatchLine key={m.id} match={m} meId={meId} isAdmin={isAdmin} justSaved={m.id === savedId} />
          ),
        )}
      </ol>
    </>
  )
}

function CurrentScoreForm({
  match,
  onSaved,
  onStale,
}: {
  match: ScoreTarget
  onSaved: () => void
  onStale: (message: string) => void
}) {
  const { t } = useT()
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
        if (!state.error) onSaved()
      }}
      className="space-y-3"
    >
      <ScoreWheels match={match} a={a} b={b} setA={setA} setB={setB} />
      <SubmitButton className="w-full" pendingLabel={t('common.saving')}>
        {t('session.saveResult')}
      </SubmitButton>
    </ActionForm>
  )
}

function MatchNumber({ number, status }: { number: number; status: ListedMatch['status'] }) {
  return (
    <span
      className={cx(
        'inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
        status === 'current'
          ? 'bg-emerald-600 text-white'
          : status === 'finished'
            ? 'bg-slate-100 text-slate-500'
            : 'border border-slate-200 text-slate-400',
      )}
    >
      {number}
    </span>
  )
}

function CurrentLabel() {
  const { t } = useT()
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-xs leading-tight font-semibold text-white">
      <span className="size-1.5 rounded-full bg-lime-300" />
      {t('status.current')}
    </span>
  )
}

// One line of the schedule: number, pairs, and the score, Current, Moved to later or vs.
// A finished match shows the winning pair and its score in bold and the losing pair in grey.
// Administrators correct a finished match with Edit, which opens the wheels under the line.
function MatchLine({
  match,
  meId,
  isAdmin,
  justSaved,
}: {
  match: ListedMatch
  meId: string
  isAdmin: boolean
  justSaved: boolean
}) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const { number, a, b, status, later, scoreA, scoreB, winner } = match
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
    <CurrentLabel />
  ) : later ? (
    <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs leading-tight text-amber-900">
      {t('status.later')}
    </span>
  ) : (
    <span className="text-xs text-slate-400">{t('common.vs')}</span>
  )
  return (
    <li
      className={cx('px-3 py-3', current && 'bg-emerald-50', justSaved && 'match-saved')}
      data-testid="match-row"
      data-number={number}
      data-status={status}
    >
      <div
        className={cx(
          'grid items-center gap-x-2',
          isAdmin ? 'grid-cols-[1.5rem_1fr_minmax(3.5rem,auto)_1fr_2.25rem]' : 'grid-cols-[1.5rem_1fr_minmax(3.5rem,auto)_1fr]',
        )}
      >
        <MatchNumber number={number} status={status} />
        {pair(a, 'A')}
        <span className="text-center">
          {middle}
          {justSaved && (
            <span className="flex items-center justify-center gap-0.5 text-xs font-semibold text-emerald-700">
              <Check aria-hidden className="size-3.5" />
              {t('session.savedMark')}
            </span>
          )}
        </span>
        {pair(b, 'B')}
        {isAdmin && (
          <span className="text-right">
            {finished && !open && (
              <button type="button" className={cx(ui.link, 'text-sm')} onClick={() => setOpen(true)}>
                <span aria-hidden>{t('common.edit')}</span>
                <span className="sr-only">{t('session.editResult')}</span>
              </button>
            )}
          </span>
        )}
      </div>
      {isAdmin && finished && open && <CorrectScoreForm match={match} onClose={() => setOpen(false)} />}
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

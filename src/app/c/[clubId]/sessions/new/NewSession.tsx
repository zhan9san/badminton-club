'use client'

import { unstable_rethrow } from 'next/navigation'
import { useState, useTransition } from 'react'
import { confirmSessionAction, quickAddPlayerAction, replaceWaitingSessionAction } from '@/app/actions/sessions'
import { useT } from '@/components/I18nProvider'
import { MatchNumber } from '@/components/MatchNumber'
import { PairNames } from '@/components/PairNames'
import { cx, ui } from '@/components/ui'
import { suggestTitle } from '@/lib/domain/names'
import { formatFor, generateSchedule, type ScheduledMatch } from '@/lib/domain/schedule'

interface Player {
  id: string
  name: string
}

// The draft lives only on this screen until "Confirm and Start". With `replace`, it gives a
// session that is up next other players and a new schedule, saved with "Save Changes".
export function NewSession({
  clubId,
  players: initial,
  today,
  titlesByDate,
  selected: preselected,
  signupId,
  replace,
}: {
  clubId: string
  players: Player[]
  today: string
  titlesByDate: Record<string, string[]>
  selected: string[]
  /** The sign-up the session will belong to. */
  signupId?: string
  /** The session up next whose players change. */
  replace?: { sessionId: string; title: string }
}) {
  const { t } = useT()
  const [players, setPlayers] = useState(initial)
  const suggest = (day: string) => suggestTitle(day, titlesByDate[day] ?? [])
  const [title, setTitle] = useState(() => replace?.title ?? suggest(today))
  // The suggested title follows the date until the admin types their own.
  const [ownTitle, setOwnTitle] = useState(!!replace)
  const [date, setDate] = useState(today)
  const [selected, setSelected] = useState<string[]>(preselected)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [schedule, setSchedule] = useState<ScheduledMatch[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]))
  const format = formatFor(selected.length)

  // A failed request (no connection, the app restarting for an update) shows a message
  // instead of an error page, so the draft stays on screen for another try.
  async function reach<T>(call: () => Promise<T>): Promise<T | undefined> {
    try {
      return await call()
    } catch (failure) {
      unstable_rethrow(failure)
      console.error(failure)
      setError(t('common.failed'))
    }
  }

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]))
  }

  function addPlayer() {
    setError(null)
    startTransition(async () => {
      const result = await reach(() => quickAddPlayerAction(clubId, newName))
      if (!result) return
      if (result.error) return setError(result.error)
      const player = result.data as Player
      setPlayers((current) => [...current, player].sort((a, b) => a.name.localeCompare(b.name)))
      setSelected((current) => [...current, player.id])
      setNewName('')
      setAdding(false)
    })
  }

  function generate() {
    setError(null)
    if (!title.trim()) return setError(t('title.required'))
    if (!format) return setError(t('session.playerCount'))
    setSchedule(generateSchedule(selected))
  }

  function confirm() {
    if (!schedule) return
    setError(null)
    startTransition(async () => {
      const input = { title, date, playerIds: selected, schedule }
      const result = await reach(() =>
        replace ? replaceWaitingSessionAction(replace.sessionId, input) : confirmSessionAction(clubId, { ...input, signupId }),
      )
      if (result?.error) setError(result.error)
    })
  }

  const people = (team: string[]) => team.map((id) => ({ id, name: names[id] }))

  if (schedule) {
    return (
      <div>
        <h1 className={ui.h1}>{t('review.title')}</h1>
        <p className="mb-1 font-medium">{title}</p>
        <p className={cx(ui.muted, 'mb-3')}>
          {date} · {t('format.summary', { players: selected.length, matches: schedule.length })}
        </p>
        <ol className={ui.list} data-testid="schedule-review">
          {schedule.map((match, index) => (
            <li
              key={index}
              className="grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(3.5rem,auto)_minmax(0,1fr)] items-center gap-x-2 px-3 py-3"
              data-testid="review-match"
            >
              <MatchNumber number={index + 1} status="pending" />
              <PairNames team={people(match.teamA)} className="text-right" />
              <span className="text-center text-xs text-slate-400">{t('common.vs')}</span>
              <PairNames team={people(match.teamB)} />
            </li>
          ))}
        </ol>
        <p className={cx(ui.muted, 'mt-3')}>{t('review.note')}</p>
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
        <div className="mt-4 grid gap-2">
          <button type="button" className={cx(ui.button, ui.secondary)} onClick={() => setSchedule(generateSchedule(selected))}>
            {t('review.regenerate')}
          </button>
          <button type="button" className={cx(ui.button, ui.secondary)} onClick={() => setSchedule(null)}>
            {t('common.back')}
          </button>
          <button type="button" disabled={pending} className={cx(ui.button, ui.primary)} onClick={confirm}>
            {t(replace ? 'review.save' : 'review.confirm')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className={ui.h1}>{t(replace ? 'session.changePlayers' : 'newSession.title')}</h1>
      <div>
        <label htmlFor="title" className={ui.label}>
          {t('newSession.name')}
        </label>
        <input
          id="title"
          value={title}
          maxLength={40}
          onChange={(e) => {
            setTitle(e.target.value)
            setOwnTitle(true)
          }}
          className={ui.input}
        />
      </div>
      <div>
        <label htmlFor="date" className={ui.label}>
          {t('newSession.date')}
        </label>
        <input
          id="date"
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value)
            if (!ownTitle && e.target.value) setTitle(suggest(e.target.value))
          }}
          className={ui.input}
        />
      </div>
      <fieldset>
        <legend className={ui.label}>{t('newSession.players')}</legend>
        <p className={cx('mb-2 text-sm', format ? 'text-emerald-700' : 'text-slate-500')} data-testid="selected-count">
          {t('newSession.selected', { count: selected.length })}
        </p>
        {players.length === 0 && <p className={ui.muted}>{t('newSession.noPlayers')}</p>}
        <div className="grid grid-cols-2 gap-2">
          {players.map((player) => (
            <label
              key={player.id}
              className={cx(
                'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2',
                selected.includes(player.id) ? 'border-emerald-600 bg-emerald-50' : 'border-slate-300 bg-white',
              )}
            >
              <input type="checkbox" checked={selected.includes(player.id)} onChange={() => toggle(player.id)} />
              <span className="truncate">{player.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {adding ? (
        <div className="flex gap-2">
          <label htmlFor="newPlayer" className="sr-only">
            {t('newSession.newPlayerName')}
          </label>
          <input
            id="newPlayer"
            placeholder={t('newSession.newPlayerName')}
            value={newName}
            maxLength={20}
            onChange={(e) => setNewName(e.target.value)}
            className={ui.input}
          />
          <button type="button" disabled={pending} className={cx(ui.button, ui.secondary)} onClick={addPlayer}>
            {t('newSession.add')}
          </button>
        </div>
      ) : (
        <button type="button" className={ui.link} onClick={() => setAdding(true)}>
          {t('newSession.addPlayer')}
        </button>
      )}
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      <button type="button" className={cx(ui.button, ui.primary, 'w-full')} disabled={!format} onClick={generate}>
        {t('newSession.generate')}
      </button>
    </div>
  )
}

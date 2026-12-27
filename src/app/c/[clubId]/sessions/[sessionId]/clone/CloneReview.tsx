'use client'

import { RefreshCw } from 'lucide-react'
import { useState, useTransition } from 'react'
import { cloneSessionAction, quickAddPlayerAction } from '@/app/actions/sessions'
import { useT } from '@/components/I18nProvider'
import { RotationChoice } from '@/components/RotationChoice'
import { ScheduleList } from '@/components/ScheduleList'
import { cx, ui } from '@/components/ui'
import { useReach } from '@/components/useReach'
import { suggestTitle } from '@/lib/domain/names'
import { formatFor, generateSchedule, hasRotationChoice, type Rotation, type ScheduledMatch } from '@/lib/domain/schedule'
import type { PlayingSession } from '@/lib/server/sessions'

interface Player {
  id: string
  name: string
}

// Clone Session: the players and matches of the new session on one screen. Changing the
// players remakes the matches. Nothing is saved until one of the start buttons is tapped.
export function CloneReview({
  clubId,
  sessionId,
  players: initial,
  date: initialDate,
  titlesByDate,
  selected: preselected,
  schedule: initialSchedule,
  rotation: initialRotation,
  playing,
  canWait,
}: {
  clubId: string
  sessionId: string
  /** The club's active players. */
  players: Player[]
  date: string
  titlesByDate: Record<string, string[]>
  /** The players of the session being cloned who are still active. */
  selected: string[]
  /** Made on the server, so the page and the browser start with the same matches. */
  schedule: ScheduledMatch[] | null
  /** That of the session being cloned. */
  rotation: Rotation
  /** The related sessions being played now. */
  playing: PlayingSession[]
  canWait: boolean
}) {
  const { t } = useT()
  const suggest = (day: string) => suggestTitle(day, titlesByDate[day] ?? [])
  const [players, setPlayers] = useState(initial)
  const [date, setDate] = useState(initialDate)
  const [title, setTitle] = useState(() => suggest(initialDate))
  // The suggested title follows the date until the admin types their own.
  const [ownTitle, setOwnTitle] = useState(false)
  const [editing, setEditing] = useState(false)
  // The players shown with a checkbox: those of the cloned session, then those added here.
  const [shown, setShown] = useState(preselected)
  const [selected, setSelected] = useState(preselected)
  const [schedule, setSchedule] = useState(initialSchedule)
  const [rotation, setRotation] = useState(initialRotation)
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const reach = useReach(setError)
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]))
  const others = players.filter((p) => !shown.includes(p.id))

  function choose(ids: string[]) {
    setSelected(ids)
    setSchedule(formatFor(ids.length) ? generateSchedule(ids, Math.random, rotation) : null)
  }

  function rotate(next: Rotation) {
    setRotation(next)
    setSchedule(generateSchedule(selected, Math.random, next))
  }

  function add(id: string) {
    setShown((current) => [...current, id])
    choose([...selected, id])
  }

  function addNew() {
    setError(null)
    startTransition(async () => {
      const result = await reach(() => quickAddPlayerAction(clubId, newName))
      if (!result) return
      if (result.error) return setError(result.error)
      const player = result.data as Player
      setPlayers((current) => [...current, player])
      add(player.id)
      setNewName('')
    })
  }

  function save(later: boolean) {
    if (!schedule) return
    setError(null)
    startTransition(async () => {
      const result = await reach(() => cloneSessionAction(sessionId, { title, date, playerIds: selected, schedule, rotation, later }))
      if (result?.error) setError(result.error)
    })
  }

  // "2026-12-27 01" is just "01" next to its full name.
  const short = (name: string) => name.replace(/^\d{4}-\d{2}-\d{2} (?=\S)/, '')
  const heading = 'text-base font-semibold text-slate-700'

  return (
    <div>
      <h1 className="text-2xl font-bold">{t('session.clone')}</h1>
      {editing ? (
        <div className={cx(ui.card, 'mt-2 space-y-3')}>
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
        </div>
      ) : (
        <>
          <p className="mt-1 font-medium" data-testid="clone-title">
            {title}
          </p>
          <button type="button" className={cx(ui.link, 'text-sm')} onClick={() => setEditing(true)}>
            {t('session.edit')}
          </button>
        </>
      )}

      <fieldset className="mt-5">
        <legend className="sr-only">{t('newSession.players')}</legend>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className={heading}>{t('newSession.players')}</h2>
          <span className={cx('text-sm', schedule ? 'text-emerald-700' : 'text-amber-700')} data-testid="selected-count">
            {t('newSession.selected', { count: selected.length })}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {shown.map((id) => (
            <label
              key={id}
              className={cx(
                'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2',
                selected.includes(id) ? 'border-emerald-600 bg-emerald-50' : 'border-slate-300 bg-white text-slate-500',
              )}
            >
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-emerald-600"
                checked={selected.includes(id)}
                onChange={() => choose(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])}
              />
              <span className="truncate">{names[id]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {adding ? (
        <div className={cx(ui.card, 'mt-3 space-y-3')} data-testid="add-players">
          <p className={ui.muted}>{t('clone.addPlayersHelp')}</p>
          {others.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {others.map((player) => (
                <button
                  key={player.id}
                  type="button"
                  className="min-h-11 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2"
                  onClick={() => add(player.id)}
                >
                  {player.name}
                </button>
              ))}
            </div>
          )}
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
              className={cx(ui.input, 'min-w-0')}
            />
            <button type="button" disabled={pending} className={cx(ui.button, ui.secondary, 'shrink-0')} onClick={addNew}>
              {t('newSession.add')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={cx(ui.link, 'mt-3')} onClick={() => setAdding(true)}>
          {t('clone.addPlayers')}
        </button>
      )}

      {hasRotationChoice(selected.length) && (
        <div className="mt-5">
          <RotationChoice value={rotation} onChange={rotate} />
        </div>
      )}

      {schedule && (
        <>
          <div className="mt-6 mb-2 flex items-center justify-between gap-3">
            <h2 className={heading}>{t('clone.matches', { count: schedule.length })}</h2>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium"
              onClick={() => setSchedule(generateSchedule(selected, Math.random, rotation))}
            >
              <RefreshCw aria-hidden className="size-4" />
              {t('session.regenerate')}
            </button>
          </div>
          <ScheduleList schedule={schedule} names={names} />
        </>
      )}

      {playing.length > 0 && (
        <div className="mt-4 space-y-1 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900" data-testid="still-playing">
          {playing.map((session) => (
            <p key={session.id}>
              <b>{t('clone.stillPlaying', { title: session.title })}</b>
              {t('clone.progress', { finished: session.finished, total: session.matchCount })}
            </p>
          ))}
          <p>{t(playing.length === 1 ? 'clone.parallelOne' : 'clone.parallelMany')}</p>
          {playing.map((session) => {
            const both = selected.filter((id) => session.players.includes(id))
            if (both.length === 0) return null
            const list = both.map((id) => names[id]).join(t('common.listSeparator'))
            return <p key={session.id}>{t('clone.alsoIn', { names: list, title: short(session.title) })}</p>
          })}
        </div>
      )}
      {!schedule && <p className={ui.error}>{t('session.playerCount')}</p>}
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      <div className="mt-4 grid gap-2">
        <button type="button" disabled={pending || !schedule} className={cx(ui.button, ui.primary)} onClick={() => save(false)}>
          {t('session.startNow')}
        </button>
        {canWait && (
          <button type="button" disabled={pending || !schedule} className={cx(ui.button, ui.secondary)} onClick={() => save(true)}>
            {t('clone.startLater')}
          </button>
        )}
      </div>
      <p className={cx(ui.muted, 'mt-3')}>{t('review.note')}</p>
    </div>
  )
}

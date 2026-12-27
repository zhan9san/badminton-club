'use client'

import { useState, useTransition } from 'react'
import { confirmSessionAction, quickAddPlayerAction, replaceWaitingSessionAction } from '@/app/actions/sessions'
import { useT } from '@/components/I18nProvider'
import { RotationChoice } from '@/components/RotationChoice'
import { ScheduleList } from '@/components/ScheduleList'
import { cx, ui } from '@/components/ui'
import { useReach } from '@/components/useReach'
import { suggestTitle } from '@/lib/domain/names'
import { formatFor, generateSchedule, hasRotationChoice, type Rotation, type ScheduledMatch } from '@/lib/domain/schedule'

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
  replace?: { sessionId: string; title: string; rotation: Rotation }
}) {
  const { t } = useT()
  const [players, setPlayers] = useState(initial)
  const suggest = (day: string) => suggestTitle(day, titlesByDate[day] ?? [])
  const [title, setTitle] = useState(() => replace?.title ?? suggest(today))
  // The suggested title follows the date until the admin types their own.
  const [ownTitle, setOwnTitle] = useState(!!replace)
  const [date, setDate] = useState(today)
  const [selected, setSelected] = useState<string[]>(preselected)
  const [rotation, setRotation] = useState<Rotation>(replace?.rotation ?? 'steady')
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [schedule, setSchedule] = useState<ScheduledMatch[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]))
  const format = formatFor(selected.length)
  const reach = useReach(setError)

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
    setSchedule(generateSchedule(selected, Math.random, rotation))
  }

  function confirm() {
    if (!schedule) return
    setError(null)
    startTransition(async () => {
      const input = { title, date, playerIds: selected, schedule, rotation }
      const result = await reach(() =>
        replace ? replaceWaitingSessionAction(replace.sessionId, input) : confirmSessionAction(clubId, { ...input, signupId }),
      )
      if (result?.error) setError(result.error)
    })
  }

  if (schedule) {
    return (
      <div>
        <h1 className={ui.h1}>{t('review.title')}</h1>
        <p className="mb-1 font-medium">{title}</p>
        <div className={cx(ui.muted, 'mb-3')}>
          <p>
            {date} · {t('format.summary', { players: selected.length, matches: schedule.length })}
          </p>
          {hasRotationChoice(selected.length) && <p>{t('review.rotation', { rotation: t(`rotation.${rotation}`) })}</p>}
        </div>
        <ScheduleList schedule={schedule} names={names} />
        <p className={cx(ui.muted, 'mt-3')}>{t('review.note')}</p>
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
        <div className="mt-4 grid gap-2">
          <button type="button" className={cx(ui.button, ui.secondary)} onClick={generate}>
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
      {hasRotationChoice(selected.length) && <RotationChoice value={rotation} onChange={setRotation} />}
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

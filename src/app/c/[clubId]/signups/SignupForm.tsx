'use client'

import { useState } from 'react'
import { createSignupAction, updateSignupAction } from '@/app/actions/signups'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { useT } from '@/components/I18nProvider'
import { cx, ui } from '@/components/ui'
import { defaultDeadline, MAX_SPOTS, MAX_VENUE_LENGTH, MIN_SPOTS } from '@/lib/domain/signups'

export interface SignupFormValues {
  date: string
  start: string
  end: string
  venue: string
  spots: number
  deadline: string
}

const SPOT_CHOICES = Array.from({ length: MAX_SPOTS - MIN_SPOTS + 1 }, (_, i) => MIN_SPOTS + i)

// The browser's date-and-time field uses "YYYY-MM-DDTHH:mm".
const toInput = (dateTime: string) => dateTime.replace(' ', 'T')

// New Sign-up and Edit. The deadline follows the date and start time until it is changed by hand.
export function SignupForm({
  clubId,
  signupId,
  values,
  onDone,
}: {
  clubId: string
  signupId?: string
  values: SignupFormValues
  onDone?: () => void
}) {
  const { t } = useT()
  const [date, setDate] = useState(values.date)
  const [start, setStart] = useState(values.start)
  const [deadline, setDeadline] = useState(values.deadline)
  const [ownDeadline, setOwnDeadline] = useState(values.deadline !== defaultDeadline(values.date, values.start))

  function follow(nextDate: string, nextStart: string) {
    if (!ownDeadline && nextDate && nextStart) setDeadline(defaultDeadline(nextDate, nextStart))
  }

  return (
    <ActionForm
      action={signupId ? updateSignupAction : createSignupAction}
      className={cx(ui.card, 'space-y-3')}
      onDone={(state) => void (!state.error && onDone?.())}
    >
      <input type="hidden" name="clubId" value={clubId} />
      {signupId && <input type="hidden" name="signupId" value={signupId} />}
      <div>
        <label htmlFor="signupDate" className={ui.label}>
          {t('signup.date')}
        </label>
        <input
          id="signupDate"
          name="date"
          type="date"
          required
          value={date}
          onChange={(e) => {
            setDate(e.target.value)
            follow(e.target.value, start)
          }}
          className={ui.input}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="signupStart" className={ui.label}>
            {t('signup.start')}
          </label>
          <input
            id="signupStart"
            name="start"
            type="time"
            required
            value={start}
            onChange={(e) => {
              setStart(e.target.value)
              follow(date, e.target.value)
            }}
            className={ui.input}
          />
        </div>
        <div>
          <label htmlFor="signupEnd" className={ui.label}>
            {t('signup.end')}
          </label>
          <input id="signupEnd" name="end" type="time" required defaultValue={values.end} className={ui.input} />
        </div>
      </div>
      <div>
        <label htmlFor="signupVenue" className={ui.label}>
          {t('signup.venue')}
        </label>
        <input id="signupVenue" name="venue" maxLength={MAX_VENUE_LENGTH} defaultValue={values.venue} className={ui.input} />
      </div>
      <div>
        <label htmlFor="signupSpots" className={ui.label}>
          {t('signup.spots')}
        </label>
        <select id="signupSpots" name="spots" defaultValue={values.spots} className={ui.input}>
          {SPOT_CHOICES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="signupDeadline" className={ui.label}>
          {t('signup.deadline')}
        </label>
        <input
          id="signupDeadline"
          name="deadline"
          type="datetime-local"
          required
          value={toInput(deadline)}
          onChange={(e) => {
            setDeadline(e.target.value.replace('T', ' '))
            setOwnDeadline(true)
          }}
          className={ui.input}
        />
        <p className={cx(ui.muted, 'mt-1')}>{t('signup.deadlineHint')}</p>
      </div>
      <div className="flex gap-2">
        {onDone && (
          <button type="button" className={cx(ui.button, ui.secondary)} onClick={onDone}>
            {t('common.cancel')}
          </button>
        )}
        <SubmitButton className="flex-1">{t('common.save')}</SubmitButton>
      </div>
    </ActionForm>
  )
}

// The Edit button on a sign-up, which opens the form in place.
export function EditSignup({ clubId, signupId, values }: { clubId: string; signupId: string; values: SignupFormValues }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button type="button" className={cx(ui.button, ui.secondary, 'w-full')} onClick={() => setOpen(true)}>
        {t('common.edit')}
      </button>
    )
  }
  return <SignupForm clubId={clubId} signupId={signupId} values={values} onDone={() => setOpen(false)} />
}

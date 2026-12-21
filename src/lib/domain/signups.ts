import type { Translate } from '@/lib/i18n/messages'
import { isValidDate } from './format'

// A sign-up's times are wall-clock times in the club's time zone, written as "YYYY-MM-DD HH:mm",
// so they compare as text and stay the same if the club changes its time zone.

export const MIN_SPOTS = 5
export const MAX_SPOTS = 8
export const DEFAULT_SPOTS = 8
export const DEFAULT_START = '19:00'
export const DEFAULT_END = '21:00'
export const MAX_VENUE_LENGTH = 40
export const DEADLINE_BEFORE_START_MINUTES = 120

export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

// Accepts "YYYY-MM-DD HH:mm" or the browser's "YYYY-MM-DDTHH:mm" and returns the first form.
export function cleanDateTime(input: unknown): string | null {
  const value = String(input ?? '').trim().replace('T', ' ').slice(0, 16)
  const [date, time] = value.split(' ')
  return date && time && isValidDate(date) && isValidTime(time) ? value : null
}

export function shiftDateTime(dateTime: string, minutes: number): string {
  const at = new Date(`${dateTime.replace(' ', 'T')}:00Z`).getTime() + minutes * 60_000
  return new Date(at).toISOString().slice(0, 16).replace('T', ' ')
}

export function addDays(date: string, days: number): string {
  return shiftDateTime(`${date} 00:00`, days * 24 * 60).slice(0, 10)
}

export function defaultDeadline(date: string, start: string): string {
  return shiftDateTime(`${date} ${start}`, -DEADLINE_BEFORE_START_MINUTES)
}

// 0 is Sunday.
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

export function dayLabel(date: string, t: Translate): string {
  return `${t(`weekday.${weekdayOf(date)}`)} ${date}`
}

// A date as the three lines of a date tile: day of the week, day of the month and month.
export function dateTile(date: string, t: Translate): { weekday: string; day: string; month: string } {
  return {
    weekday: t(`weekday.${weekdayOf(date)}`),
    day: String(Number(date.slice(8, 10))),
    month: t(`month.${Number(date.slice(5, 7))}`),
  }
}

export interface SignupTimes {
  date: string
  start: string
  end: string
  deadline: string
}

// open: members may sign up. closed: past the deadline, members may still cancel.
// started: only administrators change the list. ended: the sign-up is over.
export type Phase = 'open' | 'closed' | 'started' | 'ended'

export function phaseAt(signup: SignupTimes, now: string): Phase {
  if (now >= `${signup.date} ${signup.end}`) return 'ended'
  if (now >= `${signup.date} ${signup.start}`) return 'started'
  if (now >= signup.deadline) return 'closed'
  return 'open'
}

// The first sign-ups up to the number of spots are the list; the rest wait.
export function splitList<T>(entries: T[], spots: number): { list: T[]; waiting: T[] } {
  return { list: entries.slice(0, spots), waiting: entries.slice(spots) }
}

// The deadline as people read it: just the time when it is on the sign-up's own day.
export function deadlineLabel(signup: SignupTimes): string {
  return signup.deadline.startsWith(`${signup.date} `) ? signup.deadline.slice(11) : signup.deadline
}

export interface CopySource extends SignupTimes {
  clubName: string
  venue: string
  spots: number
  list: string[]
  waiting: string[]
  link: string
}

const COPY_DIVIDER = '🏸'.repeat(6)

// The text "Copy for WeChat" puts on the clipboard, ready to paste into the group chat.
// A row of shuttlecocks sets the names apart from the details around them.
export function copyText(s: CopySource, t: Translate): string {
  const lines = [`${s.clubName} · ${dayLabel(s.date, t)} ${s.start}–${s.end}`]
  if (s.venue) lines.push(s.venue)
  lines.push(t('signup.closes', { time: s.deadline }))
  lines.push(COPY_DIVIDER)
  lines.push(t('signup.copyList', { count: s.list.length, spots: s.spots }))
  s.list.forEach((name, i) => lines.push(`${i + 1}. ${name}`))
  if (s.waiting.length) {
    lines.push(t('signup.copyWaiting'))
    s.waiting.forEach((name, i) => lines.push(`${i + 1}. ${name}`))
  }
  lines.push(COPY_DIVIDER)
  lines.push(t('signup.copyLink', { link: s.link }))
  return lines.join('\n')
}

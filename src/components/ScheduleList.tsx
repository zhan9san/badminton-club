'use client'

import type { ScheduledMatch } from '@/lib/domain/schedule'
import { useT } from './I18nProvider'
import { MatchNumber } from './MatchNumber'
import { PairNames } from './PairNames'
import { ui } from './ui'

// The matches of a draft schedule, before it is saved.
export function ScheduleList({ schedule, names }: { schedule: ScheduledMatch[]; names: Record<string, string> }) {
  const { t } = useT()
  const people = (team: string[]) => team.map((id) => ({ id, name: names[id] }))
  return (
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
  )
}

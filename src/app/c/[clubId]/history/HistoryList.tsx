'use client'

import { useState, useTransition } from 'react'
import { loadMoreHistoryAction } from '@/app/actions/sessions'
import { useT } from '@/components/I18nProvider'
import { MatchItem } from '@/components/MatchItem'
import { cx, ui } from '@/components/ui'
import type { MatchView } from '@/lib/server/sessions'

interface Page {
  matches: MatchView[]
  names: Record<string, string>
  myPlayerId: string
  hasMore: boolean
  nextOffset: number
}

export function HistoryList({ clubId, first }: { clubId: string; first: Page }) {
  const { t } = useT()
  const [matches, setMatches] = useState(first.matches)
  const [names, setNames] = useState(first.names)
  const [more, setMore] = useState({ hasMore: first.hasMore, nextOffset: first.nextOffset })
  const [pending, startTransition] = useTransition()

  return (
    <>
      <ul className={ui.list}>
        {matches.map((match) => (
          <MatchItem
            key={match.id}
            match={match}
            names={names}
            myPlayerId={first.myPlayerId}
            clubId={clubId}
            t={t}
            finished
          />
        ))}
      </ul>
      {more.hasMore && (
        <button
          type="button"
          disabled={pending}
          className={cx(ui.button, ui.secondary, 'mt-4 w-full')}
          onClick={() =>
            startTransition(async () => {
              const page = await loadMoreHistoryAction(clubId, more.nextOffset)
              setMatches((current) => [...current, ...page.matches.filter((m) => !current.some((c) => c.id === m.id))])
              setNames((current) => ({ ...current, ...page.names }))
              setMore({ hasMore: page.hasMore, nextOffset: page.nextOffset })
            })
          }
        >
          {t('history.loadMore')}
        </button>
      )}
    </>
  )
}

import { CalendarDays, Clock, ClipboardList, ListOrdered, Swords, Trophy, Users } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteSessionAction, endSessionAction, regenerateWaitingSessionAction, startWaitingSessionAction } from '@/app/actions/sessions'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { SessionBadge } from '@/components/SessionBadge'
import { StandingsTable } from '@/components/StandingsTable'
import { chosenTab } from '@/components/chosenTab'
import { Tabs } from '@/components/Tabs'
import { cx, ui } from '@/components/ui'
import { pairLabel } from '@/lib/domain/format'
import { orNotFound } from '@/lib/server/pages'
import { completedTitle, queuedClone, sessionDetail, type MatchView } from '@/lib/server/sessions'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import { signupHeading } from '../../signups/SignupActions'
import { EditSession } from './EditSession'
import { MatchList, type ListedMatch } from './ScoreForms'

const TABS = ['matches', 'standings'] as const

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ clubId: string; sessionId: string }>
  searchParams: Promise<{ tab?: string; after?: string; queued?: string }>
}) {
  const { clubId, sessionId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const detail = orNotFound(() => sessionDetail(ctx, viewer.accountId, sessionId))
  if (detail.session.clubId !== clubId) notFound()
  const { session, names, matches, standings, isAdmin } = detail
  const lastSaved = matches.reduce<MatchView | null>(
    (last, m) => (m.recordedAt !== null && m.recordedAt >= (last?.recordedAt ?? 0) ? m : last),
    null,
  )
  const finished = matches.filter((m) => m.status === 'finished').length
  const unplayed = matches.length - finished
  const active = session.status === 'active'
  const waiting = session.status === 'waiting'
  const { tab, after, queued } = await searchParams
  // A session being played or up next opens on its matches; a completed one on its results.
  const fallback = session.status === 'completed' ? 'standings' : 'matches'
  await trackView('session', { clubId, tab: chosenTab(tab, TABS) ?? fallback })
  // Set when the previous session's last score or End Session started this one.
  const previous = active ? completedTitle(ctx, viewer.accountId, clubId, after) : null
  // Set when a clone of this session was just put up next.
  const clone = isAdmin ? queuedClone(ctx, viewer.accountId, clubId, queued) : null
  const label = (team: string[]) => pairLabel(team, names)
  const people = (team: string[]) => team.map((id) => ({ id, name: names[id] ?? '?' }))
  const chip = 'inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600'
  const listed = (m: MatchView): ListedMatch => ({
    id: m.id,
    version: m.version,
    labelA: label(m.teamA),
    labelB: label(m.teamB),
    scoreA: m.scoreA,
    scoreB: m.scoreB,
    number: m.number,
    a: people(m.teamA),
    b: people(m.teamB),
    status: m.status,
    later: m.later,
    winner: m.winner,
  })

  const cloneLink = (
    <Link
      href={`/c/${clubId}/sessions/${session.id}/clone`}
      className={cx(ui.button, session.status === 'completed' ? ui.primary : ui.secondary, 'w-full')}
    >
      {t('session.clone')}
    </Link>
  )

  return (
    <main className={ui.page}>
      <SessionBadge status={session.status} t={t} />
      <h1 className="mt-1 text-2xl font-bold">{session.title}</h1>
      <div className="mt-2 mb-2 flex flex-wrap gap-1.5">
        <span className={chip}>
          <CalendarDays aria-hidden className="size-3.5 text-slate-400" />
          {session.date}
        </span>
        <span className={chip}>
          <Users aria-hidden className="size-3.5 text-slate-400" />
          {t('format.players', { count: session.playerCount })}
        </span>
        <span className={chip}>{t('format.court')}</span>
        <span className={chip}>
          <ListOrdered aria-hidden className="size-3.5 text-slate-400" />
          {t('format.matches', { count: session.matchCount })}
        </span>
      </div>
      {session.endsAt && (
        <p className={cx(ui.muted, 'mb-1 flex items-center gap-1')}>
          <Clock aria-hidden className="size-3.5 shrink-0" />
          {t('session.endsAt', { time: session.endsAt })}
        </p>
      )}
      {session.signup && (
        <p className="mb-1 flex items-center gap-1.5">
          <ClipboardList aria-hidden className="size-4 shrink-0 text-emerald-700" />
          <Link href={`/c/${session.clubId}/signups/${session.signup.id}`} className={ui.link}>
            {t('session.fromSignup', { signup: signupHeading(session.signup, t) })}
          </Link>
        </p>
      )}
      {isAdmin && <EditSession sessionId={session.id} title={session.title} date={session.date} />}
      {previous && (
        <p role="status" className={ui.ok}>
          {t('session.previousCompleted', { title: previous })}
        </p>
      )}
      {session.status === 'completed' && (
        <p className="mt-3 font-semibold">
          {t(session.endedAutomatically ? 'session.endedAutomatically' : 'session.completedNote')}
        </p>
      )}
      {session.after.length > 0 && (
        <p className="mt-3 font-semibold" data-testid="up-next">
          {t('session.upNext', { title: session.after.join(t('common.listSeparator')) })}
        </p>
      )}
      {isAdmin && waiting && (
        <div className="mt-3 space-y-3">
          <ActionForm action={startWaitingSessionAction}>
            <input type="hidden" name="sessionId" value={session.id} />
            <SubmitButton className="w-full">{t('session.startNow')}</SubmitButton>
          </ActionForm>
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/c/${clubId}/sessions/new?replace=${session.id}`} className={cx(ui.button, ui.secondary)}>
              {t('session.changePlayers')}
            </Link>
            <ActionForm action={regenerateWaitingSessionAction} className="grid">
              <input type="hidden" name="sessionId" value={session.id} />
              <SubmitButton kind="secondary">{t('session.regenerate')}</SubmitButton>
            </ActionForm>
          </div>
          {cloneLink}
          <ActionForm
            action={deleteSessionAction}
            confirm={t('session.deleteWaitingConfirm')}
            confirmLabel={t('session.delete')}
            danger
          >
            <input type="hidden" name="sessionId" value={session.id} />
            <SubmitButton kind="danger" className="w-full">
              {t('session.delete')}
            </SubmitButton>
          </ActionForm>
        </div>
      )}
      {isAdmin && !waiting && <div className="mt-3">{cloneLink}</div>}
      {clone && (
        <p role="status" className={cx(ui.ok, 'flex items-center justify-between gap-3')}>
          <span>{t('session.clonedUpNext', { title: clone.title })}</span>
          <Link href={`/c/${clubId}/sessions/${clone.id}`} className={cx(ui.link, 'shrink-0')}>
            {t('session.openClone')}
          </Link>
        </p>
      )}

      <Tabs
        label={t('session.tabs')}
        base={`/c/${clubId}/sessions/${session.id}`}
        chosen={chosenTab(tab, TABS)}
        fallback={fallback}
        items={[
          {
            key: 'matches',
            label: t('session.tabMatches'),
            icon: <Swords aria-hidden className="size-4" />,
            count: `${finished}/${session.matchCount}`,
            panel: (
              <>
                <MatchList
                  key={session.id}
                  matches={matches.map(listed)}
                  meId={detail.myPlayerId}
                  isAdmin={isAdmin}
                  active={active}
                  lastSavedId={lastSaved?.id ?? null}
                />
                {isAdmin && active && finished > 0 && (
                  <ActionForm
                    action={endSessionAction}
                    className="mt-6"
                    confirm={t('session.endConfirm', { count: unplayed })}
                    confirmLabel={t('session.end')}
                    danger
                  >
                    <input type="hidden" name="sessionId" value={session.id} />
                    <SubmitButton kind="danger" className="w-full">
                      {t('session.end')}
                    </SubmitButton>
                  </ActionForm>
                )}
                {isAdmin && active && finished === 0 && (
                  <ActionForm
                    action={deleteSessionAction}
                    className="mt-6"
                    confirm={t('session.deleteConfirm')}
                    confirmLabel={t('session.delete')}
                    danger
                  >
                    <input type="hidden" name="sessionId" value={session.id} />
                    <SubmitButton kind="danger" className="w-full">
                      {t('session.delete')}
                    </SubmitButton>
                  </ActionForm>
                )}
              </>
            ),
          },
          {
            key: 'standings',
            label: t('session.tabStandings'),
            icon: <Trophy aria-hidden className="size-4" />,
            panel: (
              <>
                <h2 className={ui.h2}>
                  {session.status === 'completed'
                    ? t('standings.final')
                    : detail.standingsAfter
                      ? t('session.standingsAfter', { n: detail.standingsAfter, total: session.matchCount })
                      : t('standings.title')}
                </h2>
                {detail.standingsAfter ? (
                  <StandingsTable rows={standings} names={names} myPlayerId={detail.myPlayerId} t={t} />
                ) : (
                  <p className={ui.muted}>{t('session.noResults')}</p>
                )}
              </>
            ),
          },
        ]}
      />
    </main>
  )
}

import { CalendarDays, Clock, ClipboardList, ListOrdered, Swords, Trophy, Users } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteSessionAction, endSessionAction, regenerateWaitingSessionAction } from '@/app/actions/sessions'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { SessionBadge } from '@/components/SessionBadge'
import { StandingsTable } from '@/components/StandingsTable'
import { Versus } from '@/components/Versus'
import { chosenTab } from '@/components/chosenTab'
import { Tabs } from '@/components/Tabs'
import { cx, ui } from '@/components/ui'
import { pairLabel } from '@/lib/domain/format'
import { orNotFound } from '@/lib/server/pages'
import { completedTitle, sessionDetail, type MatchView } from '@/lib/server/sessions'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import { signupHeading } from '../../signups/SignupActions'
import { CloneSession } from './CloneSession'
import { EditSession } from './EditSession'
import { MatchLine, ScorePanel, type ScoreTarget } from './ScoreForms'

const TABS = ['matches', 'standings'] as const

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ clubId: string; sessionId: string }>
  searchParams: Promise<{ tab?: string; after?: string }>
}) {
  const { clubId, sessionId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const detail = orNotFound(() => sessionDetail(ctx, viewer.accountId, sessionId))
  if (detail.session.clubId !== clubId) notFound()
  const { session, names, matches, standings, isAdmin } = detail
  const current = matches.find((m) => m.status === 'current') ?? null
  const finished = matches.filter((m) => m.status === 'finished').length
  const unplayed = matches.length - finished
  const active = session.status === 'active'
  const waiting = session.status === 'waiting'
  const { tab, after } = await searchParams
  // A session being played or up next opens on its matches; a completed one on its results.
  const fallback = session.status === 'completed' ? 'standings' : 'matches'
  await trackView('session', { clubId, tab: chosenTab(tab, TABS) ?? fallback })
  // Set when the previous session's last score or End Session started this one.
  const previous = active ? completedTitle(ctx, viewer.accountId, clubId, after) : null
  const label = (team: string[]) => pairLabel(team, names)
  const people = (team: string[]) => team.map((id) => ({ id, name: names[id] ?? '?' }))
  const chip = 'inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600'
  const target = (m: MatchView): ScoreTarget => ({
    id: m.id,
    version: m.version,
    labelA: label(m.teamA),
    labelB: label(m.teamB),
    scoreA: m.scoreA,
    scoreB: m.scoreB,
  })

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
      {waiting && session.after && (
        <p className="mt-3 font-semibold" data-testid="up-next">
          {t('session.upNext', { title: session.after.title })}
        </p>
      )}
      {isAdmin && waiting && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/c/${clubId}/sessions/new?replace=${session.id}`} className={cx(ui.button, ui.secondary)}>
              {t('session.changePlayers')}
            </Link>
            <ActionForm action={regenerateWaitingSessionAction} className="grid">
              <input type="hidden" name="sessionId" value={session.id} />
              <SubmitButton kind="secondary">{t('session.regenerate')}</SubmitButton>
            </ActionForm>
          </div>
          <CloneSession clubId={clubId} sessionId={session.id} primary={false} className="" />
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
      {isAdmin && !waiting && (
        <CloneSession clubId={clubId} sessionId={session.id} primary={session.status === 'completed'} />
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
                {(active || (isAdmin && !waiting)) && (
                  // For administrators this stays after the session ends, so the message of a
                  // save refused because it ended stays on screen.
                  <section
                    className={active ? 'mt-4 rounded-2xl border-2 border-emerald-500 bg-white p-4 shadow-sm' : undefined}
                    data-testid="current-match"
                  >
                    {current && (
                      <>
                        <p className="font-semibold">{t('session.current', { n: current.number, total: session.matchCount })}</p>
                        {!isAdmin && (
                          <div className="mt-3">
                            <Versus a={people(current.teamA)} b={people(current.teamB)} meId={detail.myPlayerId} vs={t('common.vs')} />
                          </div>
                        )}
                      </>
                    )}
                    {isAdmin && (
                      <div className={current ? 'mt-3' : undefined}>
                        <ScorePanel match={current ? target(current) : null} canPlayLater={unplayed > 1} />
                      </div>
                    )}
                    {isAdmin && active && finished > 0 && (
                      <ActionForm
                        action={endSessionAction}
                        className="mt-3"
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
                        className="mt-3"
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
                  </section>
                )}

                <h2 className={ui.h2}>{t('session.allMatches')}</h2>
                <ol className={ui.list} data-testid="all-matches">
                  {matches.map((m) => (
                    <MatchLine
                      key={m.id}
                      number={m.number}
                      a={people(m.teamA)}
                      b={people(m.teamB)}
                      meId={detail.myPlayerId}
                      status={m.status}
                      later={m.later}
                      scoreA={m.scoreA}
                      scoreB={m.scoreB}
                      winner={m.winner}
                      correct={isAdmin && m.status === 'finished' ? target(m) : null}
                      editColumn={isAdmin}
                    />
                  ))}
                </ol>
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

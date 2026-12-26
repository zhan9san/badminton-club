import { CalendarPlus, ChevronRight, Clock, ListOrdered, MapPin, Swords, Trophy, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { addToSignupAction, copyToNextWeekAction, deleteSignupAction, removeFromSignupAction } from '@/app/actions/signups'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { Avatar } from '@/components/Avatar'
import { CopyButton } from '@/components/CopyButton'
import { DateTile, SpotsBar } from '@/components/DateTile'
import { SessionBadge } from '@/components/SessionBadge'
import { StandingsTable } from '@/components/StandingsTable'
import { chosenTab } from '@/components/chosenTab'
import { Tabs } from '@/components/Tabs'
import { cx, ui } from '@/components/ui'
import { pairLabel } from '@/lib/domain/format'
import { copyText, dayLabel } from '@/lib/domain/signups'
import { leaders, type StandingRow } from '@/lib/domain/standings'
import { signupDetail, signupLink, type SignupSession } from '@/lib/server/signups'
import { getCtx, getT, requireViewer, siteUrl, trackView } from '@/lib/server/web'
import { PhaseLabel, SignupActions } from '../SignupActions'
import { EditSignup } from '../SignupForm'

const TABS = ['list', 'sessions', 'standings'] as const

export default async function SignupPage({
  params,
  searchParams,
}: {
  params: Promise<{ clubId: string; signupId: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const { clubId, signupId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  // The link's page handles a sign-up that is gone or belongs to a club the person is not in.
  if (!signupLink(ctx, viewer.accountId, signupId)?.member) redirect(`/s/${signupId}`)
  const detail = signupDetail(ctx, viewer.accountId, signupId)
  const { signup, me, sessions, standings, names } = detail
  if (signup.clubId !== clubId) notFound()
  const base = `/c/${clubId}/signups/${signup.id}`
  // Tabs appear once a session has started from the sign-up.
  const hasTabs = sessions.length > 0
  const chosen = chosenTab((await searchParams).tab, TABS)
  // It opens on the session being played, and otherwise on the results.
  const fallback = signup.liveSessionId ? 'sessions' : 'standings'
  await trackView('signup', { clubId, tab: hasTabs ? (chosen ?? fallback) : null })
  const link = `${await siteUrl()}/s/${signup.id}`
  const text = copyText(
    {
      ...signup,
      clubName: detail.clubName,
      list: signup.list.map((e) => e.name),
      waiting: signup.waiting.map((e) => e.name),
      link,
    },
    t,
  )
  const record = (rows: StandingRow[]) =>
    rows.map((row) => `${names[row.playerId] ?? '?'} ${row.wins}–${row.losses}`).join(' · ')

  // A list can pass 20 players: the place has its own column, so names line up past 9, and
  // rows have the same height as other lists, so each player stands apart. The list goes on with
  // a row for each spot still open, so the players can see at a glance how many can still join.
  const place = (n: number) => <span className="w-6 shrink-0 text-right text-sm text-slate-400 tabular-nums">{n}</span>
  const entries = (list: { playerId: string; name: string }[], testId: string, openSpots = 0) => (
    <ol className={ui.list} data-testid={testId}>
      {list.map((entry, index) => (
        <li key={entry.playerId} className={ui.row}>
          {place(index + 1)}
          <Avatar name={entry.name} />
          <span
            className={cx('min-w-0 flex-1', entry.playerId === me.playerId && 'font-semibold text-emerald-700')}
            data-testid="signup-name"
          >
            {entry.name}
          </span>
          {me.isAdmin && (
            <ActionForm action={removeFromSignupAction} showOk={false}>
              <input type="hidden" name="signupId" value={signup.id} />
              <input type="hidden" name="playerId" value={entry.playerId} />
              <SubmitButton kind="secondary" className="min-h-9 px-3 py-1 text-sm">
                <span aria-hidden>{t('signup.remove')}</span>
                <span className="sr-only">{t('signup.removeName', { name: entry.name })}</span>
              </SubmitButton>
            </ActionForm>
          )}
        </li>
      ))}
      {Array.from({ length: openSpots }, (_, index) => (
        <li key={`open-${index}`} className={ui.row} data-testid="open-spot">
          {place(list.length + index + 1)}
          <span aria-hidden className="size-8 shrink-0 rounded-full border-2 border-dashed border-slate-200" />
          <span className="flex-1 text-slate-400">{t('signup.openSpot')}</span>
        </li>
      ))}
    </ol>
  )

  const listTab = (
    <>
      <CopyButton text={text} label={t('signup.copy')} className={cx(hasTabs ? 'mt-4' : 'mt-2', 'w-full')} />

      <div className="mt-6 mb-2 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t('signup.count', { count: signup.list.length, spots: signup.spots })}</h2>
        <SpotsBar filled={signup.list.length} spots={signup.spots} className="w-28" />
      </div>
      {entries(signup.list, 'signup-list', Math.max(0, signup.spots - signup.list.length))}
      {signup.waiting.length > 0 && (
        <>
          <h2 className={ui.h2}>{t('signup.waitingTitle')}</h2>
          {entries(signup.waiting, 'signup-waiting')}
        </>
      )}

      {me.isAdmin && (
        <div className="mt-6 space-y-3">
          {detail.addable.length > 0 && (
            <ActionForm action={addToSignupAction} className={cx(ui.card, 'space-y-2')} showOk={false}>
              <input type="hidden" name="signupId" value={signup.id} />
              <label htmlFor="addPlayer" className={ui.label}>
                {t('signup.addPlayer')}
              </label>
              <div className="flex gap-2">
                <select id="addPlayer" name="playerId" className={ui.input}>
                  {detail.addable.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <SubmitButton kind="secondary" className="shrink-0 gap-1.5">
                  <UserPlus aria-hidden className="size-5" />
                  {t('signup.add')}
                </SubmitButton>
              </div>
            </ActionForm>
          )}
          <EditSignup
            clubId={clubId}
            signupId={signup.id}
            values={{
              date: signup.date,
              start: signup.start,
              end: signup.end,
              venue: signup.venue,
              spots: signup.spots,
              deadline: signup.deadline,
            }}
          />
          <ActionForm action={copyToNextWeekAction}>
            <input type="hidden" name="clubId" value={clubId} />
            <input type="hidden" name="signupId" value={signup.id} />
            <SubmitButton kind="secondary" className="w-full gap-2">
              <CalendarPlus aria-hidden className="size-5" />
              {t('signup.copyNextWeek')}
            </SubmitButton>
          </ActionForm>
          <ActionForm
            action={deleteSignupAction}
            confirm={t(hasTabs ? 'signup.deleteConfirmSessions' : 'signup.deleteConfirm', {
              count: signup.list.length + signup.waiting.length,
            })}
            confirmLabel={t('signup.delete')}
            danger
          >
            <input type="hidden" name="signupId" value={signup.id} />
            <SubmitButton kind="danger" className="w-full">
              {t('signup.delete')}
            </SubmitButton>
          </ActionForm>
        </div>
      )}
    </>
  )

  const sessionLine = (s: SignupSession) =>
    s.current
      ? t('signup.sessionCurrent', {
          n: s.current.number,
          total: s.matchCount,
          a: pairLabel(s.current.teamA, names),
          b: pairLabel(s.current.teamB, names),
        })
      : null

  const sessionsTab = (
    <>
      <ul className={cx(ui.list, 'mt-4')} data-testid="signup-sessions">
        {sessions.map((s) => {
          const top = s.standings.filter((row) => row.played > 0).slice(0, 3)
          return (
            <li key={s.id}>
              <Link href={`/c/${clubId}/sessions/${s.id}`} className="flex items-center gap-3 px-4 py-3" data-testid="signup-session">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{s.title}</span>
                    <SessionBadge status={s.status} t={t} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {s.after.length > 0
                      ? t('signup.startsAfter', { title: s.after.join(t('common.listSeparator')) })
                      : t('sessions.progress', { finished: s.finished, total: s.matchCount })}{' '}
                    · {t('signup.sessionPlayers', { count: s.playerCount })}
                  </p>
                  {s.current ? (
                    <p className="mt-1 text-sm">{sessionLine(s)}</p>
                  ) : (
                    top.length > 0 && <p className="mt-1 text-sm">{t('signup.sessionTop', { list: record(top) })}</p>
                  )}
                </div>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-300" />
              </Link>
            </li>
          )
        })}
      </ul>
      {me.isAdmin && signup.isToday && (
        <Link href={`/c/${clubId}/sessions/new?signup=${signup.id}`} className={cx(ui.button, ui.secondary, 'mt-3 w-full')}>
          {t('signup.startSession')}
        </Link>
      )}
    </>
  )

  const standingsTab = (
    <>
      <p className={cx(ui.muted, 'mt-4 mb-2')}>
        {t('signup.standingsSummary', { sessions: sessions.length, matches: standings.finished })}
      </p>
      {standings.finished > 0 ? (
        <>
          <StandingsTable
            rows={standings.rows}
            names={names}
            myPlayerId={me.playerId}
            t={t}
            played
            missed={standings.missed}
          />
          <p className={cx(ui.muted, 'mt-2')}>
            {t('standings.playedNote')}
            {standings.missed.length > 0 && <> {t('standings.missedNote')}</>}
          </p>
        </>
      ) : (
        <p className={ui.muted}>{t('session.noResults')}</p>
      )}

      <h2 className={ui.h2}>{t('signup.bySession')}</h2>
      <ul className={ui.list} data-testid="signup-by-session">
        {/* Sessions up next have no results yet. */}
        {sessions.filter((s) => s.status !== 'waiting').map((s) => {
          const first = leaders(s.standings)
          const line =
            sessionLine(s) ??
            (first.length ? t(first.length > 1 ? 'signup.winners' : 'signup.winner', { list: record(first) }) : null)
          return (
            <li key={s.id}>
              <Link href={`/c/${clubId}/sessions/${s.id}?tab=standings`} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  {s.title}
                  {line && <> · {line}</>}
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-300" />
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )

  return (
    <main className={ui.page}>
      <div className="flex items-start gap-4">
        <DateTile date={signup.date} t={t} large />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-xl font-bold">
              <span className="sr-only">{dayLabel(signup.date, t)} </span>
              <span className="flex items-center gap-1.5">
                <Clock aria-hidden className="size-5 text-slate-400" />
                {signup.start}–{signup.end}
              </span>
            </h1>
            <PhaseLabel phase={signup.phase} t={t} />
          </div>
          {signup.venue && (
            <p className="mt-1 flex items-center gap-1.5">
              <MapPin aria-hidden className="size-4 shrink-0 text-slate-400" />
              <span className="min-w-0 break-words">{signup.venue}</span>
            </p>
          )}
          <p className={cx(ui.muted, 'mt-1')}>{t('signup.closes', { time: signup.deadline })}</p>
        </div>
      </div>

      <SignupActions
        signup={signup}
        mine={me.place}
        meActive={me.active}
        isAdmin={me.isAdmin}
        t={t}
        withSession={!hasTabs}
      />

      {hasTabs ? (
        <Tabs
          label={t('signup.tabs')}
          base={base}
          chosen={chosen}
          fallback={fallback}
          items={[
            {
              key: 'list',
              label: t('signup.tabList'),
              icon: <ListOrdered aria-hidden className="size-4" />,
              count: `${signup.list.length}/${signup.spots}`,
              panel: listTab,
            },
            {
              key: 'sessions',
              label: t('signup.tabSessions'),
              icon: <Swords aria-hidden className="size-4" />,
              count: String(sessions.length),
              panel: sessionsTab,
            },
            {
              key: 'standings',
              label: t('signup.tabStandings'),
              icon: <Trophy aria-hidden className="size-4" />,
              panel: standingsTab,
            },
          ]}
        />
      ) : (
        listTab
      )}
    </main>
  )
}

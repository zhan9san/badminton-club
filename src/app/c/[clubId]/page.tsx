import { Bell, ChevronRight, Clock, MapPin, Pencil, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { AvatarStack } from '@/components/Avatar'
import { DateTile, SpotsBar } from '@/components/DateTile'
import { Versus, type PlayerName } from '@/components/Versus'
import { cx, ui } from '@/components/ui'
import { dayLabel } from '@/lib/domain/signups'
import type { Translate } from '@/lib/i18n/messages'
import { orNotFound } from '@/lib/server/pages'
import { clubHome, type HomeCard } from '@/lib/server/sessions'
import { homeSignups, type SignupListItem } from '@/lib/server/signups'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import { SignupActions, PhaseLabel } from './signups/SignupActions'

// Where the viewer stands in a session they play in, when they are not in the match being played.
function myPlace(card: HomeCard, t: Translate): string | null {
  const mine = card.mine
  const total = card.matchCount
  if (!mine || mine.kind === 'playing') return null
  if (mine.kind === 'next') return t('card.next', { n: mine.matchNumber, total })
  if (mine.kind === 'later') return t('card.later', { count: mine.matchesAway, n: mine.matchNumber, total })
  return t('card.done')
}

function SessionCard({
  card,
  href,
  isAdmin,
  names,
  meId,
  t,
}: {
  card: HomeCard
  href: string
  isAdmin: boolean
  names: Record<string, string>
  meId: string
  t: Translate
}) {
  const team = (ids: string[]): PlayerName[] => ids.map((id) => ({ id, name: names[id] ?? '?' }))
  const place = myPlace(card, t)
  return (
    <Link
      href={href}
      className="block rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-700 p-4 text-white shadow-md shadow-emerald-900/10"
      data-testid="session-card"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
          <span className="size-2 rounded-full bg-lime-300" />
          {t('card.live')}
        </span>
        <span className="truncate text-sm text-emerald-50">{card.title}</span>
      </div>
      <p className="mt-3 text-sm text-emerald-50">{t(card.mine?.kind === 'playing' ? 'card.playing' : 'card.nowPlaying')}</p>
      <p className="text-4xl font-bold tracking-tight tabular-nums">
        {t('match.label', { n: card.currentMatchNumber, total: card.matchCount })}
      </p>
      {card.current && (
        <div className="mt-4 rounded-xl bg-white/10 p-3">
          <Versus a={team(card.current.teamA)} b={team(card.current.teamB)} meId={meId} dark vs={t('common.vs')} />
        </div>
      )}
      {place && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-950">
          <Bell aria-hidden className="size-3.5" />
          {place}
        </p>
      )}
      {isAdmin && (
        <span className={cx(ui.button, 'mt-4 flex w-full gap-2 bg-white font-semibold text-emerald-700')}>
          <Pencil aria-hidden className="size-4" />
          {t('card.enterScore')}
        </span>
      )}
      <div className="mt-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white" style={{ width: `${(card.finished / card.matchCount) * 100}%` }} />
        </div>
        <p className="mt-1.5 flex justify-between text-xs text-emerald-50">
          <span>{t('sessions.progress', { finished: card.finished, total: card.matchCount })}</span>
          {!isAdmin && (
            <span className="inline-flex items-center">
              {t('card.openSession')}
              <ChevronRight aria-hidden className="size-4" />
            </span>
          )}
        </p>
      </div>
    </Link>
  )
}

function SignupCard({
  signup,
  href,
  meActive,
  isAdmin,
  t,
}: {
  signup: SignupListItem
  href: string
  meActive: boolean
  isAdmin: boolean
  t: Translate
}) {
  return (
    <section className={cx(ui.card, 'mb-3')} data-testid="signup-card">
      <Link href={href} className="block">
        <span className="sr-only">{dayLabel(signup.date, t)}</span>
        <div className="flex gap-3">
          <DateTile date={signup.date} t={t} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="flex items-center gap-1.5 font-semibold">
                <Clock aria-hidden className="size-4 text-slate-400" />
                {signup.start}–{signup.end}
              </p>
              <PhaseLabel phase={signup.phase} t={t} />
            </div>
            {signup.venue && (
              <p className="mt-1 flex items-center gap-1.5 text-slate-700">
                <MapPin aria-hidden className="size-4 shrink-0 text-slate-400" />
                <span className="truncate">{signup.venue}</span>
              </p>
            )}
            {signup.phase === 'open' && (
              <p className="mt-1 text-sm text-slate-500">{t('signup.closes', { time: signup.deadlineLabel })}</p>
            )}
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <AvatarStack names={signup.list.map((e) => e.name)} />
          <span className="text-sm font-medium text-slate-700">
            {t('signup.count', { count: signup.list.length, spots: signup.spots })}
            {signup.waiting.length > 0 && ` · ${t('signup.waitingCount', { count: signup.waiting.length })}`}
          </span>
        </div>
        <SpotsBar filled={signup.list.length} spots={signup.spots} className="mt-2" />
      </Link>
      <SignupActions signup={signup} mine={signup.mine} meActive={meActive} isAdmin={isAdmin} t={t} />
    </section>
  )
}

export default async function ClubHomePage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const { t } = await getT()
  const ctx = await getCtx()
  const home = orNotFound(() => clubHome(ctx, viewer.accountId, clubId))
  await trackView('home', { clubId })
  const signups = homeSignups(ctx, viewer.accountId, clubId)
  const isAdmin = home.me.role === 'admin'
  const base = `/c/${clubId}`
  const sectionLabel = 'mb-2 mt-6 text-xs font-semibold tracking-wide text-slate-500 uppercase'

  return (
    <main className={ui.page}>
      <p className="text-sm text-slate-500">{dayLabel(home.today, t)}</p>
      <h1 className="mb-4 text-2xl font-bold">{t('home.hi', { name: home.me.name })}</h1>

      <div className="space-y-3">
        {home.cards.map((card) => (
          <SessionCard
            key={card.sessionId}
            card={card}
            href={`${base}/sessions/${card.sessionId}`}
            isAdmin={isAdmin}
            names={home.names}
            meId={home.me.id}
            t={t}
          />
        ))}
        {home.next.map((card) => (
          <Link
            key={card.sessionId}
            href={`${base}/sessions/${card.sessionId}`}
            className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900"
            data-testid="next-session-card"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{card.title}</span>
              <span className="mt-1 block">{t('card.nextSession', { n: card.firstMatchNumber, total: card.matchCount })}</span>
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0" />
          </Link>
        ))}
        {isAdmin && home.pendingRequests > 0 && (
          <Link
            href={`${base}/members`}
            className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-amber-900"
          >
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <UserPlus aria-hidden className="size-5" />
            </span>
            <span className="flex-1 font-medium">
              {home.pendingRequests === 1
                ? t('home.joinRequest')
                : t('home.joinRequests', { count: home.pendingRequests })}
            </span>
            <ChevronRight aria-hidden className="size-5 text-amber-700" />
          </Link>
        )}
      </div>

      {signups.signups.length > 0 && (
        <>
          <h2 className={sectionLabel}>{t('signups.title')}</h2>
          {signups.signups.map((signup) => (
            <SignupCard
              key={signup.id}
              signup={signup}
              href={`${base}/signups/${signup.id}`}
              meActive={signups.meActive}
              isAdmin={isAdmin}
              t={t}
            />
          ))}
        </>
      )}
    </main>
  )
}

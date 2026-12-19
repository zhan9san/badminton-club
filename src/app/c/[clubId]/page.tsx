import Link from 'next/link'
import { cx, ui } from '@/components/ui'
import { orNotFound } from '@/lib/server/pages'
import { clubHome, type HomeCard } from '@/lib/server/sessions'
import { homeSignups } from '@/lib/server/signups'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import type { Translate } from '@/lib/i18n/messages'
import { SignupActions, signupHeading } from './signups/SignupActions'

function cardLines(card: HomeCard, isAdmin: boolean, t: Translate): string[] {
  const total = card.matchCount
  const lines: string[] = []
  if (isAdmin || !card.mine || card.mine.kind === 'done') {
    lines.push(t('card.nowPlaying', { title: card.title, n: card.currentMatchNumber, total }))
  }
  const mine = card.mine
  if (mine) {
    if (mine.kind === 'playing') lines.push(t('card.playing', { n: mine.matchNumber, total }))
    if (mine.kind === 'next') lines.push(t('card.next', { n: mine.matchNumber, total }))
    if (mine.kind === 'later') lines.push(t('card.later', { count: mine.matchesAway, n: mine.matchNumber, total }))
    if (mine.kind === 'done') lines.push(t('card.done'))
  }
  if (!isAdmin && mine && mine.kind !== 'done') lines.unshift(card.title)
  return lines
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

  return (
    <main className={ui.page}>
      {home.cards.map((card) => (
        <Link
          key={card.sessionId}
          href={`${base}/sessions/${card.sessionId}`}
          className="mb-3 block rounded-xl bg-emerald-600 p-4 text-white shadow-sm"
          data-testid="session-card"
        >
          {cardLines(card, isAdmin, t).map((line, i) => (
            <p key={i} className={i === 0 ? 'font-semibold' : 'mt-1 text-emerald-50'}>
              {line}
            </p>
          ))}
          {isAdmin && <p className="mt-2 text-sm underline">{t('card.enterScore')}</p>}
        </Link>
      ))}
      {home.next.map((card) => (
        <Link
          key={card.sessionId}
          href={`${base}/sessions/${card.sessionId}`}
          className="mb-3 block rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-900"
          data-testid="next-session-card"
        >
          <p className="font-semibold">{card.title}</p>
          <p className="mt-1">{t('card.nextSession', { n: card.firstMatchNumber, total: card.matchCount })}</p>
        </Link>
      ))}
      {signups.signups.map((signup) => (
        <section key={signup.id} className={cx(ui.card, 'mb-3')} data-testid="signup-card">
          <Link href={`${base}/signups/${signup.id}`} className="block">
            <p className="font-semibold">{signupHeading(signup, t)}</p>
            <p className={cx(ui.muted, 'mt-1')}>
              {t('signup.count', { count: signup.list.length, spots: signup.spots })}
              {signup.waiting.length > 0 && ` · ${t('signup.waitingCount', { count: signup.waiting.length })}`}
              {signup.phase === 'open' && ` · ${t('signup.closes', { time: signup.deadlineLabel })}`}
            </p>
          </Link>
          <SignupActions signup={signup} mine={signup.mine} meActive={signups.meActive} isAdmin={isAdmin} t={t} />
        </section>
      ))}
      {isAdmin && home.pendingRequests > 0 && (
        <Link href={`${base}/members`} className="mb-3 block rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
          {t('home.joinRequests', { count: home.pendingRequests })}
        </Link>
      )}
      <nav className={cx(ui.list, 'mt-2')}>
        <Link href={`${base}/matches`} className={ui.row}>
          {t('home.myMatches')} <span aria-hidden>›</span>
        </Link>
        <Link href={`${base}/history`} className={ui.row}>
          {t('home.myHistory')} <span aria-hidden>›</span>
        </Link>
        <Link href={`${base}/signups`} className={ui.row}>
          {t('home.signups')} <span aria-hidden>›</span>
        </Link>
        <Link href={`${base}/sessions`} className={ui.row}>
          {t('home.sessions')} <span aria-hidden>›</span>
        </Link>
        {isAdmin && (
          <Link href={`${base}/members`} className={ui.row}>
            {t('home.members')} <span aria-hidden>›</span>
          </Link>
        )}
        <Link href={`${base}/settings`} className={ui.row}>
          {t('home.settings')} <span aria-hidden>›</span>
        </Link>
      </nav>
      <p className={cx(ui.muted, 'mt-4')}>{t('home.hello', { name: home.me.name })}</p>
    </main>
  )
}

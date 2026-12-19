import { ChevronRight, History, Languages, LogOut, Settings, ShieldCheck, UserCog, Users, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { signOutAction } from '@/app/actions/auth'
import type { Lang, Translate } from '@/lib/i18n/messages'
import { Avatar } from './Avatar'
import { LanguageSwitch } from './LanguageSwitch'
import { cx, ui } from './ui'

function Row({ icon: Icon, tint, children, right }: { icon: LucideIcon; tint: string; children: ReactNode; right?: ReactNode }) {
  return (
    <>
      <span className={cx('inline-flex size-8 shrink-0 items-center justify-center rounded-lg', tint)}>
        <Icon aria-hidden className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {right === undefined ? <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-300" /> : right}
    </>
  )
}

function LinkRow({ href, ...row }: { href: string; icon: LucideIcon; tint: string; children: ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3">
      <Row {...row} />
    </Link>
  )
}

const group = 'divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white'
const groupLabel = 'mb-2 mt-6 text-xs font-semibold tracking-wide text-slate-500 uppercase'

// Me: the user, the club's screens that are not tabs, the account, language and signing out.
// Without a club it shows only what belongs to the account.
export function MeScreen({
  t,
  lang,
  email,
  isOwner,
  club,
}: {
  t: Translate
  lang: Lang
  email: string
  isOwner: boolean
  club: { id: string; name: string; playerName: string; isAdmin: boolean } | null
}) {
  const base = club ? `/c/${club.id}` : ''
  return (
    <main className={ui.page}>
      <div className="flex items-center gap-4">
        <Avatar name={club?.playerName ?? email} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{club?.playerName ?? email}</h1>
          {club && (
            <p className="truncate text-sm text-slate-500">
              {t(club.isAdmin ? 'me.admin' : 'me.member')} · {club.name}
            </p>
          )}
        </div>
      </div>

      {club && (
        <>
          <h2 className={groupLabel}>{club.name}</h2>
          <nav className={group} data-testid="me-club">
            <LinkRow href={`${base}/history`} icon={History} tint="bg-sky-50 text-sky-600">
              {t('home.myHistory')}
            </LinkRow>
            {club.isAdmin && (
              <LinkRow href={`${base}/members`} icon={Users} tint="bg-emerald-50 text-emerald-600">
                {t('home.members')}
              </LinkRow>
            )}
            <LinkRow href={`${base}/settings`} icon={Settings} tint="bg-slate-100 text-slate-600">
              {t('home.settings')}
            </LinkRow>
          </nav>
        </>
      )}

      <h2 className={groupLabel}>{t('me.accountGroup')}</h2>
      <div className={group}>
        <LinkRow href="/account" icon={UserCog} tint="bg-violet-50 text-violet-600">
          {t('menu.account')}
        </LinkRow>
        <div className="flex items-center gap-3 px-4 py-2.5">
          <Row icon={Languages} tint="bg-amber-50 text-amber-600" right={<LanguageSwitch lang={lang} />}>
            {t('me.language')}
          </Row>
        </div>
        {isOwner && (
          <LinkRow href="/platform" icon={ShieldCheck} tint="bg-slate-100 text-slate-600">
            {t('menu.platform')}
          </LinkRow>
        )}
      </div>

      <form action={signOutAction} className={cx(group, 'mt-6')}>
        <button type="submit" className="flex w-full items-center gap-3 px-4 py-3 text-left">
          <Row icon={LogOut} tint="bg-red-50 text-red-600" right={null}>
            <span className="text-red-700">{t('menu.signOut')}</span>
          </Row>
        </button>
      </form>
    </main>
  )
}

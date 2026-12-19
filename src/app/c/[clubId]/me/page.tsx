import { MeScreen } from '@/components/MeScreen'
import { requireMember } from '@/lib/server/clubs'
import { orNotFound } from '@/lib/server/pages'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

export default async function ClubMePage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { lang, t } = await getT()
  const { club, me } = orNotFound(() => requireMember(ctx, viewer.accountId, clubId))
  await trackView('me', { clubId })
  return (
    <MeScreen
      t={t}
      lang={lang}
      email={viewer.email}
      isOwner={viewer.isOwner}
      club={{ id: club.id, name: club.name, playerName: me.display_name, isAdmin: me.role === 'admin' }}
    />
  )
}

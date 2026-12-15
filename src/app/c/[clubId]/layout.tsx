import { TopBar } from '@/components/TopBar'
import { rememberClub, requireMember } from '@/lib/server/clubs'
import { orNotFound } from '@/lib/server/pages'
import { getCtx, requireViewer } from '@/lib/server/web'

export default async function ClubLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ clubId: string }>
}) {
  const { clubId } = await params
  const viewer = await requireViewer(`/c/${clubId}`)
  const ctx = await getCtx()
  const { club } = orNotFound(() => requireMember(ctx, viewer.accountId, clubId))
  rememberClub(ctx, viewer.accountId, clubId)
  return (
    <>
      <TopBar clubId={club.id} clubName={club.name} />
      {children}
    </>
  )
}

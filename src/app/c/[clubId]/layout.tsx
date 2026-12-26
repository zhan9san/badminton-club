import { redirect } from 'next/navigation'
import { TopBar } from '@/components/TopBar'
import { membership, rememberClub, requireMember } from '@/lib/server/clubs'
import { orNotFound } from '@/lib/server/pages'
import { getCtx, openedPath, requireViewer } from '@/lib/server/web'

export default async function ClubLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ clubId: string }>
}) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  // People also share a sign-up by its page's own address. Outside the club it leads to the same
  // page as the sign-up's link, where they can ask to join; other pages do not exist for them.
  if (!membership(ctx, viewer.accountId, clubId)) {
    const signupId = (await openedPath()).match(/^\/c\/[^/]+\/signups\/([^/]+)$/)?.[1]
    if (signupId && signupId !== 'new') redirect(`/s/${signupId}`)
  }
  const { club } = orNotFound(() => requireMember(ctx, viewer.accountId, clubId))
  rememberClub(ctx, viewer.accountId, clubId)
  return (
    <>
      <TopBar clubId={club.id} clubName={club.name} />
      {children}
    </>
  )
}

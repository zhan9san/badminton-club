import { redirect } from 'next/navigation'
import { MeScreen } from '@/components/MeScreen'
import { TopBar } from '@/components/TopBar'
import { myClubs } from '@/lib/server/clubs'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'

// Me before the user is in any club. Once they are in one, Me belongs to the club last opened.
export default async function MePage() {
  const viewer = await requireViewer('/me')
  const clubs = myClubs(await getCtx(), viewer.accountId)
  if (clubs.length > 0) {
    const club = clubs.find((c) => c.id === viewer.lastClubId) ?? clubs[0]
    redirect(`/c/${club.id}/me`)
  }
  const { lang, t } = await getT()
  await trackView('me')
  return (
    <>
      <TopBar />
      <MeScreen t={t} lang={lang} email={viewer.email} isOwner={viewer.isOwner} club={null} />
    </>
  )
}

import { redirect } from 'next/navigation'
import { myClubs } from '@/lib/server/clubs'
import { getCtx, requireViewer } from '@/lib/server/web'

export default async function Index() {
  const viewer = await requireViewer()
  const clubs = myClubs(await getCtx(), viewer.accountId)
  if (clubs.length === 0) redirect('/welcome')
  const club = clubs.find((c) => c.id === viewer.lastClubId) ?? clubs[0]
  redirect(`/c/${club.id}`)
}

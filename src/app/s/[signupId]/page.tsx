import { redirect } from 'next/navigation'
import { TopBar } from '@/components/TopBar'
import { ui } from '@/components/ui'
import { signupLink } from '@/lib/server/signups'
import { getCtx, getT, requireViewer } from '@/lib/server/web'

// The link a sign-up shares in the group chat. It logs the person in first, then opens the
// sign-up for members; anyone else learns only the club's name.
export default async function SignupLinkPage({ params }: { params: Promise<{ signupId: string }> }) {
  const { signupId } = await params
  const viewer = await requireViewer(`/s/${signupId}`)
  const { t } = await getT()
  const found = signupLink(await getCtx(), viewer.accountId, signupId)
  if (found?.member) redirect(`/c/${found.clubId}/signups/${signupId}`)
  return (
    <>
      <TopBar />
      <main className={ui.page}>
        <p className={ui.card}>{found ? t('signup.members', { club: found.clubName }) : t('signup.gone')}</p>
      </main>
    </>
  )
}

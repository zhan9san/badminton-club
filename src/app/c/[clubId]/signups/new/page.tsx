import { ui } from '@/components/ui'
import { defaultDeadline } from '@/lib/domain/signups'
import { orNotFound } from '@/lib/server/pages'
import { signupDefaults } from '@/lib/server/signups'
import { getCtx, getT, requireViewer, trackView } from '@/lib/server/web'
import { SignupForm } from '../SignupForm'

export default async function NewSignupPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params
  const viewer = await requireViewer()
  const ctx = await getCtx()
  const { t } = await getT()
  const values = orNotFound(() => signupDefaults(ctx, viewer.accountId, clubId))
  await trackView('newSignup', { clubId })
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>{t('signup.newTitle')}</h1>
      <SignupForm clubId={clubId} values={{ ...values, deadline: defaultDeadline(values.date, values.start) }} />
    </main>
  )
}

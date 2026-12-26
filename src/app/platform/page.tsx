import { notFound, redirect } from 'next/navigation'
import { requireViewer } from '@/lib/server/web'

// Platform opens on its first tab.
export default async function PlatformPage() {
  const viewer = await requireViewer('/platform')
  if (!viewer.isOwner) notFound()
  redirect('/platform/users')
}

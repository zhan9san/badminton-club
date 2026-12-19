export type TabKey = 'home' | 'matches' | 'signups' | 'sessions' | 'me'

// Which tab of the tab bar a path belongs to. A screen inside a section keeps its tab: a session
// keeps Sessions and a sign-up keeps Sign-ups. My History, Members, Club Settings, Account and
// Platform are opened from Me and keep Me. Other screens, such as joining a club, have none.
export function tabOf(path: string, clubId: string): TabKey | null {
  const base = `/c/${clubId}`
  if (path === base || path === `${base}/`) return 'home'
  if (path.startsWith(`${base}/`)) {
    const section = path.slice(base.length + 1).split('/')[0]
    if (section === 'matches') return 'matches'
    if (section === 'signups') return 'signups'
    if (section === 'sessions') return 'sessions'
    return 'me'
  }
  if (/^\/(me|account|platform)(\/|$)/.test(path)) return 'me'
  return null
}

import type { Translate } from '@/lib/i18n/messages'
import type { PlayerListItem } from '@/lib/server/clubs'

export function playerTags(player: PlayerListItem, t: Translate): string {
  const tags = [t(player.status === 'account' ? 'status.account' : player.status === 'invited' ? 'status.invited' : 'status.none')]
  if (player.role === 'admin' && player.status === 'account') tags.push(t('status.admin'))
  if (!player.active) tags.push(t('status.inactive'))
  if (player.isMe) tags.push(t('status.you'))
  return tags.join(' · ')
}

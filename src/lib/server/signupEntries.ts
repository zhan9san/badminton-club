import { dateTimeIn } from '@/lib/domain/format'
import { phaseAt } from '@/lib/domain/signups'
import type { Ctx } from './context'
import { get, run } from './db'

// Adds a player at the end, unless they are already on the sign-up.
export function addEntry(ctx: Ctx, signupId: string, playerId: string, accountId: string) {
  run(
    ctx.db,
    `INSERT OR IGNORE INTO signup_entries (signup_id, player_id, seq, added_by, created_at)
     SELECT ?, ?, COALESCE(MAX(seq), 0) + 1, ?, ? FROM signup_entries WHERE signup_id = ?`,
    signupId,
    playerId,
    accountId,
    ctx.now,
    signupId,
  )
}

// Someone whose join request came from a sign-up's link goes on that sign-up once they are a
// member, as if they had tapped Sign Up now: not after its deadline, nor as an inactive player.
export function signUpFromRequest(ctx: Ctx, request: { club_id: string; account_id: string; signup_id: string | null }) {
  if (!request.signup_id) return
  const signup = get<{ date: string; start: string; end: string; deadline: string; time_zone: string }>(
    ctx.db,
    `SELECT s.date, s.start_time AS start, s.end_time AS end, s.deadline, c.time_zone
     FROM signups s JOIN clubs c ON c.id = s.club_id WHERE s.id = ? AND s.club_id = ?`,
    request.signup_id,
    request.club_id,
  )
  const player = get<{ id: string }>(
    ctx.db,
    'SELECT id FROM players WHERE club_id = ? AND account_id = ? AND active = 1',
    request.club_id,
    request.account_id,
  )
  if (!signup || !player || phaseAt(signup, dateTimeIn(signup.time_zone, ctx.now)) !== 'open') return
  addEntry(ctx, request.signup_id, player.id, request.account_id)
}

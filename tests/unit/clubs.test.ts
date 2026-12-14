import { describe, expect, test } from 'vitest'
import { createLogin, resolveViewer } from '@/lib/server/auth'
import {
  addPlayer,
  approveAsExistingPlayer,
  createClub,
  leaveClub,
  mergePlayers,
  membership,
  platformCreateClub,
  removeMember,
  renamePlayer,
  requestToJoin,
  setAdmin,
  clubById,
} from '@/lib/server/clubs'
import { get } from '@/lib/server/db'
import type { AppError } from '@/lib/server/errors'
import { makeAccount, makeClub, makeMember, testCtx } from './helpers'

function code(fn: () => unknown): string {
  try {
    fn()
  } catch (error) {
    return (error as AppError).code
  }
  return 'no error'
}

describe('clubs', () => {
  test('an account can create at most 5 clubs; the platform owner has no limit', () => {
    const ctx = testCtx()
    const jack = makeAccount(ctx, 'jack@example.test')
    for (let i = 0; i < 5; i++) createClub(ctx, jack, { name: `C${i}`, timeZone: 'UTC', playerName: 'Jack' })
    expect(code(() => createClub(ctx, jack, { name: 'C6', timeZone: 'UTC', playerName: 'Jack' }))).toBe('club.limit')
    const owner = makeAccount(ctx, 'owner@example.test', { owner: true })
    for (let i = 0; i < 6; i++) createClub(ctx, owner, { name: `O${i}`, timeZone: 'UTC', playerName: 'Owner' })
  })

  test('only the platform owner can create a club for someone else', () => {
    const ctx = testCtx()
    const jack = makeAccount(ctx, 'jack@example.test')
    const input = { name: 'X', timeZone: 'UTC', adminName: 'Lily', adminEmail: 'lily@example.test' }
    expect(code(() => platformCreateClub(ctx, jack, input))).toBe('auth.ownerOnly')
    const owner = makeAccount(ctx, 'owner@example.test', { owner: true })
    const clubId = platformCreateClub(ctx, owner, input)
    const lily = makeAccount(ctx, 'lily@example.test')
    resolveViewer(ctx, createLogin(ctx, lily.accountId))
    expect(membership(ctx, lily.accountId, clubId)?.role).toBe('admin')
  })

  test('a player added with an email is linked when that email logs in', () => {
    const ctx = testCtx()
    const club = makeClub(ctx)
    addPlayer(ctx, club.admin.accountId, club.clubId, { name: 'Tina', email: 'Tina@Example.test' })
    const tina = makeAccount(ctx, 'tina@example.test')
    expect(membership(ctx, tina.accountId, club.clubId)).toBeUndefined()
    resolveViewer(ctx, createLogin(ctx, tina.accountId))
    expect(membership(ctx, tina.accountId, club.clubId)?.display_name).toBe('Tina')
  })

  test('the name of an active member with an account cannot be requested', () => {
    const ctx = testCtx()
    const club = makeClub(ctx, ['Kevin'])
    const nora = makeAccount(ctx, 'nora@example.test')
    const joinCode = clubById(ctx, club.clubId)!.join_code
    expect(code(() => requestToJoin(ctx, nora.accountId, joinCode, 'JACK'))).toBe('join.nameTaken')
    requestToJoin(ctx, nora.accountId, joinCode, 'kevin')
    expect(code(() => requestToJoin(ctx, nora.accountId, joinCode, 'Nora'))).toBe('join.alreadyPending')
  })

  test('a request can be approved only once', () => {
    const ctx = testCtx()
    const club = makeClub(ctx, ['Kevin'])
    const kevin = makeAccount(ctx, 'kevin@example.test')
    requestToJoin(ctx, kevin.accountId, clubById(ctx, club.clubId)!.join_code, 'Kevin')
    const request = get<{ id: string }>(ctx.db, 'SELECT id FROM join_requests')!
    approveAsExistingPlayer(ctx, club.admin.accountId, request.id, club.ids.Kevin)
    expect(code(() => approveAsExistingPlayer(ctx, club.admin.accountId, request.id, club.ids.Kevin))).toBe('request.handled')
  })

  test('the last admin cannot be demoted, removed or leave', () => {
    const ctx = testCtx()
    const club = makeClub(ctx)
    const jack = membership(ctx, club.admin.accountId, club.clubId)!
    expect(code(() => setAdmin(ctx, club.admin.accountId, jack.id, false))).toBe('admin.last')
    expect(code(() => removeMember(ctx, club.admin.accountId, jack.id))).toBe('admin.last')
    expect(code(() => leaveClub(ctx, club.admin.accountId, club.clubId))).toBe('admin.last')
    const amy = makeMember(ctx, club, 'Amy')
    setAdmin(ctx, club.admin.accountId, amy.playerId, true)
    leaveClub(ctx, club.admin.accountId, club.clubId)
    expect(membership(ctx, club.admin.accountId, club.clubId)).toBeUndefined()
  })

  test('members can rename only themselves; names stay unique among active players', () => {
    const ctx = testCtx()
    const club = makeClub(ctx, ['Kevin'])
    const amy = makeMember(ctx, club, 'Amy')
    renamePlayer(ctx, amy.viewer.accountId, amy.playerId, 'Amy L')
    expect(code(() => renamePlayer(ctx, amy.viewer.accountId, club.ids.Kevin, 'Kev'))).toBe('auth.adminOnly')
    expect(code(() => renamePlayer(ctx, amy.viewer.accountId, amy.playerId, 'KEVIN'))).toBe('name.taken')
  })

  test('merging is refused when both players have accounts', () => {
    const ctx = testCtx()
    const club = makeClub(ctx)
    const amy = makeMember(ctx, club, 'Amy')
    const bob = makeMember(ctx, club, 'Bob')
    expect(code(() => mergePlayers(ctx, club.admin.accountId, bob.playerId, amy.playerId))).toBe('merge.bothAccounts')
  })

  test('merging moves the account to the target player', () => {
    const ctx = testCtx()
    const club = makeClub(ctx, ['Kevin'])
    const kevinW = makeMember(ctx, club, 'Kevin W')
    mergePlayers(ctx, club.admin.accountId, kevinW.playerId, club.ids.Kevin)
    expect(membership(ctx, kevinW.viewer.accountId, club.clubId)?.id).toBe(club.ids.Kevin)
    expect(get(ctx.db, 'SELECT 1 FROM players WHERE id = ?', kevinW.playerId)).toBeUndefined()
  })
})

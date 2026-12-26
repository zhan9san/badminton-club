import { expect, test } from 'vitest'
import { approveAsNewPlayer, clubById, declineRequest, listJoinRequests, requestToJoin } from '@/lib/server/clubs'
import { DAY } from '@/lib/server/context'
import { recordView } from '@/lib/server/usage'
import { platformCounts, platformUsers, USERS_PAGE_SIZE } from '@/lib/server/users'
import { makeAccount, makeClub, makeMember, testCtx } from './helpers'

function setup() {
  const ctx = testCtx({ platformTimeZone: 'Asia/Shanghai' })
  const owner = makeAccount(ctx, 'owner@example.test', { owner: true })
  const club = makeClub(ctx)
  const code = clubById(ctx, club.clubId)!.join_code
  const find = (email: string, at = ctx) => platformUsers(at, owner, { search: email }).users[0]
  return { ctx, owner, club, code, find }
}

test('only the platform owner can list users', () => {
  const { ctx, club } = setup()
  expect(() => platformUsers(ctx, club.admin)).toThrow('auth.ownerOnly')
})

test('someone goes from no club to waiting, declined and member', () => {
  const { ctx, club, code, find } = setup()
  const lily = makeAccount(ctx, 'lily@example.test')
  expect(find('lily@')).toMatchObject({ names: [], status: 'stuck', clubs: [], openedSignupOf: null, joined: '2026-12-15' })
  recordView(ctx, lily, { screen: 'signupLink', clubId: club.clubId })
  expect(find('lily@').openedSignupOf).toBe('Club')

  requestToJoin(ctx, lily.accountId, code, 'Lily')
  expect(find('lily@')).toMatchObject({ names: ['Lily'], status: 'waiting', waiting: [{ clubId: club.clubId, club: 'Club', date: '2026-12-15' }], openedSignupOf: null })
  const pending = () => listJoinRequests(ctx, club.admin.accountId, club.clubId)[0].id
  declineRequest(ctx, club.admin.accountId, pending())
  expect(find('lily@')).toMatchObject({ status: 'stuck', declinedBy: 'Club' })

  requestToJoin(ctx, lily.accountId, code, 'Lily')
  approveAsNewPlayer(ctx, club.admin.accountId, pending(), 'Lily W')
  expect(find('lily@')).toMatchObject({ names: ['Lily W'], status: 'member', declinedBy: null, clubs: [{ name: 'Club', role: 'member' }] })
})

test('people without a club come first, then waiting ones, then whoever was seen last', () => {
  const { ctx, owner, club, code } = setup()
  const amy = makeMember(ctx, club, 'Amy').viewer
  const nora = makeAccount(ctx, 'nora@example.test')
  requestToJoin(ctx, nora.accountId, code, 'Nora')
  const later = { ...ctx, now: ctx.now + 2 * DAY }
  recordView(later, amy, { screen: 'home', clubId: club.clubId })
  const result = platformUsers(later, owner)
  expect(result.users.map((u) => u.email)).toEqual([owner.email, nora.email, amy.email, club.admin.email])
  expect(result.users[2]).toMatchObject({ joined: '2026-12-15', lastSeen: '2026-12-17' })
  expect(result.counts).toEqual({ all: 4, stuck: 1, waiting: 1 })
  expect(platformUsers(later, owner, { filter: 'waiting' }).users.map((u) => u.email)).toEqual([nora.email])
  expect(platformUsers(later, owner, { search: ' JACK ' }).users.map((u) => u.email)).toEqual([club.admin.email])
})

test("a club's people are its members and those waiting to join it", () => {
  const { ctx, owner, club, code } = setup()
  const other = makeClub(ctx)
  const nora = makeAccount(ctx, 'nora@example.test')
  requestToJoin(ctx, nora.accountId, code, 'Nora')
  const result = platformUsers(ctx, owner, { clubId: club.clubId })
  expect(result.club).toEqual({ id: club.clubId, name: 'Club' })
  expect(result.users.map((u) => u.email)).toEqual([nora.email, club.admin.email])
  expect(platformUsers(ctx, owner, { clubId: other.clubId }).users.map((u) => u.email)).toEqual([other.admin.email])
  expect(platformCounts(ctx, owner)).toEqual({ users: 4, clubs: 2 })
  expect(() => platformCounts(ctx, nora)).toThrow('auth.ownerOnly')
})

test('a long list is split into pages', () => {
  const { ctx, owner } = setup()
  for (let i = 0; i < USERS_PAGE_SIZE; i++) makeAccount(ctx, `p${i}@example.test`)
  expect(platformUsers(ctx, owner)).toMatchObject({ page: 1, pages: 2 })
  expect(platformUsers(ctx, owner, { page: 2 }).users).toHaveLength(2)
})

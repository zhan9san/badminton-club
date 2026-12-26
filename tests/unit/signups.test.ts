import { describe, expect, test } from 'vitest'
import {
  addDays,
  cleanDateTime,
  copyText,
  deadlineLabel,
  defaultDeadline,
  phaseAt,
  splitList,
} from '@/lib/domain/signups'
import { translator } from '@/lib/i18n/messages'
import {
  approveAsExistingPlayer,
  approveAsNewPlayer,
  clubById,
  leaveClub,
  listJoinRequests,
  mergePlayers,
  requestToJoin,
  setPlayerActive,
  setPlayerEmail,
} from '@/lib/server/clubs'
import type { Ctx } from '@/lib/server/context'
import { all, get } from '@/lib/server/db'
import { AppError } from '@/lib/server/errors'
import { generateSchedule } from '@/lib/domain/schedule'
import { cloneSession, cloneStart, confirmSession, endSession, newSessionStart, saveResult, sessionDetail } from '@/lib/server/sessions'
import {
  addToSignup,
  cancelSignUp,
  copyToNextWeek,
  createSignup,
  deleteSignup,
  homeSignups,
  listSignups,
  removeFromSignup,
  requestFromSignup,
  signUp,
  signupDefaults,
  signupDetail,
  signupLink,
  updateSignup,
} from '@/lib/server/signups'
import { makeAccount, makeClub, makeMember, testCtx } from './helpers'

// NOW is 2026-12-15 20:00 in the clubs' time zone, Asia/Shanghai.
const HOUR = 3_600_000
const TOMORROW = { date: '2026-12-16', start: '19:00', end: '21:00', venue: 'City Hall', spots: 5, deadline: '2026-12-16 17:00' }

function code(fn: () => unknown): string {
  try {
    fn()
  } catch (error) {
    return (error as AppError).code
  }
  return 'no error'
}

function names(ctx: Ctx, accountId: string, signupId: string) {
  const { signup } = signupDetail(ctx, accountId, signupId)
  return { list: signup.list.map((e) => e.name), waiting: signup.waiting.map((e) => e.name) }
}

function setup(ctx: Ctx, fields: Record<string, unknown> = TOMORROW) {
  const club = makeClub(ctx, ['Wang', 'Zhe'])
  const members = Object.fromEntries(
    ['Amy', 'Kevin', 'Tony', 'Lily', 'Ming', 'Hui'].map((name) => [name, makeMember(ctx, club, name)]),
  )
  const signupId = createSignup(ctx, club.admin.accountId, club.clubId, fields)
  return { ...club, members, signupId }
}

describe('sign-up rules', () => {
  test('the deadline is filled in as 2 hours before the start, even across midnight', () => {
    expect(defaultDeadline('2026-12-16', '19:00')).toBe('2026-12-16 17:00')
    expect(defaultDeadline('2026-12-16', '01:00')).toBe('2026-12-15 23:00')
  })

  test('dates move by days across months and years', () => {
    expect(addDays('2026-12-30', 7)).toBe('2027-01-06')
  })

  test("a browser's date and time is accepted; anything else is not", () => {
    expect(cleanDateTime('2026-12-16T17:00')).toBe('2026-12-16 17:00')
    expect(cleanDateTime('2026-12-16 17:00')).toBe('2026-12-16 17:00')
    expect(cleanDateTime('2026-02-30T17:00')).toBeNull()
    expect(cleanDateTime('2026-12-16T25:00')).toBeNull()
    expect(cleanDateTime('')).toBeNull()
  })

  test('a sign-up is open, then closed at the deadline, started at the start and ended at the end', () => {
    const times = { date: '2026-12-16', start: '19:00', end: '21:00', deadline: '2026-12-16 17:00' }
    expect(phaseAt(times, '2026-12-16 16:59')).toBe('open')
    expect(phaseAt(times, '2026-12-16 17:00')).toBe('closed')
    expect(phaseAt(times, '2026-12-16 19:00')).toBe('started')
    expect(phaseAt(times, '2026-12-16 21:00')).toBe('ended')
  })

  test('the first sign-ups up to the spots are the list; the rest wait', () => {
    expect(splitList(['a', 'b', 'c'], 2)).toEqual({ list: ['a', 'b'], waiting: ['c'] })
  })

  test('the deadline shows only its time on the day of the sign-up', () => {
    expect(deadlineLabel({ date: '2026-12-16', start: '19:00', end: '21:00', deadline: '2026-12-16 17:00' })).toBe('17:00')
    expect(deadlineLabel({ date: '2026-12-16', start: '01:00', end: '03:00', deadline: '2026-12-15 23:00' })).toBe(
      '2026-12-15 23:00',
    )
  })

  test('the text for WeChat has the day, time, venue, deadline, list, waiting list and link', () => {
    const text = copyText(
      { clubName: 'Wed', ...TOMORROW, list: ['Jack', 'Amy'], waiting: ['Tony'], link: 'https://example.test/s/x' },
      translator('zh'),
    )
    expect(text).toBe(
      [
        'Wed · 周三 2026-12-16 19:00–21:00',
        'City Hall',
        '报名截止 2026-12-16 17:00',
        '🏸🏸🏸🏸🏸🏸',
        '已报名 2/5：',
        '1. Jack',
        '2. Amy',
        '候补：',
        '1. Tony',
        '🏸🏸🏸🏸🏸🏸',
        '报名：https://example.test/s/x',
      ].join('\n'),
    )
  })
})

describe('sign-ups', () => {
  test('members sign up in order; past the spots they wait, and a cancellation moves the first one up', () => {
    const ctx = testCtx()
    const { members, signupId, admin } = setup(ctx)
    for (const name of ['Amy', 'Kevin', 'Tony', 'Lily', 'Ming']) {
      expect(signUp(ctx, members[name].viewer.accountId, signupId)).toEqual({ kind: 'list' })
    }
    expect(signUp(ctx, members.Hui.viewer.accountId, signupId)).toEqual({ kind: 'waiting', place: 1 })
    cancelSignUp(ctx, members.Kevin.viewer.accountId, signupId)
    expect(names(ctx, admin.accountId, signupId)).toEqual({ list: ['Amy', 'Tony', 'Lily', 'Ming', 'Hui'], waiting: [] })
  })

  test('signing up twice keeps one entry in its first place', () => {
    const ctx = testCtx()
    const { members, signupId, admin } = setup(ctx)
    signUp(ctx, members.Amy.viewer.accountId, signupId)
    signUp(ctx, members.Kevin.viewer.accountId, signupId)
    signUp(ctx, members.Amy.viewer.accountId, signupId)
    expect(names(ctx, admin.accountId, signupId).list).toEqual(['Amy', 'Kevin'])
  })

  test('after the deadline members cannot sign up, but can cancel until the start', () => {
    const ctx = testCtx()
    const { members, signupId, admin } = setup(ctx)
    addToSignup(ctx, admin.accountId, signupId, members.Amy.playerId)
    const atDeadline = { ...ctx, now: ctx.now + 21 * HOUR } // 2026-12-16 17:00
    expect(code(() => signUp(atDeadline, members.Kevin.viewer.accountId, signupId))).toBe('signup.closedNow')
    expect(code(() => cancelSignUp(atDeadline, members.Amy.viewer.accountId, signupId))).toBe('no error')
    addToSignup(atDeadline, admin.accountId, signupId, members.Amy.playerId)
    const atStart = { ...ctx, now: ctx.now + 23 * HOUR } // 2026-12-16 19:00
    expect(code(() => cancelSignUp(atStart, members.Amy.viewer.accountId, signupId))).toBe('signup.startedNow')
  })

  test('administrators add anyone active, including players without an account, and remove anyone, at any time', () => {
    const ctx = testCtx()
    const { members, signupId, admin, ids } = setup(ctx)
    const later = { ...ctx, now: ctx.now + 30 * HOUR }
    addToSignup(later, admin.accountId, signupId, ids.Wang)
    addToSignup(later, admin.accountId, signupId, members.Amy.playerId)
    removeFromSignup(later, admin.accountId, signupId, ids.Wang)
    expect(names(ctx, admin.accountId, signupId).list).toEqual(['Amy'])
    setPlayerActive(ctx, admin.accountId, ids.Zhe, false)
    expect(code(() => addToSignup(ctx, admin.accountId, signupId, ids.Zhe))).toBe('player.notFound')
  })

  test('members cannot change other players, plan or delete sign-ups', () => {
    const ctx = testCtx()
    const { members, signupId, clubId, ids } = setup(ctx)
    const amy = members.Amy.viewer.accountId
    expect(code(() => addToSignup(ctx, amy, signupId, ids.Wang))).toBe('auth.adminOnly')
    expect(code(() => removeFromSignup(ctx, amy, signupId, ids.Wang))).toBe('auth.adminOnly')
    expect(code(() => createSignup(ctx, amy, clubId, TOMORROW))).toBe('auth.adminOnly')
    expect(code(() => updateSignup(ctx, amy, signupId, TOMORROW))).toBe('auth.adminOnly')
    expect(code(() => deleteSignup(ctx, amy, signupId))).toBe('auth.adminOnly')
  })

  test('an inactive player cannot sign up', () => {
    const ctx = testCtx()
    const { members, signupId, admin } = setup(ctx)
    setPlayerActive(ctx, admin.accountId, members.Amy.playerId, false)
    expect(code(() => signUp(ctx, members.Amy.viewer.accountId, signupId))).toBe('signup.inactive')
  })

  test('details are checked', () => {
    const ctx = testCtx()
    const { admin, clubId } = setup(ctx)
    const make = (change: Record<string, unknown>) => code(() => createSignup(ctx, admin.accountId, clubId, { ...TOMORROW, ...change }))
    expect(make({ date: '2026-12-14', deadline: '2026-12-14 17:00' })).toBe('signup.dateInPast')
    expect(make({ date: '2026-12-15', start: '21:00', end: '23:00', deadline: '2026-12-15 19:00' })).toBe('no error')
    expect(make({ end: '19:00' })).toBe('signup.endBeforeStart')
    expect(make({ start: '7pm' })).toBe('signup.timeInvalid')
    expect(make({ spots: 4 })).toBe('signup.spotsInvalid')
    expect(make({ spots: 9 })).toBe('signup.spotsInvalid')
    expect(make({ venue: 'x'.repeat(41) })).toBe('signup.venueTooLong')
    expect(make({ deadline: '2026-12-16 19:01' })).toBe('signup.deadlineAfterStart')
    expect(make({ deadline: '' })).toBe('signup.deadlineInvalid')
  })

  test('a sign-up keeps a past date when other details change, but cannot move to one', () => {
    const ctx = testCtx()
    const { admin, signupId } = setup(ctx)
    const later = { ...ctx, now: ctx.now + 3 * 24 * HOUR }
    expect(code(() => updateSignup(later, admin.accountId, signupId, { ...TOMORROW, venue: 'Gym' }))).toBe('no error')
    const moved = { ...TOMORROW, date: '2026-12-17', deadline: '2026-12-17 17:00' }
    expect(code(() => updateSignup(later, admin.accountId, signupId, moved))).toBe('signup.dateInPast')
  })

  test('fewer spots move the latest sign-ups to the front of the waiting list; more spots move it up', () => {
    const ctx = testCtx()
    const { members, signupId, admin } = setup(ctx)
    for (const name of ['Amy', 'Kevin', 'Tony', 'Lily', 'Ming', 'Hui']) signUp(ctx, members[name].viewer.accountId, signupId)
    updateSignup(ctx, admin.accountId, signupId, { ...TOMORROW, spots: 8 })
    expect(names(ctx, admin.accountId, signupId)).toEqual({ list: ['Amy', 'Kevin', 'Tony', 'Lily', 'Ming', 'Hui'], waiting: [] })
    updateSignup(ctx, admin.accountId, signupId, { ...TOMORROW, spots: 5 })
    expect(names(ctx, admin.accountId, signupId)).toEqual({ list: ['Amy', 'Kevin', 'Tony', 'Lily', 'Ming'], waiting: ['Hui'] })
  })

  test('players who leave, are removed or are deactivated come off sign-ups that have not started', () => {
    const ctx = testCtx()
    const { members, signupId, admin, clubId } = setup(ctx)
    const today = createSignup(ctx, admin.accountId, clubId, {
      date: '2026-12-15',
      start: '20:30',
      end: '22:00',
      venue: '',
      spots: 8,
      deadline: '2026-12-15 20:30',
    })
    for (const id of [signupId, today]) {
      for (const name of ['Amy', 'Kevin']) addToSignup(ctx, admin.accountId, id, members[name].playerId)
    }
    const started = { ...ctx, now: ctx.now + HOUR } // 21:00: today's sign-up has started
    leaveClub(started, members.Amy.viewer.accountId, clubId)
    setPlayerActive(started, admin.accountId, members.Kevin.playerId, false)
    expect(names(ctx, admin.accountId, signupId).list).toEqual([])
    expect(names(ctx, admin.accountId, today).list).toEqual(['Amy', 'Kevin'])
  })

  test('merging players keeps the earlier of their two sign-ups', () => {
    const ctx = testCtx()
    const { signupId, admin, ids, members } = setup(ctx)
    addToSignup(ctx, admin.accountId, signupId, ids.Wang)
    addToSignup(ctx, admin.accountId, signupId, members.Amy.playerId)
    addToSignup(ctx, admin.accountId, signupId, ids.Zhe)
    mergePlayers(ctx, admin.accountId, ids.Zhe, ids.Wang)
    expect(names(ctx, admin.accountId, signupId).list).toEqual(['Wang', 'Amy'])
    const entries = all(ctx.db, 'SELECT player_id FROM signup_entries WHERE signup_id = ?', signupId)
    expect(entries).toHaveLength(2)
  })

  test('Copy to Next Week makes the same sign-up 7 days later with an empty list', () => {
    const ctx = testCtx()
    const { signupId, admin, members } = setup(ctx)
    signUp(ctx, members.Amy.viewer.accountId, signupId)
    const next = copyToNextWeek(ctx, admin.accountId, signupId)
    const { signup } = signupDetail(ctx, admin.accountId, next)
    expect(signup).toMatchObject({ date: '2026-12-23', start: '19:00', end: '21:00', venue: 'City Hall', spots: 5 })
    expect(signup.deadline).toBe('2026-12-23 17:00')
    expect(signup.list).toEqual([])
  })

  test('New Sign-up starts from the latest sign-up of the club', () => {
    const ctx = testCtx()
    const { admin, clubId } = setup(ctx, { ...TOMORROW, start: '12:00', end: '14:00', deadline: '2026-12-16 10:00' })
    expect(signupDefaults(ctx, admin.accountId, clubId)).toEqual({
      date: '2026-12-15',
      start: '12:00',
      end: '14:00',
      venue: 'City Hall',
      spots: 5,
    })
  })

  test('Start Session selects the active players on the list, not the waiting list, on the sign-up date', () => {
    const ctx = testCtx()
    const { members, signupId, admin, clubId } = setup(ctx)
    for (const name of ['Amy', 'Kevin', 'Tony', 'Lily', 'Ming', 'Hui']) signUp(ctx, members[name].viewer.accountId, signupId)
    const start = newSessionStart(ctx, admin.accountId, clubId, signupId)
    expect(start.date).toBe('2026-12-16')
    expect(start.selected).toEqual(['Amy', 'Kevin', 'Tony', 'Lily', 'Ming'].map((n) => members[n].playerId))
    const otherClub = makeClub(ctx)
    expect(newSessionStart(ctx, otherClub.admin.accountId, otherClub.clubId, signupId).selected).toEqual([])
  })

  test('the list shows sign-ups that have not ended nearest first, then past ones newest first; Home shows 3', () => {
    const ctx = testCtx()
    const { admin, clubId } = setup(ctx)
    const at = (date: string) => ({ ...TOMORROW, date, deadline: `${date} 17:00` })
    for (const date of ['2026-12-18', '2026-12-17']) createSignup(ctx, admin.accountId, clubId, at(date))
    const past = createSignup(ctx, admin.accountId, clubId, { ...at('2026-12-15'), start: '08:00', end: '10:00', deadline: '2026-12-15 08:00' })
    createSignup(ctx, admin.accountId, clubId, at('2026-12-19'))
    expect(get<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM signups WHERE id = ?', past)!.n).toBe(1)
    const dates = listSignups(ctx, admin.accountId, clubId, 1).signups.map((s) => `${s.date} ${s.phase}`)
    expect(dates).toEqual([
      '2026-12-16 open',
      '2026-12-17 open',
      '2026-12-18 open',
      '2026-12-19 open',
      '2026-12-15 ended',
    ])
    expect(homeSignups(ctx, admin.accountId, clubId).signups.map((s) => s.date)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18'])
  })

  test('outsiders cannot see a sign-up; its link tells them only the club name', () => {
    const ctx = testCtx()
    const { signupId, members } = setup(ctx)
    const outsider = makeAccount(ctx, 'outsider@example.test')
    expect(code(() => signupDetail(ctx, outsider.accountId, signupId))).not.toBe('no error')
    expect(signupLink(ctx, outsider.accountId, signupId)).toMatchObject({ club: { name: 'Club' }, member: false, state: 'open', signup: { count: 0 } })
    expect(JSON.stringify(signupLink(ctx, outsider.accountId, signupId))).not.toContain('Amy')
    expect(signupLink(ctx, members.Amy.viewer.accountId, signupId)).toMatchObject({ member: true })
    expect(signupLink(ctx, outsider.accountId, 'missing')).toBeNull()
  })
})

describe('asking to join from a shared sign-up', () => {
  const pending = (ctx: Ctx, club: ReturnType<typeof setup>) => listJoinRequests(ctx, club.admin.accountId, club.clubId)

  function newcomer(ctx: Ctx) {
    return makeAccount(ctx, 'newcomer@example.test').accountId
  }

  test('approving the request as an existing player also signs them up', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const account = newcomer(ctx)
    requestFromSignup(ctx, account, club.signupId, 'Wang')
    expect(signupLink(ctx, account, club.signupId)).toMatchObject({ state: 'pending', wants: 'this' })
    const [request] = pending(ctx, club)
    expect(request).toMatchObject({ name: 'Wang', signup: { date: '2026-12-16', start: '19:00', end: '21:00' }, match: { name: 'Wang' } })
    expect(names(ctx, club.admin.accountId, club.signupId).list).toEqual([])
    approveAsExistingPlayer(ctx, club.admin.accountId, request.id, club.ids.Wang)
    expect(names(ctx, account, club.signupId).list).toEqual(['Wang'])
  })

  test('a player an administrator already put on the list keeps their place', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const account = newcomer(ctx)
    addToSignup(ctx, club.admin.accountId, club.signupId, club.ids.Wang)
    addToSignup(ctx, club.admin.accountId, club.signupId, club.ids.Zhe)
    requestFromSignup(ctx, account, club.signupId, 'Wang')
    approveAsExistingPlayer(ctx, club.admin.accountId, pending(ctx, club)[0].id, club.ids.Wang)
    expect(names(ctx, account, club.signupId).list).toEqual(['Wang', 'Zhe'])
  })

  test('approving goes to the waiting list when the list is full', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const account = newcomer(ctx)
    for (const name of ['Amy', 'Kevin', 'Tony', 'Lily', 'Ming']) signUp(ctx, club.members[name].viewer.accountId, club.signupId)
    requestFromSignup(ctx, account, club.signupId, 'Nora')
    approveAsNewPlayer(ctx, club.admin.accountId, pending(ctx, club)[0].id, 'Nora')
    expect(names(ctx, account, club.signupId).waiting).toEqual(['Nora'])
  })

  test('approving after the deadline, or after the sign-up is deleted, only joins the club', () => {
    for (const change of ['late', 'deleted']) {
      const ctx = testCtx()
      const club = setup(ctx)
      const account = newcomer(ctx)
      requestFromSignup(ctx, account, club.signupId, 'Nora')
      const [request] = pending(ctx, club)
      const later = change === 'late' ? { ...ctx, now: ctx.now + 22 * HOUR } : ctx
      if (change === 'deleted') deleteSignup(ctx, club.admin.accountId, club.signupId)
      approveAsNewPlayer(later, club.admin.accountId, request.id, 'Nora')
      expect(listSignups(later, account, club.clubId, 1).signups.flatMap((s) => s.list)).toEqual([])
    }
  })

  test('asking after the deadline asks only to join the club', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const account = newcomer(ctx)
    const later = { ...ctx, now: ctx.now + 22 * HOUR }
    requestFromSignup(later, account, club.signupId, 'Nora')
    expect(pending(later, club)[0].signup).toBeNull()
  })

  test('a request sent through the join link can have the sign-up added', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const account = newcomer(ctx)
    requestToJoin(ctx, account, clubById(ctx, club.clubId)!.join_code, 'Nora')
    expect(signupLink(ctx, account, club.signupId)).toMatchObject({ state: 'pending', wants: 'club' })
    requestFromSignup(ctx, account, club.signupId, '')
    expect(pending(ctx, club)).toHaveLength(1)
    expect(signupLink(ctx, account, club.signupId)).toMatchObject({ wants: 'this' })
  })

  test("the name of a member with an account is refused, and members can't ask", () => {
    const ctx = testCtx()
    const club = setup(ctx)
    expect(code(() => requestFromSignup(ctx, newcomer(ctx), club.signupId, 'Amy'))).toBe('join.nameTaken')
    expect(code(() => requestFromSignup(ctx, club.members.Amy.viewer.accountId, club.signupId, 'Amy'))).toBe('join.alreadyMember')
  })

  test('saving the email of someone already registered links them at once, with their request', () => {
    const ctx = testCtx()
    const club = setup(ctx)
    const account = newcomer(ctx)
    requestFromSignup(ctx, account, club.signupId, 'Nora')
    setPlayerEmail(ctx, club.admin.accountId, club.ids.Wang, 'newcomer@example.test')
    expect(names(ctx, account, club.signupId).list).toEqual(['Wang'])
    expect(pending(ctx, club)).toEqual([])
  })
})

describe('sessions of a sign-up', () => {
  // Today, 2026-12-15, and started: NOW is 20:00.
  const TODAY = { ...TOMORROW, date: '2026-12-15', start: '19:00', end: '23:00', deadline: '2026-12-15 17:00' }

  function signedUp(ctx: Ctx) {
    const club = setup(ctx, TODAY)
    for (const name of ['Amy', 'Kevin', 'Tony', 'Lily', 'Ming']) addToSignup(ctx, club.admin.accountId, club.signupId, club.members[name].playerId)
    return club
  }

  function start(ctx: Ctx, club: ReturnType<typeof setup>, from: { signup: string }, signupId?: string) {
    const begin = newSessionStart(ctx, club.admin.accountId, club.clubId, from.signup)
    return confirmSession(ctx, club.admin.accountId, club.clubId, {
      title: 'Wed',
      date: begin.date ?? '2026-12-15',
      playerIds: begin.selected,
      schedule: generateSchedule(begin.selected),
      signupId: signupId ?? begin.signupId,
    })
  }

  function clone(ctx: Ctx, club: ReturnType<typeof setup>, sessionId: string) {
    const from = cloneStart(ctx, club.admin.accountId, sessionId)
    return cloneSession(ctx, club.admin.accountId, sessionId, {
      title: 'Again',
      date: from.date,
      playerIds: from.selected,
      schedule: generateSchedule(from.selected),
      later: false,
    }).id
  }

  function playOneAndEnd(ctx: Ctx, accountId: string, sessionId: string) {
    const first = get<{ id: string }>(ctx.db, 'SELECT id FROM matches WHERE session_id = ? AND match_number = 1', sessionId)!
    saveResult(ctx, accountId, { matchId: first.id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    endSession(ctx, accountId, sessionId)
  }

  test('a session started from a sign-up belongs to it; the sign-up lists it and offers it while it is played', () => {
    const ctx = testCtx()
    const club = signedUp(ctx)
    const sessionId = start(ctx, club, { signup: club.signupId })
    expect(sessionDetail(ctx, club.members.Amy.viewer.accountId, sessionId).session.signup).toEqual({
      id: club.signupId,
      date: '2026-12-15',
      start: '19:00',
      end: '23:00',
      venue: 'City Hall',
    })
    const detail = signupDetail(ctx, club.members.Amy.viewer.accountId, club.signupId)
    expect(detail.sessions).toMatchObject([
      { id: sessionId, title: 'Wed', status: 'active', finished: 0, matchCount: 5, playerCount: 5, current: { number: 1 } },
    ])
    expect(detail.sessions[0]).not.toHaveProperty('matches')
    expect(detail.standings).toMatchObject({ finished: 0, missed: [] })
    expect(detail.standings.rows).toHaveLength(5)
    expect(detail.signup.liveSessionId).toBe(sessionId)
    expect(homeSignups(ctx, club.admin.accountId, club.clubId).signups[0].liveSessionId).toBe(sessionId)
  })

  test('a sign-up plays its sessions one at a time: one started while another is played is up next', () => {
    const ctx = testCtx()
    const club = signedUp(ctx)
    const first = start(ctx, club, { signup: club.signupId })
    const second = start(ctx, club, { signup: club.signupId })
    let detail = signupDetail(ctx, club.admin.accountId, club.signupId)
    expect(detail.sessions.map((s) => [s.status, s.after])).toEqual([
      ['waiting', ['Wed']],
      ['active', []],
    ])
    expect(detail.signup.liveSessionId).toBe(first)
    playOneAndEnd(ctx, club.admin.accountId, first)
    detail = signupDetail(ctx, club.admin.accountId, club.signupId)
    expect(detail.signup.liveSessionId).toBe(second)
    expect(detail.sessions.map((s) => s.status)).toEqual(['active', 'completed'])
  })

  test('with two sessions of a sign-up being played, both are listed and Open Session opens the newest', () => {
    const ctx = testCtx()
    const club = signedUp(ctx)
    const first = start(ctx, club, { signup: club.signupId })
    const second = clone(ctx, club, first)
    const detail = signupDetail(ctx, club.admin.accountId, club.signupId)
    expect(detail.sessions.map((s) => [s.id, s.status])).toEqual([
      [second, 'active'],
      [first, 'active'],
    ])
    expect(detail.signup.liveSessionId).toBe(second)
  })

  test('sessions up next do not count in the standings and leave nobody out', () => {
    const ctx = testCtx()
    const club = signedUp(ctx)
    const first = start(ctx, club, { signup: club.signupId })
    const five = newSessionStart(ctx, club.admin.accountId, club.clubId, club.signupId).selected.slice(0, 5)
    confirmSession(ctx, club.admin.accountId, club.clubId, {
      title: 'Late',
      date: '2026-12-15',
      playerIds: five,
      schedule: generateSchedule(five),
      signupId: club.signupId,
    })
    const matchOne = get<{ id: string }>(ctx.db, 'SELECT id FROM matches WHERE session_id = ? AND match_number = 1', first)!
    saveResult(ctx, club.admin.accountId, { matchId: matchOne.id, scoreA: 21, scoreB: 15, expectedVersion: 0 })
    const { standings } = signupDetail(ctx, club.admin.accountId, club.signupId)
    expect(standings).toMatchObject({ finished: 1, missed: [] })
  })

  test('a clone on the sign-up date keeps the sign-up; on a later day it is independent', () => {
    const ctx = testCtx()
    const club = signedUp(ctx)
    const first = start(ctx, club, { signup: club.signupId })
    playOneAndEnd(ctx, club.admin.accountId, first)
    const again = clone(ctx, club, first)
    expect(sessionDetail(ctx, club.admin.accountId, again).session.signup?.id).toBe(club.signupId)
    playOneAndEnd(ctx, club.admin.accountId, again)
    const nextDay = { ...ctx, now: ctx.now + 24 * HOUR }
    const later = clone(nextDay, club, again)
    expect(sessionDetail(nextDay, club.admin.accountId, later).session.signup).toBeNull()
    expect(signupDetail(ctx, club.admin.accountId, club.signupId).sessions).toHaveLength(2)
  })

  test("the sign-up's standings add up all its sessions and mark who missed one", () => {
    const ctx = testCtx()
    const club = signedUp(ctx)
    const first = start(ctx, club, { signup: club.signupId })
    playOneAndEnd(ctx, club.admin.accountId, first)
    // The second session swaps one player for Wang.
    const players = sessionDetail(ctx, club.admin.accountId, first).players
    const second = players.slice(0, 4).concat(club.ids.Wang)
    const again = confirmSession(ctx, club.admin.accountId, club.clubId, {
      title: 'Wed 2',
      date: '2026-12-15',
      playerIds: second,
      schedule: generateSchedule(second),
      signupId: club.signupId,
    })
    const match = get<{ id: string }>(ctx.db, 'SELECT id FROM matches WHERE session_id = ? AND match_number = 1', again)!
    saveResult(ctx, club.admin.accountId, { matchId: match.id, scoreA: 21, scoreB: 19, expectedVersion: 0 })

    const detail = signupDetail(ctx, club.members.Amy.viewer.accountId, club.signupId)
    expect(detail.sessions.map((s) => [s.title, s.finished, s.current?.number ?? null])).toEqual([
      ['Wed 2', 1, 2],
      ['Wed', 1, null],
    ])
    expect(detail.standings.finished).toBe(2)
    expect(detail.standings.missed.sort()).toEqual([players[4], club.ids.Wang].sort())
    expect(detail.standings.rows.map((r) => r.playerId).sort()).toEqual([...players, club.ids.Wang].sort())
    const played = detail.standings.rows.reduce((sum, r) => sum + r.played, 0)
    expect(played).toBe(8)
    expect(detail.names[club.ids.Wang]).toBeTruthy()
  })

  test("sessions from New Session are independent, and another club's sign-up is ignored", () => {
    const ctx = testCtx()
    const club = signedUp(ctx)
    const plain = start(ctx, club, { signup: club.signupId }, '')
    expect(sessionDetail(ctx, club.admin.accountId, plain).session.signup).toBeNull()
    const other = setup(ctx, TODAY)
    const foreign = start(ctx, club, { signup: club.signupId }, other.signupId)
    expect(sessionDetail(ctx, club.admin.accountId, foreign).session.signup).toBeNull()
    expect(signupDetail(ctx, other.admin.accountId, other.signupId).sessions).toEqual([])
  })

  test('deleting a sign-up keeps its sessions and their scores, which become independent', () => {
    const ctx = testCtx()
    const club = signedUp(ctx)
    const sessionId = start(ctx, club, { signup: club.signupId })
    playOneAndEnd(ctx, club.admin.accountId, sessionId)
    deleteSignup(ctx, club.admin.accountId, club.signupId)
    const detail = sessionDetail(ctx, club.admin.accountId, sessionId)
    expect(detail.session.signup).toBeNull()
    expect(detail.matches.map((m) => [m.scoreA, m.scoreB])).toEqual([[21, 15]])
  })

  test('a sign-up deleted while New Session is open leaves the session independent', () => {
    const ctx = testCtx()
    const club = signedUp(ctx)
    const begin = newSessionStart(ctx, club.admin.accountId, club.clubId, club.signupId)
    deleteSignup(ctx, club.admin.accountId, club.signupId)
    const sessionId = confirmSession(ctx, club.admin.accountId, club.clubId, {
      title: 'Wed',
      date: '2026-12-15',
      playerIds: begin.selected,
      schedule: generateSchedule(begin.selected),
      signupId: begin.signupId,
    })
    expect(sessionDetail(ctx, club.admin.accountId, sessionId).session.signup).toBeNull()
  })
})

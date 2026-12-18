// 열린 회차 고르기 — `node --test src/lib/open-round.test.mjs` (의존성 없음).
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { pickRound, roundState } = await import('./open-round.ts')

// 설정 모양과 같게 — 공동구매는 수요조사 마감, 연간 단가계약은 신청 마감이 회차의 끝이다.
const surveyWindow = campaign => ({ opensAt: campaign.surveyOpensAt, closesAt: campaign.surveyClosesAt })
const keys = pick => ({ open: pick.open?.key ?? null, next: pick.next?.key ?? null, last: pick.last?.key ?? null })

// 지금 설정(`src/config/group-buys.ts`·`annual-contracts.ts`)에 있는 회차와 같은 날짜
const OCT_GROUP_BUY = { key: 'gb-2026-10', surveyClosesAt: '2026-09-30' }
const ANNUAL_2027 = { key: 'ac-2027', applyClosesAt: '2026-11-30' }

test('12월 18일 — 10월 공동구매는 끝난 회차다(이번 회차로 떨어지지 않는다)', () => {
  assert.deepEqual(keys(pickRound([OCT_GROUP_BUY], surveyWindow, '2026-12-18')), {
    open: null,
    next: null,
    last: 'gb-2026-10',
  })
})

test('12월 18일 — 2027년 연간 단가계약은 신청이 끝났다', () => {
  const pick = pickRound([ANNUAL_2027], round => ({ closesAt: round.applyClosesAt }), '2026-12-18')
  assert.deepEqual(keys(pick), { open: null, next: null, last: 'ac-2027' })
})

test('열린 회차가 있으면 고른다 — 여는 날이 없으면 올라온 때부터 열려 있다', () => {
  assert.equal(pickRound([OCT_GROUP_BUY], surveyWindow, '2026-09-10').open?.key, 'gb-2026-10')
})

test('마감일 당일까지 열려 있고, 다음 날 끝난다(경계)', () => {
  assert.equal(pickRound([OCT_GROUP_BUY], surveyWindow, '2026-09-30').open?.key, 'gb-2026-10')
  assert.deepEqual(keys(pickRound([OCT_GROUP_BUY], surveyWindow, '2026-10-01')), {
    open: null,
    next: null,
    last: 'gb-2026-10',
  })
})

test('달·해가 바뀌는 경계도 날짜로 센다', () => {
  const dec = { key: 'dec', surveyClosesAt: '2026-12-31' }
  assert.equal(pickRound([dec], surveyWindow, '2026-12-31').open?.key, 'dec')
  assert.equal(pickRound([dec], surveyWindow, '2027-01-01').open, null)
  assert.equal(pickRound([dec], surveyWindow, '2027-01-01').last?.key, 'dec')
})

test('아직 안 열린 회차는 다음 회차로만 — 여는 날 당일부터 열린다(경계)', () => {
  const jan = { key: 'gb-2027-01', surveyOpensAt: '2027-01-04', surveyClosesAt: '2027-01-15' }
  assert.deepEqual(keys(pickRound([OCT_GROUP_BUY, jan], surveyWindow, '2026-12-18')), {
    open: null,
    next: 'gb-2027-01',
    last: 'gb-2026-10',
  })
  assert.equal(pickRound([jan], surveyWindow, '2027-01-03').open, null)
  assert.equal(pickRound([jan], surveyWindow, '2027-01-04').open?.key, 'gb-2027-01')
  assert.equal(pickRound([jan], surveyWindow, '2027-01-15').open?.key, 'gb-2027-01')
  assert.equal(pickRound([jan], surveyWindow, '2027-01-16').last?.key, 'gb-2027-01')
})

test('설정이 비었으면 아무것도 고르지 않는다', () => {
  assert.deepEqual(keys(pickRound([], surveyWindow, '2026-12-18')), { open: null, next: null, last: null })
})

test('열린 회차가 여럿이면 마감이 가장 가까운 것, 지난 회차는 가장 늦게 끝난 것, 다음 회차는 가장 먼저 여는 것', () => {
  const rounds = [
    { key: 'old', surveyClosesAt: '2026-06-30' },
    { key: 'recent', surveyClosesAt: '2026-09-30' },
    { key: 'late', surveyClosesAt: '2027-03-31' },
    { key: 'soon', surveyClosesAt: '2027-01-10' },
    { key: 'feb', surveyOpensAt: '2027-02-01', surveyClosesAt: '2027-02-15' },
    { key: 'jan', surveyOpensAt: '2027-01-20', surveyClosesAt: '2027-01-31' },
  ]
  assert.deepEqual(keys(pickRound(rounds, surveyWindow, '2026-12-18')), { open: 'soon', next: 'jan', last: 'recent' })
})

test('같은 마감일이면 설정에 먼저 적힌 회차', () => {
  const rounds = [
    { key: 'first', surveyClosesAt: '2026-12-31' },
    { key: 'second', surveyClosesAt: '2026-12-31' },
  ]
  assert.equal(pickRound(rounds, surveyWindow, '2026-12-18').open?.key, 'first')
})

test('날짜 모양이 틀린 회차는 열린 것으로 보지 않는다', () => {
  // «2026-9-30» 을 글자로 견주면 12월에도 열린 것처럼 나온다 — 고르지 않고, 신청도 받지 않는다.
  const typo = { key: 'typo', surveyClosesAt: '2026-9-30' }
  assert.deepEqual(keys(pickRound([typo], surveyWindow, '2026-12-18')), { open: null, next: null, last: null })
  assert.equal(roundState({ closesAt: '2026-9-30' }, '2026-12-18'), 'ended')
  assert.equal(roundState({ opensAt: '2027-1-4', closesAt: '2027-01-15' }, '2026-12-18'), 'ended')
})

test('roundState — 안 열림 / 열림 / 끝남', () => {
  const dates = { opensAt: '2027-01-04', closesAt: '2027-01-15' }
  assert.equal(roundState(dates, '2027-01-03'), 'upcoming')
  assert.equal(roundState(dates, '2027-01-04'), 'open')
  assert.equal(roundState(dates, '2027-01-15'), 'open')
  assert.equal(roundState(dates, '2027-01-16'), 'ended')
  assert.equal(roundState({ opensAt: null, closesAt: '2027-01-15' }, '2026-01-01'), 'open')
})

test('오늘은 한국 날짜로 — 서버가 UTC 여도 한국 자정에 하루가 넘어간다', async () => {
  const { kstToday } = await import('../config/seasons.ts')
  assert.equal(kstToday(new Date('2026-11-30T14:59:59Z')), '2026-11-30') // 한국 23:59:59
  assert.equal(kstToday(new Date('2026-11-30T15:00:00Z')), '2026-12-01') // 한국 자정
  const annual = [{ key: 'ac-2027', applyClosesAt: '2026-11-30' }]
  const windowOf = round => ({ closesAt: round.applyClosesAt })
  assert.equal(pickRound(annual, windowOf, kstToday(new Date('2026-11-30T14:59:59Z'))).open?.key, 'ac-2027')
  assert.equal(pickRound(annual, windowOf, kstToday(new Date('2026-11-30T15:00:00Z'))).open, null)
})

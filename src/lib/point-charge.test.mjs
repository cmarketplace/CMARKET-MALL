import { test } from 'node:test'
import assert from 'node:assert/strict'

const { cardRegisterUrlFrom, chargeAmountFor, keepsChargeKey, parsePointCharge } = await import('./point-charge.ts')
const { shipToProblem } = await import('./ship-to.ts')

test('충전 금액은 부족분 그대로, 씨마켓 1회 한도(1,000원~1,000만 원) 안에서', () => {
  assert.equal(chargeAmountFor(45_000), 45_000)
  assert.equal(chargeAmountFor(1), 1_000)
  assert.equal(chargeAmountFor(0), 1_000)
  assert.equal(chargeAmountFor(25_000_000), 10_000_000)
})

test('결과를 모르는 실패만 같은 키를 들고 있는다 — 새 키로 보내면 카드가 두 번 승인될 수 있다', () => {
  for (const status of [409, 500, 502, 503, 504]) assert.equal(keepsChargeKey(status), true, String(status))
  for (const status of [400, 401, 402, 403, 404]) assert.equal(keepsChargeKey(status), false, String(status))
})

test('카드 등록 창은 로그인과 같은 씨마켓 호스트로 연다', () => {
  assert.equal(
    cardRegisterUrlFrom('https://test.c-market.net/sso/authorize'),
    'https://test.c-market.net/supplier/cards/register-popup',
  )
  assert.equal(cardRegisterUrlFrom(''), null)
  assert.equal(cardRegisterUrlFrom(undefined), null)
})

test('충전 본문 — 모양이 아니면 읽을 수 있는 문구로 거절한다', () => {
  const ok = { chargeKey: 'charge-key-1', amount: 45_000, cardId: 12 }
  assert.deepEqual(parsePointCharge(ok), ok)
  assert.deepEqual(parsePointCharge({ ...ok, cardPassword: '123456', memberId: 'other' }), {
    ...ok,
    cardPassword: '123456',
  })
  for (const bad of [
    null,
    { ...ok, chargeKey: 'short' },
    { ...ok, amount: 999 },
    { ...ok, amount: 10_000_001 },
    { ...ok, amount: 1_000.5 },
    { ...ok, cardId: 0 },
    { ...ok, cardPassword: '12345' },
  ]) {
    assert.equal(typeof parsePointCharge(bad), 'string', JSON.stringify(bad))
  }
})

test('배송지는 카드를 긁기 전에 막는다', () => {
  const ok = { name: '본원', zip: '07791', address: '서울 강서구 1', tel: null }
  assert.equal(shipToProblem(ok), null)
  assert.match(shipToProblem({ ...ok, name: ' ' }), /받는 곳/)
  assert.match(shipToProblem({ ...ok, zip: '077' }), /우편번호/)
  assert.match(shipToProblem({ ...ok, address: '서울' }), /주소/)
  assert.match(shipToProblem({ ...ok, tel: 'abc' }), /연락처/)
})

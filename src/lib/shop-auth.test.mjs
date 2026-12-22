// 로그인 뒤 돌아갈 곳 판정 고정 — `npm test` (node --test, 의존성 없음).
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { safeNextPath } = await import('./shop-auth.ts')

test('몰 안의 경로는 그대로', () => {
  assert.equal(safeNextPath('/shop'), '/shop')
  assert.equal(safeNextPath('/shop/orders?tab=open#top'), '/shop/orders?tab=open#top')
  assert.equal(safeNextPath('/shop/products?q=%EB%B3%B5%EC%82%AC%EC%9A%A9%EC%A7%80'), '/shop/products?q=%EB%B3%B5%EC%82%AC%EC%9A%A9%EC%A7%80')
})

test('없거나 바깥 주소면 몰 홈', () => {
  assert.equal(safeNextPath(undefined), '/shop')
  assert.equal(safeNextPath(null), '/shop')
  assert.equal(safeNextPath(''), '/shop')
  assert.equal(safeNextPath('https://evil.example'), '/shop')
  assert.equal(safeNextPath('//evil.example'), '/shop')
})

test('브라우저가 슬래시로 읽는 역슬래시·지우고 읽는 제어 문자는 막는다', () => {
  assert.equal(safeNextPath('/\\evil.example'), '/shop')
  assert.equal(safeNextPath('/\\/evil.example'), '/shop')
  assert.equal(safeNextPath('/\t/evil.example'), '/shop')
  assert.equal(safeNextPath('/\n/evil.example'), '/shop')
  assert.equal(safeNextPath('/\u0000/evil.example'), '/shop')
})

test('문자열이 아닌 값(?next= 가 두 번 오면 배열)은 500 이 아니라 몰 홈', () => {
  assert.equal(safeNextPath(['/shop', '/x']), '/shop')
  assert.equal(safeNextPath(42), '/shop')
})

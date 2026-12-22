// 상태를 바꾸는 창구가 «다른 곳에서 보낸 브라우저 요청» 을 가려 내는 판정.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { isForeignBrowserRequest } = await import('./request-origin.ts')

const withSite = value => new Headers(value === undefined ? {} : { 'sec-fetch-site': value })

test('몰 화면이 보낸 요청(same-origin)과 사람이 직접 연 요청(none)은 통과', () => {
  assert.equal(isForeignBrowserRequest(withSite('same-origin')), false)
  assert.equal(isForeignBrowserRequest(withSite('none')), false)
})

test('다른 사이트(cross-site)·같은 상위 도메인의 다른 주소(same-site)가 보낸 요청은 막는다', () => {
  assert.equal(isForeignBrowserRequest(withSite('cross-site')), true)
  assert.equal(isForeignBrowserRequest(withSite('same-site')), true)
  assert.equal(isForeignBrowserRequest(withSite(' Same-Site ')), true)
})

// 브라우저가 아닌 호출·오래된 브라우저 — 지금과 같은 조건으로 둔다(멀쩡한 주문을 막지 않는다).
test('머리말이 없거나 모르는 값이면 막지 않는다', () => {
  assert.equal(isForeignBrowserRequest(withSite(undefined)), false)
  assert.equal(isForeignBrowserRequest(withSite('')), false)
  assert.equal(isForeignBrowserRequest(withSite('something-new')), false)
})

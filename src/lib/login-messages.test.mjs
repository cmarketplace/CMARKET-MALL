// 로그인 실패 문구 · 다시 로그인 주소 — `node --test src/lib/login-messages.test.mjs`
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { loginErrorMessage, loginPathFor, LOGIN_ERROR_FALLBACK } = await import('./login-messages.ts')

test('코드가 없으면 문구도 없다', () => {
  assert.equal(loginErrorMessage(undefined), null)
  assert.equal(loginErrorMessage(null), null)
  assert.equal(loginErrorMessage(''), null)
})

test('로그인 화면이 따로 적는 코드는 두 번 띄우지 않는다', () => {
  assert.equal(loginErrorMessage('not_allowed'), null)
  assert.equal(loginErrorMessage('not_configured'), null)
  assert.equal(loginErrorMessage('ip_not_allowed'), null)
})

test('Auth.js 가 넘기는 코드는 저마다 사람 말로', () => {
  assert.match(loginErrorMessage('OAuthCallbackError'), /취소/)
  assert.match(loginErrorMessage('Configuration'), /오래 열어 두었거나/)
  assert.match(loginErrorMessage('MissingCSRF'), /요청을 확인하지/)
  // 세 문구가 서로 달라야 이유가 갈린다
  const messages = ['OAuthCallbackError', 'Configuration', 'MissingCSRF'].map(loginErrorMessage)
  assert.equal(new Set(messages).size, 3)
})

test('모르는 코드는 일반 문구 — 코드 이름을 보여 주지 않는다', () => {
  assert.equal(loginErrorMessage('AccessDenied'), LOGIN_ERROR_FALLBACK)
  assert.equal(loginErrorMessage('Verification'), LOGIN_ERROR_FALLBACK)
  assert.equal(loginErrorMessage('<script>'), LOGIN_ERROR_FALLBACK)
  // 프로토타입 이름이 함수를 집어 오지 않는다
  assert.equal(loginErrorMessage('constructor'), LOGIN_ERROR_FALLBACK)
  assert.equal(loginErrorMessage('toString'), LOGIN_ERROR_FALLBACK)
})

test('다시 로그인 주소는 보던 주소를 next 로 싣는다', () => {
  assert.equal(loginPathFor('/shop/products'), '/login?next=%2Fshop%2Fproducts')
  assert.equal(loginPathFor('/shop/products?q=복사용지'), `/login?next=${encodeURIComponent('/shop/products?q=복사용지')}`)
  const next = new URL(loginPathFor('/shop/products?q=a&program=any'), 'http://x').searchParams.get('next')
  assert.equal(next, '/shop/products?q=a&program=any')
})

test('앱 밖 주소는 싣지 않고 몰 홈으로', () => {
  assert.equal(loginPathFor('//evil.example/x'), '/login?next=%2Fshop')
  assert.equal(loginPathFor('https://evil.example/x'), '/login?next=%2Fshop')
  assert.equal(loginPathFor(''), '/login?next=%2Fshop')
  assert.equal(loginPathFor(null), '/login?next=%2Fshop')
})

test('역슬래시·제어 문자가 든 주소도 싣지 않는다 — 브라우저가 슬래시로 읽거나 지우고 읽는다', () => {
  assert.equal(loginPathFor('/\\evil.example'), '/login?next=%2Fshop')
  assert.equal(loginPathFor('/\t/evil.example'), '/login?next=%2Fshop')
  assert.equal(loginPathFor('/\n/evil.example'), '/login?next=%2Fshop')
})

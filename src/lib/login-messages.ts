/**
 * 로그인 화면(`/login`)이 받는 `?error=` 코드 → 손님이 읽는 말. 그리고 «다시 로그인» 주소.
 *
 * 코드는 두 곳에서 온다.
 *
 * - **이 몰이 붙이는 것** — `not_allowed`(proxy.ts, 입장 기관이 아님) · `not_configured`(SSO 설정 없음) ·
 *   `ip_not_allowed`(접속 장소 제한, 기능 스위치 갈래에서 들어오는 중). 로그인 화면이 저마다 자기 문구로
 *   따로 적으므로 여기서는 `null` 이다 — 같은 말을 두 번 띄우지 않는다.
 * - **Auth.js 가 붙이는 것** — 실패를 `pages.signIn`·`pages.error`(둘 다 `/login`, auth.ts)로 돌려보낼 때.
 *   Auth.js 는 «손님에게 보여도 되는» 8종만 이름 그대로 넘기고 나머지는 전부 `Configuration` 으로
 *   뭉갠다(@auth/core `errors.js` 의 `clientErrors`). 이 몰은 OAuth(씨마켓) 하나 · JWT 세션 · 어댑터 없음이라
 *   실제로 올 수 있는 것은 셋이다.
 *     - `OAuthCallbackError` 씨마켓이 오류를 들고 돌아왔다(로그인 창에서 취소, 씨마켓이 입장을 거절).
 *     - `Configuration`      그 밖의 전부. 대부분은 1회용 확인 쿠키(state·PKCE, 15분)가 없어서다 —
 *                            로그인 창을 오래 열어 두었거나 뒤로 가기로 콜백 주소를 다시 열었을 때.
 *                            토큰 교환이 막힌 설정 문제도 여기로 온다(진짜 사유는 서버 로그, auth.ts logger).
 *     - `MissingCSRF`        로그인 요청의 확인값이 없다(서버 액션을 거치지 않은 옛 요청).
 *
 * 모르는 코드는 일반 문구로 접는다 — 코드 이름을 그대로 보여 주지 않는다.
 */

/** 로그인 화면이 자기 문구로 따로 적는 코드 */
const SHOWN_BY_PAGE = new Set(['not_allowed', 'not_configured', 'ip_not_allowed'])

/** `Map` 으로 둔다 — 객체면 `?error=constructor` 같은 값이 프로토타입의 함수를 집어 온다. */
const MESSAGES: ReadonlyMap<string, string> = new Map([
  [
    'OAuthCallbackError',
    '씨마켓 로그인이 끝나지 않았습니다. 로그인 창에서 취소했거나 씨마켓이 이 계정의 입장을 허락하지 않았습니다. 다시 시도해 주세요.',
  ],
  [
    'Configuration',
    '로그인을 마치지 못했습니다. 로그인 창을 오래 열어 두었거나 뒤로 가기로 돌아오면 이렇게 됩니다. 다시 시도해 주세요.',
  ],
  ['MissingCSRF', '로그인 요청을 확인하지 못했습니다. 다시 시도해 주세요.'],
])

export const LOGIN_ERROR_FALLBACK = '로그인을 마치지 못했습니다. 다시 시도해 주세요.'

/** `?error=` 코드 → 화면 문구. 코드가 없거나 화면이 따로 적는 코드면 `null`. */
export function loginErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null
  if (SHOWN_BY_PAGE.has(code)) return null
  return MESSAGES.get(code) ?? LOGIN_ERROR_FALLBACK
}

/**
 * 다시 로그인한 뒤 `next` 로 돌아오는 로그인 화면 주소.
 *
 * 앱 안 경로만 싣는다(`//evil.com` 은 프로토콜 상대 주소라 밖이다). 로그인 화면도
 * `safeNextPath`(shop-auth.ts)로 한 번 더 거른다 — 이 파일은 브라우저에서도 불리므로 그 파일을 끌어오지 않는다.
 */
export function loginPathFor(next: string | null | undefined): string {
  // 역슬래시·제어 문자는 브라우저가 슬래시로 읽거나 지우고 읽는다 — `safeNextPath` 와 같은 판정(그 주석).
  const target =
    typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !/[\\\u0000-\u001f\u007f]/.test(next)
      ? next
      : '/shop'
  return `/login?next=${encodeURIComponent(target)}`
}

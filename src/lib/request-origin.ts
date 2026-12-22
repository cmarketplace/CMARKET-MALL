/**
 * 상태를 바꾸는 창구(POST)가 «다른 곳에서 보낸 브라우저 요청» 을 가려 내는 판정.
 *
 * 로그인 쿠키는 SameSite=Lax 라 완전히 다른 사이트가 보낸 POST 에는 실리지 않는다. 그러나 **같은 상위 도메인의
 * 다른 주소**(형제 사이트)가 보낸 POST 에는 실린다 — 그쪽 화면에 결함이 하나만 있어도 로그인한 사람의 브라우저로
 * 주문·취소를 보낼 수 있다. 쿠키 설정 하나에만 기대지 않고 창구에서 한 번 더 본다.
 *
 * 브라우저는 요청마다 `Sec-Fetch-Site` 를 스스로 붙이고, 화면의 스크립트는 이 값을 바꾸지 못한다:
 *   · `same-origin` — 이 몰 화면이 보낸 요청(몰의 fetch 는 전부 이것)
 *   · `none`        — 주소창·북마크처럼 사람이 직접 연 요청
 *   · `same-site`   — 같은 상위 도메인의 다른 주소가 보낸 요청
 *   · `cross-site`  — 다른 사이트가 보낸 요청
 *
 * 뒤의 둘만 막는다. 머리말이 없는 요청(브라우저가 아닌 호출·아주 오래된 브라우저)은 막지 않는다 — 그런 호출에는
 * 로그인 쿠키가 따라오지 않거나, 따라와도 지금과 같은 조건이다. 요청 주소(Host)와 견주지 않으므로 앞단
 * 프록시가 Host 를 바꿔도 멀쩡한 주문을 막지 않는다.
 */
export function isForeignBrowserRequest(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site')?.trim().toLowerCase()
  return site === 'cross-site' || site === 'same-site'
}

/** 막을 때 돌려주는 말. 창구마다 같은 문구를 쓴다. */
export const FOREIGN_REQUEST_MESSAGE = '이 화면에서 보낸 요청이 아닙니다. 몰 화면에서 다시 시도해 주세요.'

/**
 * 씨마켓 로그아웃 화면 주소 — 몰에서 로그아웃하면 씨마켓 세션까지 끝내려고 보낸다(대표 12-14).
 *
 * 몰은 씨마켓 세션을 지울 수 없다. 씨마켓은 `c-market.kr`, 이 몰은 다른 등록 도메인이라 그쪽
 * 쿠키에 손이 닿지 않는다. 그래서 몰 세션을 지운 뒤 씨마켓 `/sso/logout` 으로 보내고, 씨마켓이
 * 자기 세션을 끝낸 다음 `post_logout_redirect_uri` 로 되돌려 보낸다. 씨마켓은 그 주소가 이 몰의
 * 등록된 콜백과 같은 origin 인지 확인한 뒤에만 보낸다.
 *
 * 로그아웃 화면은 authorize 와 **같은 테넌트 호스트**여야 한다 — 로그인 세션이 그 호스트에
 * 묶여 있다(예: `kcl.c-market.kr`). 그래서 authorize 주소의 origin 을 그대로 쓴다.
 *
 * 만들 수 없으면(SSO 키 없음·주소 깨짐) `null` — 호출부는 몰 세션만 지우고 끝낸다.
 */
export function cmarketLogoutUrl(input: {
  authorizeUrl: string
  clientId: string | undefined
  returnTo: string
}): string | null {
  const clientId = input.clientId?.trim()
  if (!clientId) return null

  let authorize: URL
  try {
    authorize = new URL(input.authorizeUrl)
  } catch {
    return null
  }

  const url = new URL('/sso/logout', authorize.origin)
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('post_logout_redirect_uri', input.returnTo)
  return url.toString()
}

/**
 * 요청 머리에서 이 몰의 origin 을 만든다 — 돌아올 주소(`post_logout_redirect_uri`)의 바탕.
 *
 * Vercel 앞단은 `x-forwarded-host`·`x-forwarded-proto` 를 싣는다. Auth.js 도 같은 값을 믿는다
 * (`trustHost: true`). 머리가 없으면 `null` — 그때는 몰 세션만 지운다.
 */
export function shopOriginFrom(get: (name: string) => string | null): string | null {
  const host = (get('x-forwarded-host') ?? get('host'))?.split(',')[0]?.trim()
  if (!host) return null
  const forwarded = get('x-forwarded-proto')?.split(',')[0]?.trim()
  const proto = forwarded || (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http' : 'https')
  try {
    return new URL(`${proto}://${host}`).origin
  } catch {
    return null
  }
}

'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { CMARKET_AUTHORIZE_URL, signIn, signOut } from '@/auth'
import { cmarketLogoutUrl, shopOriginFrom } from '@/lib/cmarket-logout'

/**
 * 씨마켓 SSO 로그인 시작.
 *
 * 폼에서 `/api/auth/signin/cmarket` 로 직접 POST 하지 않는 이유: Auth.js 는 그 엔드포인트에
 * CSRF 토큰을 요구한다. 서버 액션은 Next 가 자체 보호를 걸어 주므로 토큰을 손으로 실어 나를
 * 필요가 없다(클라이언트 컴포넌트에서도 import 해 `<form action={...}>` 에 그대로 쓴다).
 */
export async function signInWithCmarket(formData?: FormData) {
  const redirectTo = formData?.get('redirectTo')
  await signIn('cmarket', {
    redirectTo: typeof redirectTo === 'string' && redirectTo.startsWith('/') ? redirectTo : '/shop',
  })
}

/**
 * 몰에서 로그아웃 — 몰 세션을 지우고 **씨마켓 세션까지** 끝낸다(대표 12-14).
 *
 * 몰 세션만 지우면 씨마켓 세션이 살아 있어서, 다음 «씨마켓 계정으로 로그인» 이 비밀번호 없이
 * 곧장 다시 들어간다 — 사용자에겐 «로그아웃이 안 된다» 로 보였다. 씨마켓 쿠키는 다른 등록
 * 도메인이라 몰이 지울 수 없으므로 씨마켓 `/sso/logout` 으로 보내 그쪽이 끝내게 하고, 씨마켓은
 * 확인한 뒤 이 몰 첫 화면으로 되돌려 보낸다(`lib/cmarket-logout.ts`).
 *
 * SSO 키가 없는 환경(로컬 확인용 로그인)에서는 지금처럼 몰 세션만 지우고 첫 화면으로 간다.
 */
export async function signOutFromShop() {
  await signOut({ redirect: false })

  const requestHeaders = await headers()
  const origin = shopOriginFrom(name => requestHeaders.get(name))
  const target = origin
    ? cmarketLogoutUrl({
        authorizeUrl: CMARKET_AUTHORIZE_URL,
        clientId: process.env.CMARKET_CLIENT_ID,
        returnTo: `${origin}/`,
      })
    : null

  redirect(target ?? '/')
}

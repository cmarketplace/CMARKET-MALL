/**
 * 로그인 세션의 절대 수명 — **마지막 로그인 뒤 8시간이 지나면 다시 로그인**(대표 2026-12-22 «ㅇㅇ 세모네모도 8시간으로 해»).
 *
 * 왜 절대 수명인가: Auth.js 의 `session.maxAge` 는 «마지막으로 쓴 뒤»부터 센다. proxy 의 `auth()` 와
 * `SessionProvider` 가 화면을 쓸 때마다 쿠키를 다시 서명하므로, 몰을 계속 쓰는 동안 세션은 끝나지 않았다.
 * 그러면 씨마켓에서 정지·탈퇴·그룹 이탈된 부서 아이디도 몰에서는 막히지 않는다 — 씨마켓은 back-channel
 * logout 웹훅이 없어, 다시 authorize 를 타는 순간에만 원장을 재조회해 자격을 다시 가른다.
 *
 * 그래서 로그인할 때 `token.loginAt` 을 한 번만 적고, jwt 콜백이 돌 때마다 지금과 견준다.
 * 8시간을 넘겼으면 `null` 을 돌려준다 — Auth.js 가 세션 쿠키를 지우고, proxy 는 `/auth/start` 로
 * 보낸다(씨마켓 세션이 살아 있으면 사용자에겐 화면 전환으로만 보인다). 8시간 안에서는 지금처럼 쓴다.
 *
 * 세모네모 대표 결정은 2026-12-22 «ㅇㅇ 세모네모도 8시간으로 해». FITI몰(FITI-MRO)·KCL몰(KCL-MRO)도 같은 방식이다.
 */

/** 로그인 뒤 세션이 살아 있는 최대 시간(초). `session.maxAge` 도 같은 값이다. */
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60

/**
 * jwt 콜백에서 부른다 — 로그인 시각을 적거나, 8시간이 지났으면 `null`(세션 끝).
 *
 * - `signedIn`(방금 씨마켓 로그인을 마침): `loginAt` 을 지금으로 새로 적는다.
 * - `loginAt` 이 없는 토큰(이 규칙 배포 전에 발급된 쿠키): **처음 본 지금**을 로그인 시각으로 적는다 —
 *   배포 직후 쓰던 사람을 한꺼번에 튕기지 않는다.
 * - 그 밖: `now − loginAt` 이 8시간을 넘으면 `null`. 계속 쓰는 중이어도 늘어나지 않는다.
 */
export function applyLoginAge<T extends { loginAt?: number }>(
  token: T,
  { signedIn, now }: { signedIn: boolean; now: number },
): T | null {
  const loginAt = token.loginAt
  if (signedIn || typeof loginAt !== 'number' || !Number.isFinite(loginAt)) {
    return { ...token, loginAt: now }
  }
  if (now - loginAt > SESSION_MAX_AGE_SECONDS * 1000) return null
  return token
}

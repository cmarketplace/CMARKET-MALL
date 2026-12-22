/**
 * 마지막 로그인 뒤 이 시간이 지나면 다시 로그인한다(대표 12-22 «ㅇㅇ 세모네모도 8시간으로 해»).
 *
 * 쓰는 동안 늘어나지 않는 **절대 상한**이다. 세션 쿠키는 `proxy.ts` 의 `auth()` 와
 * `SessionProvider` 가 부를 때마다 다시 서명돼 만료가 밀리므로(sliding), 그것만으로는 계속
 * 쓰는 사람이 씨마켓 authorize 를 다시 타지 않는다 — 씨마켓에서 정지·탈퇴된 계정이 몰에서
 * 끝나지 않았다. 다시 로그인할 때 씨마켓이 원장을 재조회해 자격을 다시 판정한다.
 *
 * KCL몰(KCL-MRO #99)·FITI몰·세모네모가 같은 이름·같은 방식이다.
 */
export const LOGIN_MAX_AGE_SECONDS = 8 * 60 * 60

/**
 * `jwt` 콜백 끝에서 부른다. 로그인 시각(`loginAt`, epoch ms)에서 상한을 넘었으면 `null` —
 * Auth.js 는 `null` 을 받으면 세션 쿠키를 지우고 세션 없음으로 답한다(`proxy.ts` 가 다시 로그인으로 보낸다).
 *
 * `loginAt` 이 없는 토큰은 이 값이 생기기 전에 발급된 쿠키다. 배포 직후 모두 쫓겨나지 않게
 * 처음 본 지금을 로그인 시각으로 적는다 — 그 사람도 늦어도 8시간 안에 한 번 다시 로그인한다.
 */
export function enforceLoginMaxAge<T extends { loginAt?: number }>(
  token: T,
  now: number = Date.now(),
): T | null {
  if (typeof token.loginAt !== 'number') {
    token.loginAt = now
    return token
  }
  return now - token.loginAt > LOGIN_MAX_AGE_SECONDS * 1000 ? null : token
}

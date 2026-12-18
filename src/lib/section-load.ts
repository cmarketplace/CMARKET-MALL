/**
 * 화면 칸 하나의 바깥 호출 — **곧바로 시작하고**, 알려진 장애는 칸 안에서 흡수한다.
 *
 * 몰 홈처럼 칸마다 세모를 부르는 화면은 호출을 하나씩 차례로 기다리면 첫 화면이 그 합만큼 늦다.
 * 이 함수로 칸마다 호출을 한꺼번에 시작해 두고, 각 칸이 자기 것만 기다린다(`<Suspense>` 로 나중에 채운다).
 *
 * - `absorb(error)` 가 true 를 돌려주면(알려진 장애 — 기록은 absorb 가 한다) 대신값 `fallback` 으로 끝난다.
 *   한 칸이 죽어도 다른 칸은 그대로 뜬다.
 * - false 면 그 오류를 그대로 던진다(코드 잘못 같은 것은 숨기지 않는다).
 * - 기다리는 칸이 아직 받기 전에 거부되어도 «처리 안 된 거부» 로 남지 않게 빈 catch 를 하나 달아 둔다
 *   (돌려준 약속은 그대로 거부되므로 기다리는 쪽은 오류를 받는다).
 */
export function loadSection<T>(
  run: () => Promise<T>,
  fallback: T,
  absorb: (error: unknown) => boolean,
): Promise<T> {
  const promise = (async () => {
    try {
      return await run()
    } catch (error) {
      if (absorb(error)) return fallback
      throw error
    }
  })()
  promise.catch(() => {})
  return promise
}

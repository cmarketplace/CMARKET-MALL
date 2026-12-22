/**
 * 목록을 `limit` 개씩만 동시에 돌린다 — 결과는 입력 순서 그대로.
 *
 * 세모에 id 목록 조회가 없어 품목을 하나씩 부르는 곳(장바구니 새로 읽기 등)이 200줄을 한꺼번에 쏘면 세모에 그만큼이
 * 한 번에 얹힌다. 일꾼 `limit` 명이 앞에서부터 하나씩 집어 간다.
 *
 * 하나라도 실패하면 새 일을 더 시작하지 않고 그 오류로 끝난다(이미 떠난 일은 마저 끝난다) — 어차피 버릴 결과를
 * 위해 세모를 더 부르지 않는다.
 */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  run: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  let failed = false

  async function worker(): Promise<void> {
    while (!failed && next < items.length) {
      const index = next
      next += 1
      try {
        results[index] = await run(items[index], index)
      } catch (error) {
        failed = true
        throw error
      }
    }
  }

  const workers = Math.max(1, Math.min(limit, items.length))
  await Promise.all(Array.from({ length: workers }, () => worker()))
  return results
}

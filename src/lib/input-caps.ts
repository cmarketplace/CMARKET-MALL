/**
 * 손님 요청 값의 상한 — 주문·견적·구독 창구가 함께 쓴다(2026-12-22 점검 M11).
 *
 * 금액과 수량은 세모가 카탈로그로 다시 계산하므로 여기 상한은 «돈을 지키는» 장치가 아니다.
 * 말이 안 되는 값(수량 9경, 수천 자짜리 주문 키)이 세모까지 가서 500 을 내거나 기록에 남지 않게
 * 몰 문 앞에서 400 으로 돌려보내는 용도다. 그래서 정상 주문이 걸릴 일이 없게 넉넉히 잡았다.
 */

/** 한 줄 수량 — 100만 개. 복사 용지 1,000상자 같은 큰 주문도 이 밑이다. */
export const MAX_LINE_QUANTITY = 1_000_000

/** 한 개 값 — 100억 원. 안전한 정수(2^53)보다 훨씬 작아 수량과 곱해도 깨지지 않는다. */
export const MAX_UNIT_PRICE = 10_000_000_000

/** 구독 인원 — 10만 명. */
export const MAX_SUBSCRIPTION_PEOPLE = 100_000

/** 주문 재시도 키 — 화면이 만드는 키는 36자(UUID)다. */
export const MAX_CLIENT_ORDER_KEY = 100

/** 1 이상 `max` 이하의 정수인가. */
export function isCount(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= max
}

/**
 * 주문 재시도 키를 읽는다.
 *
 * - 없거나 빈 값 → `null`(키 없이 주문 — 예전 화면)
 * - 문자열이 아니거나, 너무 길거나, 눈에 안 보이는 글자가 섞였으면 → `undefined`(거절할 것)
 *
 * 조용히 `null` 로 떨어뜨리지 않는 까닭: 키가 사라지면 같은 주문이 두 번 서는 것을 막는 장치도
 * 같이 사라진다.
 */
export function clientOrderKeyOf(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') return undefined
  if (value.length > MAX_CLIENT_ORDER_KEY) return undefined
  // 눈에 보이는 ASCII 만(공백·제어 문자·한글 없음). UUID·영숫자·`-_:.` 는 모두 통과한다.
  if (!/^[\x21-\x7e]+$/.test(value)) return undefined
  return value
}

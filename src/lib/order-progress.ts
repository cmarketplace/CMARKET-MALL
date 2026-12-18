import type { OrderStatus } from '@/lib/order-types'

/**
 * 주문 상세의 진행 단계 — 세모 상태 9개를 손님이 읽는 다섯 칸으로 접는다(시험: `order-progress.test.mjs`).
 *
 *   접수 → 공급사 수락 → 배송중 → 배송완료 → 구매확정
 *
 * 공급사 수락 대기(MATCHED)는 «접수» 칸에 둔다 — 손님 쪽에서는 아직 아무도 받지 않은 주문이다.
 * 결제·계산서 진행(INVOICED)과 거래 완료(SETTLED)는 구매확정 뒤의 일이라 «구매확정» 칸까지 다 찬다.
 * 취소된 주문과 세모가 새로 보낸 모르는 상태는 단계를 그리지 않는다(`null`) — 틀린 칸을 칠하느니 상태
 * 글자(`orderStatusLabel`)만 보여 준다.
 */

export const ORDER_PROGRESS_STEPS = ['접수', '공급사 수락', '배송중', '배송완료', '구매확정'] as const

const STEP_OF: Partial<Record<OrderStatus, number>> = {
  PLACED: 0,
  MATCHED: 0,
  CONTRACTED: 1,
  SHIPPING: 2,
  DELIVERED: 3,
  INSPECTED: 4,
  INVOICED: 4,
  SETTLED: 4,
}

/** 지금 칸의 번호(0부터). 단계를 그리지 않을 주문이면 null. */
export function orderProgressStep(status: string): number | null {
  const step = (STEP_OF as Record<string, number | undefined>)[status]
  return step === undefined ? null : step
}

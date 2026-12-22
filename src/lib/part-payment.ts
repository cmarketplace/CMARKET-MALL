import type { StorefrontOrder, SupplierPart } from '@/lib/order-types'

/**
 * 직접 구매 «보냈어요» 의 세모 통로 모양과 판정(세모 #2236) — 순수 함수(시험: `order-parts.test.mjs`).
 *
 * #2236 부터 세 통로 모두 **주문자 sub(employeeNo)** 를 싣는다 — 주문할 때 보낸 값과 같은 모양이고, 다르면 없는 주문과
 * 같은 404 다. 주문 한 건 조회도 employeeNo 를 실어야 받는 계좌(`payment.account`)가 온다(안 실으면 null).
 * 몰은 이 값을 늘 세션에서 넣는다 — 브라우저가 보낸 값을 쓰지 않는다.
 *
 * 스텁(`order-parts-stub.ts`)이 세모와 같은 판정을 하도록 `paymentRule` 을 여기 둔다.
 */

export type PaymentAction = 'send' | 'undo'

/** 세모 #2236 오류 코드(`error.code`) */
export const MALL_PAYMENT_ORDER_NOT_FOUND = 'MALL_PAYMENT_ORDER_NOT_FOUND'
export const MALL_PAYMENT_NOT_CONFIRMED = 'MALL_PAYMENT_NOT_CONFIRMED'
export const MALL_PAYMENT_NOTHING_DUE = 'MALL_PAYMENT_NOTHING_DUE'
export const MALL_PAYMENT_NOT_DIRECT = 'MALL_PAYMENT_NOT_DIRECT'
export const MALL_PAYMENT_ALREADY_RECEIVED = 'MALL_PAYMENT_ALREADY_RECEIVED'

/** 주문 한 건 조회 — 주문자 sub 를 실어야 계좌가 온다. 옛 세모는 모르는 조회값을 버린다. */
export function semoOrderPath(orderNo: string, employeeNo: string): string {
  return `/orders/${encodeURIComponent(orderNo)}?employeeNo=${encodeURIComponent(employeeNo)}`
}

function unitPath(orderNo: string, unitId: string): string {
  return `/orders/${encodeURIComponent(orderNo)}/units/${encodeURIComponent(unitId)}/payment-sent`
}

/** «보냈어요» — `POST …/payment-sent { employeeNo, payerName? }`. 이름이 비면 싣지 않는다. */
export function paymentSentRequest(
  orderNo: string,
  unitId: string,
  employeeNo: string,
  payerName: string | null,
): { path: string; init: { method: 'POST'; body: string } } {
  return {
    path: unitPath(orderNo, unitId),
    init: { method: 'POST', body: JSON.stringify({ employeeNo, ...(payerName ? { payerName } : {}) }) },
  }
}

/** 되돌리기 — `DELETE …/payment-sent?employeeNo=`. */
export function paymentUndoRequest(
  orderNo: string,
  unitId: string,
  employeeNo: string,
): { path: string; init: { method: 'DELETE' } } {
  return { path: `${unitPath(orderNo, unitId)}?employeeNo=${encodeURIComponent(employeeNo)}`, init: { method: 'DELETE' } }
}

export type PaymentRuleResult =
  | { kind: 'apply'; part: SupplierPart }
  /** 바꿀 것 없이 200 — 이미 알렸음 · 업체가 이미 확인함(보냄) · 이미 되돌림(되돌리기) */
  | { kind: 'same' }
  | { kind: 'error'; status: number; code: string; message: string }

/**
 * 세모 #2236 과 같은 판정. 주문이 없거나 주문자가 다르면(남의 주문) 같은 404 다 — 그 번호가 있다는 것을 알리지 않는다.
 *
 *   보냄     DUE → 바꿈 · SENT·RECEIVED → 그대로 200 · NOT_DUE → 409 NOT_CONFIRMED
 *   되돌림   SENT → 바꿈 · DUE → 그대로 200 · RECEIVED → 409 ALREADY_RECEIVED
 *   대금 없음  직접 구매가 아니면 409 NOT_DIRECT, 직접 구매인데 없으면(취소·전부 반품) 409 NOTHING_DUE
 */
export function paymentRule(
  order: StorefrontOrder | undefined,
  unitId: string,
  employeeNo: string | null | undefined,
  action: PaymentAction,
): PaymentRuleResult {
  if (!employeeNo) {
    return { kind: 'error', status: 400, code: 'VALIDATION_ERROR', message: 'employeeNo 가 필요합니다.' }
  }
  const part = order && order.memberId === employeeNo ? order.supplierParts?.find(row => row.unitId === unitId) : undefined
  if (!order || !part) {
    return { kind: 'error', status: 404, code: MALL_PAYMENT_ORDER_NOT_FOUND, message: '주문을 찾을 수 없습니다.' }
  }
  if (!part.payment) {
    return order.route === 'DIRECT'
      ? { kind: 'error', status: 409, code: MALL_PAYMENT_NOTHING_DUE, message: '취소되었거나 모두 반품되어 주고받을 대금이 없습니다.' }
      : { kind: 'error', status: 409, code: MALL_PAYMENT_NOT_DIRECT, message: '업체 계좌로 바로 보내는 주문이 아닙니다.' }
  }
  const state = part.payment.state
  if (action === 'send') {
    if (state === 'SENT' || state === 'RECEIVED') return { kind: 'same' }
    if (state === 'DUE') return { kind: 'apply', part }
    return { kind: 'error', status: 409, code: MALL_PAYMENT_NOT_CONFIRMED, message: '아직 구매확정 전입니다.' }
  }
  if (state === 'SENT') return { kind: 'apply', part }
  if (state === 'RECEIVED') {
    return { kind: 'error', status: 409, code: MALL_PAYMENT_ALREADY_RECEIVED, message: '업체가 이미 입금을 확인해 무를 수 없습니다.' }
  }
  return { kind: 'same' }
}

import type { ShippingParts } from '@/lib/cart-amounts'
import { isDemoMode } from '@/lib/demo-mode'
import { asListRow } from '@/lib/order-parts'
import {
  ensureDemoOrders,
  stubAnswerChange, stubRequestPartCancel, stubConfirmDecline,
  stubConfirmUnit,
  stubMarkPaymentSent,
  stubUndoPaymentSent,
} from '@/lib/order-parts-stub'
import {
  stubCancelOrder,
  stubGetOrder,
  stubListOrders,
  stubPlaceOrder,
  type StubOrderLine,
} from '@/lib/postpaid-mall-stub'
import { isSemoConfigured } from '@/lib/semo-api'
import {
  semoCancelOrder,
  semoAnswerChange,
  semoRequestPartCancel,
  semoConfirmDecline,
  semoConfirmUnit,
  semoCreateOrder,
  semoGetOrder,
  semoListOrders,
  semoMarkPaymentSent,
  semoUndoPaymentSent,
} from '@/lib/semo-orders'
import type {
  OrderListPage,
  OrderPaymentInput,
  OrderRoute,
  OrderShipTo,
  PaymentMethod,
  StorefrontOrder,
} from '@/lib/order-types'

export { PostpaidMallError as OrderError } from '@/lib/postpaid-mall-stub'

/**
 * 주문 — **세모 주문 파이프라인으로 가는 이음새.**
 *
 * `SEMO_API_BASE`/`SEMO_API_KEY` 가 채워진 환경에서는 세모가 정본이다:
 * 접수 → (안전결제면) 씨마켓 원장 등록·선불 결제 → 공급사 수락 → 배송 → 구매확정 → 정산.
 * **단가는 세모가 카탈로그(또는 견적서)에서 재확정한다** — 세모 모드에서는 화면 스냅샷
 * 단가를 보내지 않으며, 영수증은 서버 확정값만 그린다.
 *
 * 키가 없으면 로컬 스텁 원장이 같은 규칙으로 자리를 지킨다(개발·데모).
 */

export interface CreateOrderInput {
  memberId: string
  /** 결제 명의(소속 회원 id) — 직원 주문에만 채운다. 회원 주문은 null(`shop-member.ts` `semoPayerMemberId`). */
  payerMemberId: string | null
  shipTo: OrderShipTo
  lines: StubOrderLine[]
  clientOrderKey: string | null
  /** 씨마켓 안전결제 / 공급사 직접 구매 (`order-types.ts`) */
  route: OrderRoute
  paymentMethod: PaymentMethod | null
  quoteNo: string | null
  /** 카드 결제 입력(결제창에서 고른 씨마켓 저장카드). 카드가 아니면 null. */
  payment: OrderPaymentInput | null
  /** 배송비 합 — 스텁이 화면 스냅샷을 믿는 값. 세모 모드에서는 보내지 않는다. */
  shipping: number
  /** 그중 면세 몫(같은 스냅샷) */
  shippingTaxFree?: number
  /** 배송비 세 몫(공급가액 축 과세 · 포함가 축 과세 · 면세) — 장바구니 조합이 낸 값(`shipping-policy.ts`) */
  shippingParts?: ShippingParts | null
}

export async function createOrder(input: CreateOrderInput): Promise<StorefrontOrder> {
  if (isSemoConfigured()) {
    return semoCreateOrder({
      memberId: input.memberId,
      payerMemberId: input.payerMemberId,
      shipTo: input.shipTo,
      lines: input.lines.map(line => ({
        itemId: line.itemId,
        quantity: line.quantity,
        offerId: line.offerId,
      })),
      clientOrderKey: input.clientOrderKey,
      route: input.route,
      paymentMethod: input.paymentMethod,
      quoteNo: input.quoteNo,
      payment: input.payment,
    })
  }
  return stubPlaceOrder(input)
}

/**
 * 내 주문 목록. `suppliers: false` 면 판매처 이름·수를 피드에서 풀지 않는다 — 홈 «재주문» 처럼 그 값을 안 쓰는 화면이
 * 세모 판매처 조회(품목마다, 최대 60번)를 아낀다(`semo-orders.ts`). 스텁 원장은 판매처를 이미 들고 있어 그대로다.
 */
export async function listOrders(
  memberId: string,
  options: { suppliers?: boolean } = {},
): Promise<OrderListPage> {
  if (isSemoConfigured()) return semoListOrders(memberId, options)
  // 데모 신원에게는 업체 몫이 든 예시 주문을 한 번 넣는다(`demo-orders.ts`) — 세모 data-47 전에 몫 화면을 눌러 보려고.
  if (isDemoMode()) ensureDemoOrders(memberId)
  // 세모 목록과 같은 모양(송장·계좌 없음)
  const orders = stubListOrders(memberId).map(asListRow)
  return { orders, total: orders.length }
}

export async function getOrder(memberId: string, orderNo: string): Promise<StorefrontOrder> {
  if (isSemoConfigured()) return semoGetOrder(memberId, orderNo)
  if (isDemoMode()) ensureDemoOrders(memberId)
  return stubGetOrder(memberId, orderNo)
}

export async function cancelOrder(memberId: string, orderNo: string): Promise<StorefrontOrder> {
  if (isSemoConfigured()) return semoCancelOrder(memberId, orderNo)
  return stubCancelOrder(memberId, orderNo)
}

/*
 * 업체 몫 누르기(세모 data-47) — 구매확정 · 직접 구매 대금 «보냈어요» · 되돌리기.
 * `memberId` 는 늘 세션의 sub 다(라우트가 `getShopMember` 로 정한다) — 세모에 employeeNo 로 그대로 간다.
 */

export async function confirmOrderUnit(memberId: string, orderNo: string, unitId: string): Promise<StorefrontOrder> {
  if (isSemoConfigured()) return semoConfirmUnit(memberId, orderNo, unitId)
  return stubConfirmUnit(memberId, orderNo, unitId)
}

/** 업체 거절 «취소 확정» — 그 몫만 취소·환불(세모 #2247). 세모 키가 없으면 스텁이 같은 코드로 흉내 낸다. */
export async function confirmUnitDecline(memberId: string, orderNo: string, unitId: string): Promise<StorefrontOrder> {
  if (isSemoConfigured()) return semoConfirmDecline(memberId, orderNo, unitId)
  return stubConfirmDecline(memberId, orderNo, unitId)
}

/** «이 업체 몫 취소 요청»(세모 #2253). 세모 키가 없으면 스텁이 같은 코드로 흉내 낸다. */
export async function requestPartCancel(
  memberId: string,
  orderNo: string,
  unitId: string,
  reason: string,
): Promise<StorefrontOrder> {
  if (isSemoConfigured()) return semoRequestPartCancel(memberId, orderNo, unitId, reason)
  return stubRequestPartCancel(memberId, orderNo, unitId, reason)
}

/** 대체 제안에 동의·거절(세모 #2250). 세모 키가 없으면 스텁이 같은 코드로 흉내 낸다. */
export async function answerUnitChange(
  memberId: string,
  orderNo: string,
  changeId: string,
  answer: 'accept' | 'reject',
): Promise<StorefrontOrder> {
  if (isSemoConfigured()) return semoAnswerChange(memberId, orderNo, changeId, answer)
  return stubAnswerChange(memberId, orderNo, changeId, answer)
}

export async function markPartPaymentSent(
  memberId: string,
  orderNo: string,
  unitId: string,
  payerName: string | null,
): Promise<StorefrontOrder> {
  if (isSemoConfigured()) return semoMarkPaymentSent(memberId, orderNo, unitId, payerName)
  return stubMarkPaymentSent(memberId, orderNo, unitId, payerName)
}

export async function undoPartPaymentSent(memberId: string, orderNo: string, unitId: string): Promise<StorefrontOrder> {
  if (isSemoConfigured()) return semoUndoPaymentSent(memberId, orderNo, unitId)
  return stubUndoPaymentSent(memberId, orderNo, unitId)
}

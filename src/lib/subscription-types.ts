/**
 * 정기구독의 모양과 어휘 — **클라이언트에서도 쓸 수 있는 부분**만 모았다(`order-types.ts` 와 같은 분리).
 *
 * 구독의 정본은 세모다(`/external/storefronts/{slug}/subscriptions`). 구독은 «카탈로그 오퍼의 조합을
 * 주기마다 주문» 하는 것이고, 매 주기의 주문은 보통 몰 주문으로 선다. 결제는 고객 유형을 따른다
 * (대표 결정 2026-12-16, 세모 `cycleOrderTermsOf`): **기업·직원은 씨마켓 포인트 자동 결제(안전결제),
 * 발주기관은 공급사와 직접 거래하는 후불(공급사별 세금계산서).** 그 전(D4, 2026-09-14)에는 모두 포인트였다.
 *
 * 단가는 세모가 정한다. 화면의 «월 예상» 은 세모가 준 지금 단가로 그린 미리보기이고, 실제 청구는
 * 주기마다 서는 주문이 정한다.
 */

import { calculateCartAmounts, supplyFromGross, type AmountLine } from '@/lib/cart-amounts'
import type { CustomerType, OrderRoute } from '@/lib/order-types'

/** 구독을 무엇으로 내나 — 씨마켓 포인트 자동 결제 / 공급사가 세금계산서로 청구(후불). */
export type SubscriptionBilling = 'POINT' | 'INVOICE'

export type SubscriptionStatus = 'ACTIVE' | 'PAUSED' | 'CANCELED' | 'PAYMENT_FAILED'
export type SubscriptionCycleStatus = 'PENDING' | 'ORDERED' | 'FAILED' | 'SKIPPED'

export interface SubscriptionFrequency {
  label: string
  /** 한 달에 몇 번 — 월 예상액(주기 금액 × 배수) 표시용. */
  multiplier: number
  /** 결제 간격(일). null 이면 달력 한 달(신청일의 일자가 닻). */
  intervalDays: number | null
}

export interface SubscriptionPlanOffer {
  offeringId: string
  itemId: string
  name: string
  /** 지금 단가(원). null 이면 그 오퍼가 지금 팔리지 않아 신청할 수 없다. */
  unitPrice: number | null
  priceTaxType: 'EXCLUSIVE' | 'INCLUSIVE'
  taxCategory: 'TAXABLE' | 'EXEMPT' | 'ZERO_RATED'
}

/** 세모에 등록된 구독 상품 = 인원당 품목 오퍼(수량 = 인원) + 선택적 기본료 오퍼(수량 1). */
export interface SubscriptionPlan {
  key: string
  name: string
  description: string | null
  includes: string[]
  frequencies: SubscriptionFrequency[]
  defaultFrequency: number
  minPeople: number
  maxPeople: number
  perPerson: SubscriptionPlanOffer
  baseFee: SubscriptionPlanOffer | null
  available: boolean
}

export interface SubscriptionEstimate {
  cycleSupply: number | null
  cycleVat: number | null
  /** 한 주기에 내는 금액(공급가액 + 부가세) — 기업은 포인트로 빠지고, 발주기관은 공급사가 청구한다. */
  cyclePayable: number | null
  monthlySupply: number | null
}

export interface SubscriptionCycle {
  cycleNo: number
  billingAt: string
  status: SubscriptionCycleStatus
  orderNo: string | null
  failureReason: string | null
  attempts: number
  orderedAt: string | null
}

export interface SubscriptionShipTo {
  name: string
  zip: string
  address: string
  tel: string | null
}

export interface Subscription {
  id: string
  status: SubscriptionStatus
  /** 다음 주기 주문의 거래 경로(세모 `route`). DIRECT = 발주기관 후불, SAFE = 포인트. 이 칸이 없는 세모는 모두 포인트였다. */
  route?: OrderRoute
  plan: { key: string; name: string }
  people: number
  frequency: SubscriptionFrequency & { index: number }
  shipTo: SubscriptionShipTo
  /** 다음 결제(주문) 예정 시각. 해지면 null. */
  nextBillingAt: string | null
  lastOrderNo: string | null
  lastBilledAt: string | null
  pausedAt: string | null
  pauseReason: string | null
  canceledAt: string | null
  cancelReason: string | null
  estimate: SubscriptionEstimate
  createdAt: string
  /** 상세에서만 온다(최신순). */
  cycles?: SubscriptionCycle[]
}

/** 신청 응답 — 첫 주기는 신청과 같은 요청에서 주문(기업은 결제까지)되므로 성패가 여기 실린다. */
export interface SubscribeResult {
  subscription: Subscription
  firstCycle: {
    /** PROCESSING = 결과를 아직 모른다 — 세모가 같은 주문 키로 다시 확인한다. 다시 신청하면 두 번 산다. */
    status: 'ORDERED' | 'FAILED' | 'PROCESSING'
    orderNo: string | null
    failureReason: string | null
    /** 402 = 포인트 부족. */
    failureStatus: number | null
  }
}

export type SubscriptionAction = 'pause' | 'resume' | 'cancel'

/** 지금 신청하면 무엇으로 내나 — 세모 `cycleOrderTermsOf` 와 같은 판정(발주기관 = 후불, 기업·직원 = 포인트). */
export function subscriptionBillingFor(customerType: CustomerType): SubscriptionBilling {
  return customerType === 'COMPANY' ? 'POINT' : 'INVOICE'
}

/** 이미 있는 구독을 무엇으로 내나 — 세모가 준 `route` 만 믿는다(12-16 전에 선 발주기관 구독은 포인트일 수 있다). */
export function subscriptionBillingOf(subscription: Pick<Subscription, 'route'>): SubscriptionBilling {
  return subscription.route === 'DIRECT' ? 'INVOICE' : 'POINT'
}

const CANCELED_HINT = '해지된 구독입니다. 이미 선 주문은 주문 내역에서 그대로 볼 수 있습니다.'

/** 내 구독 화면의 말 — 후불 구독에 «결제»·«충전» 이라고 하면 담당자가 할 일을 잘못 안다. */
export const SUBSCRIPTION_LIST_COPY: Record<
  SubscriptionBilling,
  {
    status: Record<SubscriptionStatus, string>
    hint: Record<SubscriptionStatus, string>
    cycleStatus: Record<SubscriptionCycleStatus, string>
    nextDate: string
    cycleAmount: string
    history: string
    historyEmpty: string
    historyDate: string
  }
> = {
  POINT: {
    status: {
      ACTIVE: '결제 중',
      PAYMENT_FAILED: '결제 실패 · 재시도 예정',
      PAUSED: '일시정지',
      CANCELED: '해지됨',
    },
    hint: {
      ACTIVE: '결제일 아침 9시에 씨마켓 포인트로 자동 결제되고, 그 주기의 주문이 섭니다.',
      PAYMENT_FAILED:
        '포인트가 부족해 결제하지 못했습니다. 충전해 두시면 내일 아침 9시에 다시 시도합니다(3회 실패 시 일시정지).',
      PAUSED: '정지 중에는 결제하지 않습니다. 재개하면 지나간 결제일은 건너뛰고 다음 아침에 한 번 결제합니다.',
      CANCELED: CANCELED_HINT,
    },
    cycleStatus: { PENDING: '결제 예정', ORDERED: '주문 완료', FAILED: '결제 실패', SKIPPED: '건너뜀' },
    nextDate: '다음 결제일',
    cycleAmount: '1회 결제 예상(포인트)',
    history: '결제 기록',
    historyEmpty: '아직 결제 기록이 없습니다.',
    historyDate: '결제 예정',
  },
  INVOICE: {
    status: {
      ACTIVE: '이용 중',
      PAYMENT_FAILED: '주문 실패 · 재시도 예정',
      PAUSED: '일시정지',
      CANCELED: '해지됨',
    },
    hint: {
      ACTIVE: '주문일 아침 9시에 그 주기의 주문이 자동으로 섭니다. 대금은 공급사가 보낸 세금계산서로 냅니다(후불).',
      PAYMENT_FAILED: '주문을 넣지 못했습니다. 내일 아침 9시에 다시 시도합니다(3회 실패 시 일시정지).',
      PAUSED: '정지 중에는 주문하지 않습니다. 재개하면 지나간 주문일은 건너뛰고 다음 아침에 한 번 주문합니다.',
      CANCELED: CANCELED_HINT,
    },
    cycleStatus: { PENDING: '주문 예정', ORDERED: '주문 완료', FAILED: '주문 실패', SKIPPED: '건너뜀' },
    nextDate: '다음 주문일',
    cycleAmount: '1회 예상(후불)',
    history: '주문 기록',
    historyEmpty: '아직 주문 기록이 없습니다.',
    historyDate: '주문 예정',
  },
}

/** 구독 오퍼 한 줄 → 장바구니 금액 줄. 세모 `calculateStorefrontOrderAmounts` 가 보는 축·구분을 그대로 옮긴다. */
function subscriptionAmountLine(offer: SubscriptionPlanOffer, unitPrice: number, quantity: number): AmountLine {
  const taxFree = offer.taxCategory === 'EXEMPT' || offer.taxCategory === 'ZERO_RATED'
  // 포함가 오퍼(세모 #2162 applyGrossPrice 뒤 INCLUSIVE)는 포함가로 계산한다. 면세 줄은 ÷1.1 하지 않고 그대로.
  if (!taxFree && offer.priceTaxType === 'INCLUSIVE') {
    return { unitPrice: supplyFromGross(unitPrice), unitGrossPrice: unitPrice, taxFree, quantity }
  }
  return { unitPrice, taxFree, quantity }
}

/**
 * 지금 단가로 본 미리보기. 세모 `estimateSubscription` 과 같은 계산이다 — 인원당 줄(수량 = 인원)과
 * 기본료 줄(수량 1)을 주문 금액 계산(`calculateCartAmounts` = 세모 `calculateStorefrontOrderAmounts`)에 넣는다.
 * 화면에서 인원·주기를 바꿀 때마다 왕복하지 않으려고 여기서도 계산한다. 팔 수 없는 오퍼가 있으면 null.
 *
 * `cyclePayable` 은 세모 `estimate.cyclePayable` 과 1원까지 같다. 월 예상(부가세 포함)은 그 값 × 배수.
 * 예전(~12-16)에는 단가 × 인원을 «공급가액» 이라 부르고 첫 회 결제액을 ×1.1 로 어림했다 — 포함가·면세 플랜에서 틀렸다.
 */
export function previewSubscription(
  plan: Pick<SubscriptionPlan, 'perPerson' | 'baseFee' | 'frequencies'>,
  people: number,
  frequencyIndex: number,
): { cycleSupply: number; cycleVat: number; cyclePayable: number; monthlyPayable: number } | null {
  const frequency = plan.frequencies[frequencyIndex] ?? plan.frequencies[0]
  if (!frequency || plan.perPerson.unitPrice == null) return null
  if (plan.baseFee && plan.baseFee.unitPrice == null) return null
  const lines = [subscriptionAmountLine(plan.perPerson, plan.perPerson.unitPrice, people)]
  if (plan.baseFee && plan.baseFee.unitPrice != null) lines.push(subscriptionAmountLine(plan.baseFee, plan.baseFee.unitPrice, 1))
  const amounts = calculateCartAmounts(lines)
  return {
    cycleSupply: amounts.supply,
    cycleVat: amounts.vat,
    cyclePayable: amounts.total,
    monthlyPayable: amounts.total * frequency.multiplier,
  }
}

/** 내 구독의 월 예상(부가세 포함) = 세모 회차 예상 결제액 × 배수. 세모가 예상을 못 내면 null. */
export function monthlyPayableOf(subscription: Pick<Subscription, 'estimate' | 'frequency'>): number | null {
  const cycle = subscription.estimate.cyclePayable
  return cycle === null ? null : cycle * subscription.frequency.multiplier
}

export function clampPlanPeople(plan: Pick<SubscriptionPlan, 'minPeople' | 'maxPeople'>, value: number): number {
  if (!Number.isFinite(value)) return plan.minPeople
  return Math.min(plan.maxPeople, Math.max(plan.minPeople, Math.round(value)))
}

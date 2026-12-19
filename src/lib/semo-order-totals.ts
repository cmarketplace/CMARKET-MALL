/**
 * 세모 주문 응답의 금액 칸 → 몰 주문 금액 칸 — 순수 함수.
 *
 * 세모가 판매자 배송비를 셈한 주문(SEMO_MVP #2200, 2026-12-19)은 `totalSupply` 에 **배송비 공급가액이 들어 있고**,
 * 배송비를 `shippingSupply`(공급가액)·`shippingTaxFree`(그중 면세 몫)로 따로 준다. 몰 주문 칸은
 * «상품 공급가액(`totalSupply`) · 배송비(`totalShipping`) · 부가세» 로 나눠 그리므로(`amountRows`) 배송비를 빼서 옮긴다.
 * `shippingSupply` 가 없는 주문(배송조건 없음·옛 주문)은 받은 그대로다 — 총액(`totalPayable`)은 어느 쪽이든 그대로.
 */
export interface SemoOrderTotalsInput {
  totalSupply: number
  totalVat: number
  totalPayable: number
  totalShipping?: number | null
  shippingSupply?: number | null
  shippingTaxFree?: number | null
  /** 손님이 내는 배송비(부가세 포함 — 포함가 축 배송비 그대로) */
  shippingPayable?: number | null
}

export interface MallOrderTotals {
  totalSupply: number
  totalShipping: number
  shippingTaxFree: number | null
  shippingPayable: number | null
  totalVat: number
  totalPayable: number
}

const int = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null

export function mallOrderTotals(order: SemoOrderTotalsInput): MallOrderTotals {
  const shippingSupply = int(order.shippingSupply)
  if (shippingSupply !== null && shippingSupply >= 0) {
    const taxFree = int(order.shippingTaxFree)
    return {
      totalSupply: order.totalSupply - shippingSupply,
      totalShipping: shippingSupply,
      shippingTaxFree: taxFree === null ? 0 : Math.min(shippingSupply, Math.max(0, taxFree)),
      shippingPayable: int(order.shippingPayable),
      totalVat: order.totalVat,
      totalPayable: order.totalPayable,
    }
  }
  return {
    totalSupply: order.totalSupply,
    totalShipping: int(order.totalShipping) ?? 0,
    shippingTaxFree: int(order.shippingTaxFree),
    shippingPayable: int(order.shippingPayable),
    totalVat: order.totalVat,
    totalPayable: order.totalPayable,
  }
}

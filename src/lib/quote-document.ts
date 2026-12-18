import type { Product } from '@/components/Shop/product.data'
import { combine, type AssignedLine, type CombinationMode } from '@/lib/cart-combination'
import { quoteMatchesLines, type QuoteLine, type StorefrontQuote } from '@/lib/quote-types'

/**
 * 견적서 한 장 — 화면·인쇄·«이 견적으로 주문» 이 같이 쓰는 판단(순수 함수만).
 *
 * 견적서의 숫자는 **세모가 확정한 값**(한 건 조회 응답)만 쓴다. 여기서 하는 일은 그 값을 종이 모양으로
 * 옮기는 것과, 그 견적번호로 주문할 수 있게 장바구니를 견적서 그대로 다시 세우는 것 두 가지다.
 */

/**
 * 견적서 줄의 보이는 단가와 금액 — **금액 = 보이는 단가 × 수량**.
 *
 * 영수증(`OrderComplete`)과 같은 표기다: 업체가 부가세 포함가로 정한 줄은 포함가를, 면세 줄은 단가 그대로,
 * 나머지는 공급가 단가를 보인다. 합계(공급가액·부가세·총액)는 줄을 더하지 않고 세모가 준 값을 그대로 쓴다 —
 * 부가세는 축마다 합계에서 한 번만 나오므로(`cart-amounts.ts`) 줄 금액을 더하면 몇 원 어긋날 수 있다.
 */
export function quoteLineAmount(
  line: Pick<QuoteLine, 'quantity' | 'unitPrice' | 'unitGrossPrice' | 'taxFree'>,
): { unitPrice: number; amount: number; note: '부가세 포함' | '면세' | null } {
  if (line.taxFree) {
    return { unitPrice: line.unitPrice, amount: line.unitPrice * line.quantity, note: '면세' }
  }
  const gross = line.unitGrossPrice
  if (typeof gross === 'number' && Number.isSafeInteger(gross) && gross > 0) {
    return { unitPrice: gross, amount: gross * line.quantity, note: '부가세 포함' }
  }
  return { unitPrice: line.unitPrice, amount: line.unitPrice * line.quantity, note: null }
}

/** 이 견적서로 주문서를 쓸 수 있는 종류인가 — 장바구니 견적만. 구독 견적서는 정기구독에서 신청한다. */
export function isCartQuote(quote: Pick<StorefrontQuote, 'kind' | 'lines'>): boolean {
  return quote.kind === 'CART' && quote.lines.length > 0
}

/**
 * 장바구니가 이미 이 견적서의 품목·수량 그대로인가. 그렇다면 장바구니를 견적서로 다시 세워도 잃는 것이
 * 없으므로 묻지 않는다. 한 줄이라도 다르면(더 담긴 품목·다른 수량) 덮어쓰기 전에 먼저 묻는다.
 */
export function cartHoldsQuote(
  quote: Pick<StorefrontQuote, 'lines'>,
  cart: readonly { product: { id: string }; quantity: number }[],
): boolean {
  if (cart.length !== quote.lines.length) return false
  const wanted = new Map(quote.lines.map(line => [line.itemId, line.quantity]))
  return cart.every(line => wanted.get(line.product.id) === line.quantity)
}

export interface QuoteCartLine {
  product: Product
  quantity: number
  offerId: string | null
}

export type QuoteCartPlan =
  | { ok: true; lines: QuoteCartLine[]; mode: CombinationMode }
  /** 몰에서 더 이상 팔지 않는 품목이 있다 — 품명을 알려 주고 다시 발급하게 한다. */
  | { ok: false; reason: 'MISSING'; missing: string[] }
  /** 품목은 있지만 견적서의 업체·단가 조합을 지금 카탈로그로 다시 세울 수 없다(업체가 판매를 접는 등). */
  | { ok: false; reason: 'CHANGED' }

/**
 * 조합된 줄 → 결제 화면이 견적서와 맞춰 보는 키(품목·수량·오퍼). `place-order.ts` `toOrderLine` 과 같은 규칙이다 —
 * 목록에서 담겨 오퍼가 없던 줄의 `base:` 가짜 오퍼는 «오퍼 없음» 으로 본다.
 */
function orderKeyOf(line: AssignedLine): { itemId: string; quantity: number; offerId: string | null } {
  const offerId = line.offer.offerId
  return { itemId: line.product.id, quantity: line.quantity, offerId: offerId.startsWith('base:') ? null : offerId }
}

/**
 * 견적서의 업체가 그대로 나오는 조합을 찾는 순서 — 손님이 덜 놀라는 것부터(최저가 → 업체 최소화).
 * 줄마다 업체를 고르는 «직접 고르기» 는 없다(판매 업체는 이미 정해짐) — 예전에 그렇게 발급한 견적서는
 * 두 방식 어느 쪽으로도 같은 업체가 나오지 않으면 «바뀜» 이고, 다시 발급은 최저가 조합이다.
 */
const MODE_ORDER: readonly CombinationMode[] = ['best', 'single']

/**
 * 장바구니를 이 견적서로 다시 세울 줄과 조합 방식.
 *
 * 결제 화면은 «견적서 = 지금 조합» 일 때만 견적번호를 보낸다(`quoteMatchesLines`). 그래서 같은 판정(같은 키)으로
 * 조합 방식을 고른다 — 여기서 맞다고 한 장바구니는 결제 화면에서도 견적 단가로 잠긴다.
 *
 * 공급기업(`lowestOnly`)은 업체를 고르지 않는다(세모가 최저가로 정한다) — 품목·수량만 맞추고 최저가 조합이다.
 */
export function planQuoteCart(
  quote: Pick<StorefrontQuote, 'kind' | 'lines'>,
  products: readonly Product[],
  { lowestOnly }: { lowestOnly: boolean },
): QuoteCartPlan {
  const byId = new Map(products.map(product => [product.id, product]))
  const missing = quote.lines.filter(line => !byId.has(line.itemId)).map(line => line.name)
  if (missing.length > 0) return { ok: false, reason: 'MISSING', missing }

  const lines: QuoteCartLine[] = quote.lines.map(line => ({
    product: byId.get(line.itemId)!,
    quantity: line.quantity,
    offerId: lowestOnly ? null : line.offerId,
  }))

  for (const mode of lowestOnly ? (['best'] as const) : MODE_ORDER) {
    const result = combine(lines, mode)
    if (quoteMatchesLines(quote, result.lines.map(orderKeyOf), { ignoreOffers: lowestOnly })) {
      return { ok: true, lines, mode }
    }
  }
  return { ok: false, reason: 'CHANGED' }
}

/**
 * «같은 품목으로 다시 발급» 에 보낼 조합 — 견적서와 같은 업체가 나오는 방식이 있으면 그것으로(`planQuoteCart`
 * 결과), 업체가 판매를 접어 다시 세울 수 없으면 최저가 조합으로. 몰에 없는 품목이 있으면 null — 발급해도
 * 세모가 409 로 막으니 품명을 먼저 알린다.
 */
export function reissueCombination(
  quote: Pick<StorefrontQuote, 'lines'>,
  plan: QuoteCartPlan,
): { mode: CombinationMode; items: { itemId: string; quantity: number; offerId: string | null }[] } | null {
  if (plan.ok) {
    return {
      mode: plan.mode,
      items: plan.lines.map(line => ({ itemId: line.product.id, quantity: line.quantity, offerId: line.offerId })),
    }
  }
  if (plan.reason === 'MISSING') return null
  return {
    mode: 'best',
    items: quote.lines.map(line => ({ itemId: line.itemId, quantity: line.quantity, offerId: null })),
  }
}

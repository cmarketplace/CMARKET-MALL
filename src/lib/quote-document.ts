import type { Product } from '@/components/Shop/product.data'
import { amountRows, lineTotal, onlyTaxFree, type AmountRow } from '@/lib/cart-amounts'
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
 * 견적서는 **세모가 확정한 값**을 그대로 옮긴다 — 몰이 공급가에 ×1.1 을 다시 하지 않는다. 영수증(`OrderComplete`)과
 * 같은 표기다:
 *
 * - 세모가 포함가로 잠근 과세 줄(`unitGrossPrice`) → 포함가 × 수량 · «부가세 포함». 세모네모 포함가 스위치가 켜진 뒤
 *   발급한 견적서는 과세 줄이 모두 이쪽이라, 장바구니·결제 화면의 고객 단가(`customerUnitPrice`)와 같은 숫자다.
 * - 면세 줄 → 단가 그대로 · «면세».
 * - 그 밖(스위치 전에 발급한 별도 줄) → 세모가 적은 공급가 단가 · «부가세 별도». 말 없이 두면 포함가 줄과 섞여
 *   같은 축으로 읽힌다.
 *
 * 합계(공급가액·부가세·총액)는 줄을 더하지 않고 세모가 준 값을 그대로 쓴다 —
 * 부가세는 축마다 합계에서 한 번만 나오므로(`cart-amounts.ts`) 줄 금액을 더하면 몇 원 어긋날 수 있다.
 */
export function quoteLineAmount(
  line: Pick<QuoteLine, 'quantity' | 'unitPrice' | 'unitGrossPrice' | 'taxFree'>,
): { unitPrice: number; amount: number; note: '부가세 포함' | '면세' | '부가세 별도' } {
  if (line.taxFree) {
    return { unitPrice: line.unitPrice, amount: line.unitPrice * line.quantity, note: '면세' }
  }
  // 금액은 장바구니 합계와 같은 `lineTotal`(포함가는 0보다 큰 정수만 인정)로 — 견적서와 결제 화면의 줄 금액이 갈리지 않게.
  const gross = line.unitGrossPrice
  if (typeof gross === 'number' && Number.isSafeInteger(gross) && gross > 0) {
    return { unitPrice: gross, amount: lineTotal(line), note: '부가세 포함' }
  }
  return { unitPrice: line.unitPrice, amount: lineTotal(line), note: '부가세 별도' }
}

/**
 * 견적서 합계 줄 — 세모가 확정한 공급가액·배송비·부가세·총액을 종이에 옮긴다(줄을 더하지 않는다).
 *
 * - 포함가 스위치 뒤 발급한 견적서(별도 줄이 없음) → 장바구니·결제와 같은 줄(`amountRows`): 공급가액 · 부가세 ·
 *   배송비(부가세 포함, 면세 줄만이면 면세). 대표 2026-12-19 «새로 발급하는 견적서의 배송비도 포함가로».
 * - 스위치 전에 발급한 견적서(«부가세 별도» 줄이 있음) → 그대로: 공급가액 · 배송비 · 부가세
 *   (대표 2026-12-19 «이미 나간 옛 견적서는 그대로»).
 */
export function quoteAmountRows(
  quote: Pick<StorefrontQuote, 'lines' | 'supply' | 'shipping' | 'vat' | 'total' | 'shippingTaxFree' | 'shippingPayable'>,
): AmountRow[] {
  const legacy = quote.lines.some(line => quoteLineAmount(line).note === '부가세 별도')
  if (legacy) {
    const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
    return [
      { key: 'supply', amount: quote.supply, text: won(quote.supply) },
      { key: 'shipping', amount: quote.shipping, text: quote.shipping > 0 ? won(quote.shipping) : '무료' },
      { key: 'vat', amount: quote.vat, text: won(quote.vat) },
    ]
  }
  return amountRows(
    {
      supply: quote.supply,
      shipping: quote.shipping,
      vat: quote.vat,
      total: quote.total,
      ...(typeof quote.shippingPayable === 'number' ? { shippingPayable: quote.shippingPayable } : {}),
    },
    typeof quote.shippingTaxFree === 'number'
      ? { shippingTaxFree: quote.shippingTaxFree }
      : { taxFreeOnly: onlyTaxFree(quote.lines) },
  )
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
 * 두 방식 어느 쪽으로도 같은 업체가 나오지 않으면, 발주기관이 줄마다 업체를 **직접 고른** 견적서다 —
 * 그 업체들을 줄에 고정해(`CombinationInput.offerId`) 다시 세운다. 그래도 안 되면(업체가 판매를 접는 등) «바뀜».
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

  // 먼저 업체를 고정하지 않고 방식만으로 — 장바구니에 «고른 업체» 를 남기지 않는 편이 손님이 덜 놀란다.
  const lines: QuoteCartLine[] = quote.lines.map(line => ({
    product: byId.get(line.itemId)!,
    quantity: line.quantity,
    offerId: null,
  }))

  for (const mode of lowestOnly ? (['best'] as const) : MODE_ORDER) {
    const result = combine(lines, mode)
    if (quoteMatchesLines(quote, result.lines.map(orderKeyOf), { ignoreOffers: lowestOnly })) {
      return { ok: true, lines, mode }
    }
  }

  // 발주기관이 직접 고른 업체로 발급한 견적서 — 견적서의 업체를 줄마다 고정한다. 공급기업은 업체를 고르지 않는다.
  if (!lowestOnly) {
    const pinned: QuoteCartLine[] = quote.lines.map(line => ({
      product: byId.get(line.itemId)!,
      quantity: line.quantity,
      offerId: line.offerId,
    }))
    const result = combine(pinned, 'best')
    if (quoteMatchesLines(quote, result.lines.map(orderKeyOf), { ignoreOffers: false })) {
      return { ok: true, lines: pinned, mode: 'best' }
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

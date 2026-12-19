import { supplyFromGross } from '@/lib/cart-amounts'
import type { OrderRoute } from '@/lib/order-types'

/**
 * 견적서 — «견적서 먼저, 주문은 결재 후».
 *
 * 기관 담당자는 주문 전에 품의를 올려야 한다. 장바구니(또는 구독 설계)에서 견적번호와
 * 유효기간이 박힌 견적서를 먼저 받고, 결재가 끝나면 **그 견적번호로** 주문한다.
 * 견적 유효기간 안에는 단가가 잠긴다.
 *
 * 견적서는 몰이 발급하는 문서다 — 세모 주문 파이프라인과 별개의 원장(`quotes.ts`)이고,
 * 주문에는 `quoteNo` 로만 연결된다.
 */

export type QuoteKind = 'CART' | 'SUBSCRIPTION'

/** 견적 유효기간(일). 이 안에는 견적 단가로 주문할 수 있다. */
export const QUOTE_VALID_DAYS = 7

export interface QuoteLine {
  itemId: string
  name: string
  spec: string | null
  unit: string | null
  quantity: number
  unitPrice: number
  /** 부가세 포함 단가(세모 `grossPrice`). 있으면 합계를 이 값으로 계산한다. 선택 — 옛 줄에는 없다 */
  unitGrossPrice?: number | null
  /** 면세·영세 줄 — 부가세 0. 선택 — 옛 줄에는 없다 */
  taxFree?: boolean
  offerId: string | null
  supplierName: string | null
}

export interface QuoteSubscription {
  planKey: string
  planName: string
  people: number
  frequencyLabel: string
  /** 월 예상 금액(공급가액). */
  monthlyEstimate: number
}

export interface StorefrontQuote {
  quoteNo: string
  kind: QuoteKind
  memberId: string
  createdAt: string
  /** 이 시각까지 견적 단가로 주문할 수 있다. */
  validUntil: string
  route: OrderRoute | null
  lines: QuoteLine[]
  supply: number
  shipping: number
  /** 배송비의 면세 몫(공급가액) — 배송 묶음에 면세 상품만 있으면 전부, 섞이면 비율로 나눈 나머지(`shipping-policy.ts`). 없으면 줄이 모두 면세일 때만 전부 */
  shippingTaxFree?: number | null
  /** 손님이 내는 배송비(부가세 포함) — 포함가 축 배송비 그대로 + 공급가액 축 과세 몫과 그 부가세 + 면세 몫. 없으면(옛 주문) 공급가액에서 셈 */
  shippingPayable?: number | null
  vat: number
  total: number
  supplierCount: number
  subscription: QuoteSubscription | null
}

export function isQuoteValid(quote: Pick<StorefrontQuote, 'validUntil'>, now = new Date()): boolean {
  return new Date(quote.validUntil).getTime() >= now.getTime()
}

/**
 * 견적서가 **지금 결제 화면의 조합과 같은가.** 세모는 견적번호가 오면 품목·수량만 맞춰 보고 견적서의
 * 오퍼·단가로 주문을 세운다. 장바구니에서 조합(공급사)을 바꾼 뒤에도 견적번호를 보내면 화면에는 B사
 * 금액이 보이는데 카드는 A사 견적 단가로 승인됐다(2026-09-16 검수) — 같을 때만 견적번호를 보낸다.
 *
 * 공급기업은 오퍼를 고르지 않는다(세모가 최저가로 정한다) — 품목·수량만 본다.
 */
export function quoteMatchesLines(
  quote: Pick<StorefrontQuote, 'kind' | 'lines'>,
  lines: readonly { itemId: string; quantity: number; offerId: string | null }[],
  options: { ignoreOffers: boolean },
): boolean {
  if (quote.kind !== 'CART' || quote.lines.length !== lines.length) return false
  const key = (line: { itemId: string; quantity: number; offerId: string | null }) =>
    options.ignoreOffers
      ? `${line.itemId}|${line.quantity}`
      : `${line.itemId}|${line.quantity}|${line.offerId ?? ''}`
  const expected = quote.lines.map(key).sort()
  const actual = lines.map(key).sort()
  return expected.every((value, index) => value === actual[index])
}

/** 주문 라우트가 «견적서를 쓸 수 없다» 고 답할 때의 코드 — 결제 화면은 활성 견적을 내려놓는다. */
export const QUOTE_UNUSABLE_CODE = 'QUOTE_UNUSABLE'

/**
 * 세모 견적 줄의 단가 축 → 몰 줄의 단가 칸.
 *
 * 몰의 `unitPrice` 는 공급가액 축이다. 세모가 포함가로 잠근 과세 줄(INCLUSIVE)은 포함가를
 * `unitGrossPrice` 로 두고 표시용 공급가액 단가를 역산한다 — 합계는 포함가로 계산하므로(`cart-amounts.ts`)
 * 견적서 합계와 같다. **면세·영세 줄은 축과 무관하게 단가 그대로다** — 포함된 부가세가 없으므로
 * 1.1 로 나누면 면세 상품이 9% 싸게 계산된다(세모 `storefront-order-amounts.ts` 와 같은 규칙).
 */
export function quoteLinePricing(line: {
  unitPrice: number
  priceTaxType?: string | null
  taxCategory?: string | null
}): Pick<QuoteLine, 'unitPrice' | 'unitGrossPrice' | 'taxFree'> {
  const taxFree = line.taxCategory === 'EXEMPT' || line.taxCategory === 'ZERO_RATED'
  if (!taxFree && line.priceTaxType === 'INCLUSIVE') {
    return { unitPrice: supplyFromGross(line.unitPrice), unitGrossPrice: line.unitPrice, taxFree }
  }
  return { unitPrice: line.unitPrice, unitGrossPrice: null, taxFree }
}

/**
 * 전에 링크로 담아 팔던 상품(«대신 사 드림» 오퍼)의 가격 규칙. 링크는 이제 물품등록 요청으로만 받는다
 * (2026-12-16 대표 결정, `item-requests.ts`) — 이 규칙은 장바구니·가격 계산이 `offer.link` 가 있는 오퍼를 셀 때만 쓴다.
 *
 * 심부름값: **건당 2,000원, 부가세 포함**(2026-09-17 대표 결정). 수량과 무관하게 주문 한 줄에 한 번.
 */
export const ERRAND_FEE_PER_REQUEST = 2_000

/**
 * 몰에 진열된 «대신 사 드림» 오퍼의 수량별 단가.
 *
 * 세모가 주문·견적을 확정할 때 쓰는 함수와 **같은 식**이다(세모가 정본, 이건 화면용 사본). 두 곳의 숫자가 다르면 장바구니
 * 금액과 주문 금액이 갈라지므로, 같은 시험 표(`link-errand.test.mjs` ↔ 세모 `link-errand-pricing.spec.ts`)를 쓴다.
 *
 *   단가(부가세 포함) = ⌈(인터넷 판매가 × 수량 + 배송비 + 심부름값) ÷ 수량⌉
 *   몰이 공급가액 축(세모네모)이면 단가 = ⌈같은 합계 × 10 ÷ (11 × 수량)⌉
 * 카드수수료는 별도(요율 확정 전에는 숫자 없이 «별도»).
 */
export interface LinkPriceInput {
  /** 인터넷 판매가(개당, 부가세 포함) */
  linkPrice: number
  /** 인터넷 배송비(부가세 포함). 무료면 0 */
  shipping: number
  quantity: number
  /** 몰 가격 축 — 세모네모는 공급가액(false) */
  includeVat: boolean
}

export interface LinkPriceQuote {
  quantity: number
  goods: number
  errandFee: number
  totalInclusive: number
  unitInclusive: number
  /** 몰 축 단가 — 장바구니·주문 */
  unitPrice: number
  lineTotal: number
}

const isWon = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000_000_000

export function quoteLinkPrice(input: LinkPriceInput): LinkPriceQuote | null {
  const { linkPrice, shipping, quantity, includeVat } = input
  if (!isWon(linkPrice) || linkPrice < 1 || !isWon(shipping)) return null
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100_000) return null
  const goods = linkPrice * quantity + shipping
  const totalInclusive = goods + ERRAND_FEE_PER_REQUEST
  const unitInclusive = Math.ceil(totalInclusive / quantity)
  const unitPrice = includeVat ? unitInclusive : Math.ceil((totalInclusive * 10) / (11 * quantity))
  return {
    quantity,
    goods,
    errandFee: ERRAND_FEE_PER_REQUEST,
    totalInclusive,
    unitInclusive,
    unitPrice,
    lineTotal: unitPrice * quantity,
  }
}

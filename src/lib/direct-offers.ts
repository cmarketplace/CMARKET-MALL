import type { CatalogOffer, Product } from '@/components/Shop/product.data'
import type { CustomerType } from '@/lib/order-types'
import { customerUnitPriceAt, grossUnitPriceAt, productCustomerPrice, unitPriceAt } from '@/lib/offer-pricing'

/**
 * 발주기관이 고를 수 있는 업체 — **직접 계약을 받는 업체**만(대표 2026-12-21, 수노 전달). 순수 함수만 둔다.
 *
 * 발주기관은 공급사와 직접 계약만 한다(2026-12-16). 직접 구매를 받지 않는 업체(`directPurchase: false` — 예: «안전결제만»
 * 이던 업체, «링크로 사기» 상품)는 발주기관의 장바구니 조합(최저가 조합·업체 최소화)에 들어가지 않고, 상세·장바구니에는
 * «직접 계약을 받지 않는 업체» 로 보이기만 한다. 결제 화면의 막음(`CheckoutView` directBlockers)은 마지막 울타리로 남는다.
 *
 * 쓰는 자리는 셋뿐이다 — 장바구니 조합에 넣기 전(`useCartCombination`), 견적서(`/api/shop/quotes`), 상세 구매 칸.
 * 조합 계산(`cart-combination.ts`) 자체는 손대지 않는다: 걸러진 상품을 받을 뿐이다.
 *
 * 값을 보이는 모든 자리(목록·검색·가격순·홈 선반·추천·찜·절감 계산)도 발주기관에게는 받는 업체 중 최저가다(대표 2026-12-22,
 * «살 수 없는 값은 보이지 않는다») — 서버가 상품을 내보내는 자리에서 `forViewer` 로 바꾼다(`maskForViewer` 옆). 기업은 그대로.
 */

/** 이 업체가 발주기관과 직접 계약하는가(직접 구매를 받는가). 값이 없으면 받는 것으로 본다(세모 피드 기본값과 같다). */
export function acceptsDirectContract(offer: Pick<CatalogOffer, 'directPurchase'>): boolean {
  return offer.directPurchase !== false
}

/** 상품의 오퍼 중 직접 계약을 받지 않는 업체 — 발주기관 화면에 «직접 계약을 받지 않는 업체» 로만 보인다. */
export function nonDirectOffers(product: Pick<Product, 'offers'>): CatalogOffer[] {
  return (product.offers ?? []).filter(offer => !acceptsDirectContract(offer))
}

/** 직접 계약을 받는 업체의 오퍼만(없으면 빈 목록). 상세 구매 칸이 발주기관의 «담기는 업체» 를 여기서 고른다. */
export function directOffersOf(product: Pick<Product, 'offers'>): CatalogOffer[] {
  return (product.offers ?? []).filter(acceptsDirectContract)
}

/**
 * 발주기관이 이 상품을 살 수 없는가 — 오퍼가 있는데 **모두** 직접 계약을 받지 않는 업체다.
 * 오퍼가 아직 없는 상품(목록에서 담아 맞추기 전)은 모른다 — false.
 */
export function noDirectSupplier(product: Pick<Product, 'offers'>): boolean {
  const offers = product.offers ?? []
  return offers.length > 0 && offers.every(offer => !acceptsDirectContract(offer))
}

/**
 * 발주기관 장바구니 조합에 넣을 상품 — 직접 계약을 받지 않는 업체의 오퍼를 뺀다. 그래서 최저가 조합도 업체 최소화도
 * 그 업체로 떨어지지 않는다. 직접 계약을 받는 업체가 하나도 없으면 상품을 그대로 둔다 — 조합은 그 업체로 잡고,
 * 장바구니(«직접 계약을 받는 업체가 없어 주문할 수 없습니다»)와 결제 화면(주문 단추 막음)이 그 사실을 알린다.
 */
export function forDirectContract<P extends Product>(product: P): P {
  const offers = product.offers ?? []
  const direct = offers.filter(acceptsDirectContract)
  if (direct.length === 0 || direct.length === offers.length) return product
  return { ...product, offers: direct }
}

/* ── 값을 보이는 자리 — 발주기관에게는 직접 계약을 받는 업체의 값만(대표 2026-12-22) ─────────── */

/**
 * 상품을 발주기관 눈으로 — 카드의 값·최고가·«공급사 N곳» 을 직접 계약을 받는 업체만으로 바꾼다. 오퍼는 그대로 둔다(상세 공급사
 * 카드는 받지 않는 업체도 «고를 수 없음» 으로 보인다). 파는 업체가 모두 받지 않으면 값 대신 `directUnavailable`.
 *
 *   오퍼가 있는 상품(상세·장바구니·찜)  오퍼로 셈한다 — 1개 기준 고객 단가(부가세 포함)가 가장 낮은 받는 업체.
 *   오퍼가 없는 목록 줄                세모가 미리 셈한 `directOfferCount`·`directPrice`… 가 있으면 그 값. 없으면 그대로 —
 *                                     지금 세모는 «직접 구매» 원천이 없어 모든 오퍼가 받는 것으로 나가므로 `basePrice` 가 곧 그 값이다.
 */
export function forDirectViewer<P extends Product>(product: P): P {
  const offers = product.offers ?? []
  if (offers.length > 0) {
    const direct = offers.filter(acceptsDirectContract)
    if (direct.length === offers.length) return product
    if (direct.length === 0) return { ...product, directUnavailable: true }
    const priceOf = (offer: CatalogOffer) => customerUnitPriceAt(offer, 1, product)
    const lowest = direct.reduce((best, offer) => (priceOf(offer) < priceOf(best) ? offer : best))
    return {
      ...product,
      basePrice: unitPriceAt(lowest, 1),
      grossPrice: grossUnitPriceAt(lowest, 1),
      maxPrice: Math.max(...direct.map(offer => unitPriceAt(offer, 1))),
      offerCount: direct.length,
    }
  }
  if (typeof product.directOfferCount === 'number') {
    if (product.directOfferCount <= 0) return { ...product, directUnavailable: true }
    if (typeof product.directPrice === 'number') {
      return {
        ...product,
        basePrice: product.directPrice,
        grossPrice: product.directGrossPrice ?? null,
        maxPrice: product.directMaxPrice ?? null,
        offerCount: product.directOfferCount,
      }
    }
  }
  return product
}

/** 보는 사람의 고객 유형대로 — 발주기관이면 `forDirectViewer`, 기업(직원 포함)·비로그인은 그대로. */
export function forViewer<P extends Product>(product: P, customerType: CustomerType | null | undefined): P {
  return customerType === 'INSTITUTION' ? forDirectViewer(product) : product
}

/** 목록 한 벌을 보는 사람대로(`forViewer`). */
export function forViewerList<P extends Product>(products: readonly P[], customerType: CustomerType | null | undefined): P[] {
  return products.map(product => forViewer(product, customerType))
}

/**
 * 가격순 비교 — 카드에 보이는 값(부가세 포함)으로, «직접 계약 업체 없음» 상품은 오름·내림 어느 쪽이든 맨 뒤.
 * 세모가 정렬해 준 쪽도 발주기관이면 이것으로 다시 세운다(그 쪽 안에서만 — 쪽을 넘는 순서는 세모 몫).
 */
export function comparePriceForViewer(a: Product, b: Product, order: 'price_asc' | 'price_desc'): number {
  const unavailable = Number(a.directUnavailable === true) - Number(b.directUnavailable === true)
  if (unavailable !== 0) return unavailable
  const diff = productCustomerPrice(a) - productCustomerPrice(b)
  return order === 'price_asc' ? diff : -diff
}

/** 가격순이면 `comparePriceForViewer` 로 다시 세운 사본, 아니면 그대로. */
export function sortByViewerPrice<P extends Product>(products: readonly P[], sort: string | null | undefined): P[] {
  if (sort !== 'price_asc' && sort !== 'price_desc') return [...products]
  return [...products].sort((a, b) => comparePriceForViewer(a, b, sort))
}

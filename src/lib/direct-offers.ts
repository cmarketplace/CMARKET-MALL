import type { CatalogOffer, Product } from '@/components/Shop/product.data'

/**
 * 발주기관이 고를 수 있는 업체 — **직접 계약을 받는 업체**만(대표 2026-12-21, 수노 전달). 순수 함수만 둔다.
 *
 * 발주기관은 공급사와 직접 계약만 한다(2026-12-16). 직접 구매를 받지 않는 업체(`directPurchase: false` — 예: «안전결제만»
 * 이던 업체, «링크로 사기» 상품)는 발주기관의 장바구니 조합(최저가 조합·업체 최소화)에 들어가지 않고, 상세·장바구니에는
 * «직접 계약을 받지 않는 업체» 로 보이기만 한다. 결제 화면의 막음(`CheckoutView` directBlockers)은 마지막 울타리로 남는다.
 *
 * 쓰는 자리는 셋뿐이다 — 장바구니 조합에 넣기 전(`useCartCombination`), 견적서(`/api/shop/quotes`), 상세 구매 칸.
 * 조합 계산(`cart-combination.ts`) 자체는 손대지 않는다: 걸러진 상품을 받을 뿐이다.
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

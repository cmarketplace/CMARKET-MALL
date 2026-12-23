import type { CatalogOffer, PriceTier, Product } from '@/components/Shop/product.data'
import { bestOffer, grossUnitPriceAt, taxCategoryAt, unitPriceAt } from '@/lib/offer-pricing'
import type { ViewerTier } from '@/lib/shop-auth'

/* ── 뷰어 등급별 가림 ─────────────────────────────────────────────── */

/**
 * 손님 등급에 맞게 상품을 접는다. **서버에서만** 한다 — 클라이언트에서 감추면 응답에 실려
 * 소스보기로 보인다.
 *
 *   FULL        그대로.
 *   RESTRICTED  공급사 고객. 오퍼 여러 개를 «몰 판매가» 익명 오퍼 **하나**로 접는다 —
 *               단가는 수량마다 전 업체 최저(세모 자동매칭이 잡을 값과 같다), 업체 실명·
 *               신뢰·리드타임·추이는 비우고, 낙찰가 기준선·등급도 없앤다. 직접 구매 불가.
 *               «N곳» 도 1 로 — 경쟁이 몇이나 붙었는지도 정보다.
 *
 * 비로그인은 이 함수까지 오지 않는다(`proxy.ts` 가 막는다). 혹시 오면 RESTRICTED 로 본다.
 */
export function maskForViewer(product: Product, tier: ViewerTier | null | undefined): Product {
  if (tier === 'FULL') return { ...product, namesMasked: false }

  const offers = product.offers ?? []
  const collapsed = offers.length > 0 ? [collapseOffers(offers)] : undefined

  return {
    ...product,
    ...(collapsed ? { offers: collapsed } : {}),
    offerCount: 1,
    maxPrice: null,
    benchmark: null,
    // «직접 계약을 받는 업체» 로 본 값들도 지운다 — 몇 곳이 받는지·그중 최저·최고가는 `offerCount`·`maxPrice` 와
    // 같은 경쟁 정보다. 예전엔 `...product` 로 그대로 실려 나갔다(2026-12-22 점검). 이 칸을 읽는 곳은 발주기관용
    // `forDirectViewer` 뿐이고 공급사 계정은 직접 구매 자체가 없어, 지워도 화면은 그대로다.
    directOfferCount: null,
    directPrice: null,
    directGrossPrice: null,
    directMaxPrice: null,
    directUnavailable: false,
    namesMasked: true,
  }
}

export function maskProducts(products: Product[], tier: ViewerTier | null | undefined): Product[] {
  return products.map(product => maskForViewer(product, tier))
}

/** 한 수량 지점에서 이긴 오퍼가 내는 값 — 공급가·포함가·과세 구분은 **같은 오퍼**에서 나온다 */
interface PointValue {
  price: number
  grossPrice: number | null
  taxCategory: CatalogOffer['taxCategory'] | null
}

function pointValue(offers: readonly CatalogOffer[], quantity: number): PointValue {
  // 이긴 오퍼 = `bestOffer`(공급가 오름차순, 같으면 세모 순위) — 세모 자동매칭(`storefront_catalog`: price asc,
  // offering_id)과 같은 순서다. 공급가는 A업체, 포함가는 B업체처럼 섞지 않는다.
  const winner = bestOffer(offers, quantity) ?? offers[0]
  return {
    price: unitPriceAt(winner, quantity),
    grossPrice: grossUnitPriceAt(winner, quantity),
    taxCategory: taxCategoryAt(winner, quantity),
  }
}

/**
 * 오퍼 여러 개 → «수량별 전 업체 최저» 익명 오퍼 하나.
 *
 * 수량 1 과 모든 구간 문턱에서 이긴 오퍼를 찾아, 그 오퍼의 **공급가·포함가(`grossPrice`)·과세 구분**을 함께 싣는다.
 * 2026-12-17 전에는 공급가만 옮기고 포함가·과세 구분을 버려, 공급사 계정 장바구니만 포함가 줄을 별도가로
 * 계산해 세모 주문서와 1원 단위로 어긋났다(4줄 장바구니에서 24원).
 *
 * 구간은 공급가가 내려갈 때, 그리고 **공급가가 같아도 이긴 오퍼가 바뀌어 포함가나 과세 구분이 달라질 때** 넣는다.
 * 같은 공급가 구간을 빼 버리면 그 구간에서 세모가 잡을 업체의 포함가 대신 앞 업체의 포함가로 계산된다.
 *
 * 과세 구분이 업체마다 다르고 구간마다 이긴 업체가 다르면, 구간마다 그 구간을 이긴 업체의 과세 구분을 싣는다
 * (`PriceTier.taxCategory`, `taxCategoryAt`). 오퍼 자체의 과세 구분은 수량 1 을 이긴 업체의 것이다.
 *
 * 새로 실리는 것은 금액과 과세 구분뿐이다 — 업체 실명·신뢰·리드타임·추이·배송비는 지금처럼 비운다.
 */
function collapseOffers(offers: CatalogOffer[]): CatalogOffer {
  const best = bestOffer(offers, 1) ?? offers[0]
  const thresholds = [...new Set(offers.flatMap(offer => offer.tiers.map(tier => tier.minQuantity)))]
    .filter(min => min > 1)
    .sort((a, b) => a - b)

  const base = pointValue(offers, 1)
  const tiers: PriceTier[] = []
  let last = base
  for (const min of thresholds) {
    const point = pointValue(offers, min)
    const cheaper = point.price < last.price
    const sameButSwitched =
      point.price === last.price && (point.grossPrice !== last.grossPrice || point.taxCategory !== last.taxCategory)
    if (cheaper || sameButSwitched) {
      tiers.push({ minQuantity: min, price: point.price, grossPrice: point.grossPrice, taxCategory: point.taxCategory })
      last = point
    }
  }

  return {
    offerId: best.offerId,
    price: base.price,
    grossPrice: base.grossPrice,
    taxCategory: base.taxCategory,
    priceRank: 1,
    supplierId: null,
    supplierName: null,
    leadDays: null,
    minQuantity: null,
    tiers,
    trend: [],
    trustScore: null,
    trustPercentile: null,
    // 안내에는 업체를 알 수 있는 값이 없다 — 가려진 손님에게도 보인다
    buyerNotice: best.buyerNotice ?? null,
    recentAwards: null,
    directPurchase: false,
    // 진짜 업체를 숨기면 업체 단위 배송비도 계산할 수 없다 — 확정 시 세모가 잡는다.
    shippingFee: null,
    freeShippingOver: null,
    shippingPolicyId: null,
    shippingPolicyType: null,
    shippingPerQuantity: null,
    returnFee: null,
    returnFeeFreeShipping: null,
    shippingFeeGross: null,
    returnFeeGross: null,
    returnFeeFreeShippingGross: null,
    // «링크로 바로 사기» 오퍼만 있는 상품은 수량별 단가 근거를 그대로 둔다(판매자 실명은 근거에 없다).
    ...(offers.length === 1 && offers[0].link ? { link: offers[0].link } : {}),
  }
}

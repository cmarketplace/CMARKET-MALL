import type { CatalogOffer, MarketBenchmark, Product } from '@/components/Shop/product.data'
import { acceptsQuantity, offerMinQuantity } from '@/lib/offer-facts'
import { quoteLinkPrice } from '@/config/link-errand'
import { customerPriceNote, customerUnitPrice, vatFromSupply } from '@/lib/cart-amounts'

/**
 * 공급사별 단가 계산 — **순수 함수만** 둔다(React·저장소·부수효과 없음).
 *
 * 상세의 가격 밴드, 대표 오퍼 선정, 장바구니 조합(`cart-combination.ts`), 주문 줄 단가가
 * 전부 여기만 쓴다. 화면마다 «수량에 따른 단가» 를 따로 계산하면 상세와 장바구니의
 * 1위 업체가 달라지는 날이 온다.
 */

/**
 * 수량 `quantity` 에서 이 오퍼의 단가. 구간이 없으면 기본 단가다.
 * «링크로 바로 사기» 오퍼는 심부름값이 줄당 한 번이라 수량으로 다시 계산한다(세모 주문 확정과 같은 식).
 */
export function unitPriceAt(offer: CatalogOffer, quantity: number): number {
  if (offer.link) {
    const quote = quoteLinkPrice({
      linkPrice: offer.link.linkPrice,
      shipping: offer.link.shipping,
      quantity: Math.max(1, Math.floor(quantity)),
      includeVat: offer.link.includeVat,
    })
    if (quote) return quote.unitPrice
  }
  let price = offer.price
  for (const tier of offer.tiers) {
    if (quantity >= tier.minQuantity && tier.price < price) price = tier.price
  }
  return price
}

/**
 * 수량 `quantity` 에서 이 오퍼의 **부가세 포함 단가**(세모 `grossPrice`). 모르면 null —
 * 그때 장바구니는 `unitPriceAt`(공급가액)으로 계산한다.
 *
 * `unitPriceAt` 이 고른 값과 같은 칸의 포함가만 돌려준다. 구간 단가가 적용됐는데 그 구간의 포함가가
 * 없으면 null 이다 — 기본 단가의 포함가를 섞으면 구간 할인 없이 청구된다.
 * 링크 상품은 심부름값을 수량으로 다시 나누는 값이라 포함가가 없다.
 */
export function grossUnitPriceAt(offer: CatalogOffer, quantity: number): number | null {
  if (offer.link) return null
  const tier = appliedTier(offer, quantity)
  return tier ? (tier.grossPrice ?? null) : (offer.grossPrice ?? null)
}

/**
 * 수량 `quantity` 에서 적용되는 구간(없으면 null = 기본 단가). 공급가는 `unitPriceAt` 과 같은 값이다.
 *
 * 공급가가 같은 구간이 뒤에 또 있으면 **뒤 구간**을 고른다 — 공급사 계정용 익명 오퍼(`viewer-mask.ts`)는
 * 공급가가 같아도 이긴 업체가 바뀌면 포함가·과세 구분이 다른 구간을 싣는다. 세모 피드는 구간을 싣지 않으므로
 * (원천 없음) 일반 오퍼에는 영향이 없다.
 */
function appliedTier(offer: CatalogOffer, quantity: number): CatalogOffer['tiers'][number] | null {
  let price = offer.price
  let applied: CatalogOffer['tiers'][number] | null = null
  for (const tier of offer.tiers) {
    if (quantity >= tier.minQuantity && tier.price <= price) {
      price = tier.price
      applied = tier
    }
  }
  return applied
}

/**
 * 수량 `quantity` 에서의 과세 구분 — 적용된 구간이 과세 구분을 실었으면 그 값(익명 오퍼의 «그 구간을 이긴 업체»),
 * 아니면 오퍼의 값. 모르면 null.
 */
export function taxCategoryAt(offer: CatalogOffer, quantity: number): CatalogOffer['taxCategory'] | null {
  const tier = appliedTier(offer, quantity)
  if (tier && tier.taxCategory !== undefined) return tier.taxCategory ?? null
  return offer.taxCategory ?? null
}

/**
 * 이 오퍼(없으면 상품)가 면세·영세인가. 값이 없으면 과세 — 세모 주문 계산과 같다.
 * 수량을 주면 그 수량에서 적용되는 구간의 과세 구분을 본다(`taxCategoryAt`).
 */
export function isTaxFree(offer: CatalogOffer, product?: Pick<Product, 'taxCategory'>, quantity?: number): boolean {
  const category =
    (quantity === undefined ? (offer.taxCategory ?? null) : taxCategoryAt(offer, quantity)) ?? product?.taxCategory ?? null
  return category === 'EXEMPT' || category === 'ZERO_RATED'
}

/* ── 고객에게 보이는 단가(부가세 포함) ─────────────────────────────── */

/**
 * 수량 `quantity` 에서 이 오퍼의 **고객 단가(부가세 포함)**. 목록·상세·공급사 카드·가격 막대·장바구니·
 * 견적서가 모두 이 값을 찍는다(대표 2026-12-16 «고객에게는 포함가로»).
 *
 * 순위·장바구니 조합·주문은 그대로 공급가액(`unitPriceAt`)으로 돈다 — 보이는 값만 바꾼다.
 * 링크 상품은 업체 가격이 이미 포함가면(`includeVat`) 그대로, 아니면 공급가액에 부가세를 더한다.
 */
export function customerUnitPriceAt(
  offer: CatalogOffer,
  quantity: number,
  product?: Pick<Product, 'taxCategory'>,
): number {
  const unitPrice = unitPriceAt(offer, quantity)
  const taxFree = isTaxFree(offer, product, quantity)
  // 면세 판단은 장바구니 합계(`cart-combination` → `calculateCartAmounts`)와 같은 `isTaxFree`(수량 포함) 하나다 —
  // 링크 상품이라도 면세면 부가세를 더하지 않는다(단가와 합계가 갈리지 않게).
  if (offer.link) return offer.link.includeVat || taxFree ? unitPrice : unitPrice + vatFromSupply(unitPrice)
  return customerUnitPrice({ unitPrice, unitGrossPrice: grossUnitPriceAt(offer, quantity), taxFree })
}

/**
 * «최저 대비 +N원» 의 N. 0 이하면 null(= 최저 단가). 공급가가 같아도 포함가 업체는 1원 쌀 수 있어
 * (6,000 vs 5,455 × 1.1 = 6,001) 고른 업체가 자동 선정보다 싸게 나올 수 있다 — «+-1원» 을 내지 않는다.
 */
export function extraOverLowest(unitPrice: number, lowestPrice: number): number | null {
  const extra = unitPrice - lowestPrice
  return extra > 0 ? extra : null
}

/** 구간 단가 한 칸의 고객 단가 — «10개부터 N원» 표시용 */
export function customerTierPrice(
  offer: CatalogOffer,
  tier: CatalogOffer['tiers'][number],
  product?: Pick<Product, 'taxCategory'>,
): number {
  return customerUnitPrice({
    unitPrice: tier.price,
    unitGrossPrice: tier.grossPrice,
    taxFree: isTaxFree(offer, product, tier.minQuantity),
  })
}

/** 목록 상품의 대표 단가(최저가 오퍼)를 고객 단가로 */
export function productCustomerPrice(product: Pick<Product, 'basePrice' | 'grossPrice' | 'taxCategory'>): number {
  return customerUnitPrice({
    unitPrice: product.basePrice,
    unitGrossPrice: product.grossPrice,
    taxFree: product.taxCategory === 'EXEMPT' || product.taxCategory === 'ZERO_RATED',
  })
}

/** 목록 상품의 가장 비싼 오퍼(`maxPrice`, 공급가액)를 고객 단가 축으로 — 포함가를 모르므로 ×1.1 */
export function productCustomerMaxPrice(product: Pick<Product, 'maxPrice' | 'taxCategory'>): number | null {
  if (product.maxPrice === null || product.maxPrice === undefined) return null
  return customerUnitPrice({
    unitPrice: product.maxPrice,
    taxFree: product.taxCategory === 'EXEMPT' || product.taxCategory === 'ZERO_RATED',
  })
}

/** 상품의 단가 옆 말(«부가세 포함» · «면세») */
export function productPriceNote(product: Pick<Product, 'taxCategory'>): '부가세 포함' | '면세' {
  return customerPriceNote(product.taxCategory === 'EXEMPT' || product.taxCategory === 'ZERO_RATED')
}

/**
 * 낙찰가 중앙값을 고객 단가 축(부가세 포함)으로. 세모 `benchmark.medianPrice` 는 **공급가액 단가**라
 * 포함가 옆에 그대로 두면 10% 싸 보여 등급·«N원 저렴» 이 틀어진다. 면세 상품은 그대로.
 */
export function customerMedianPrice(
  benchmark: MarketBenchmark,
  product?: Pick<Product, 'taxCategory'>,
): number {
  return customerUnitPrice({
    unitPrice: benchmark.medianPrice,
    taxFree: product?.taxCategory === 'EXEMPT' || product?.taxCategory === 'ZERO_RATED',
  })
}

/**
 * 수량 기준으로 싼 순서. 동점은 세모가 준 `priceRank` 로 가른다 —
 * 세모 자동매칭(`storefront_catalog` 뷰: price asc, offering_id)과 같은 결정 규칙이라
 * 몰이 «이 업체» 라고 보여 준 것과 세모가 실제로 잡는 업체가 어긋나지 않는다.
 */
export function rankOffers(offers: readonly CatalogOffer[], quantity: number): CatalogOffer[] {
  return [...offers].sort((a, b) => {
    const diff = unitPriceAt(a, quantity) - unitPriceAt(b, quantity)
    return diff !== 0 ? diff : a.priceRank - b.priceRank
  })
}

/**
 * 수량 `quantity` 에서 주문을 받는 업체 — 그 수량을 받을 수 있는(공급사 최소 주문 수량 이상) 오퍼 중 가장 싼 곳.
 * 받을 수 있는 곳이 없으면(모든 업체의 최소 수량보다 적다) 가장 싼 곳을 돌려준다 — 화면은 수량을 그 아래로
 * 내리지 못하게 막고(`orderMinimum`) 장바구니는 «N개로 맞추기» 를 띄운다. 최소 수량이 없는 오퍼는 1개부터 받는다.
 */
export function bestOffer(offers: readonly CatalogOffer[], quantity: number): CatalogOffer | null {
  const ranked = rankOffers(offers, quantity)
  return ranked.find(offer => acceptsQuantity(offer, quantity)) ?? ranked[0] ?? null
}

export function findOffer(
  offers: readonly CatalogOffer[],
  offerId: string | null | undefined,
): CatalogOffer | null {
  if (!offerId) return null
  return offers.find(offer => offer.offerId === offerId) ?? null
}

/**
 * 상품의 «쓸 수 있는 오퍼».
 *
 * 목록에서 온 상품은 오퍼가 비어 있다(피드 호출을 아끼려고). 그때는 표시가(최저가)
 * 하나를 익명 오퍼로 세워 장바구니·주문이 같은 코드 경로로 돈다.
 */
export function effectiveOffers(product: Product): CatalogOffer[] {
  if (product.offers && product.offers.length > 0) return product.offers
  return [
    {
      offerId: `base:${product.id}`,
      price: product.basePrice,
      grossPrice: product.grossPrice ?? null,
      taxCategory: product.taxCategory ?? null,
      priceRank: 1,
      supplierId: null,
      supplierName: null,
      leadDays: null,
      minQuantity: null,
      tiers: [],
      trend: [],
      trustScore: null,
      trustPercentile: null,
      recentAwards: null,
      directPurchase: true,
      shippingFee: null,
      freeShippingOver: null,
    },
  ]
}

/** 장바구니 조합에서 «같은 업체» 를 묶는 키. 익명 오퍼는 서로 묶이지 않는다. */
export function supplierKey(offer: CatalogOffer): string {
  return offer.supplierId ?? `offer:${offer.offerId}`
}

/** 화면에 걸 공급사 이름. 실명이 없으면 세모 순위로 «공급처 N». */
export function supplierLabel(offer: CatalogOffer): string {
  return offer.supplierName ?? `공급처 ${offer.priceRank}`
}

/* ── 시장 기준값 대비 등급 ───────────────────────────────────────── */

export type PriceGrade = 'A' | 'B' | 'C'

/**
 * 몰 단가가 최근 낙찰가 중앙값 대비 어디쯤인가.
 *
 *   A: 중앙값보다 5% 넘게 싸다 / B: ±(−5%~+2%) / C: 2% 넘게 비싸다
 *
 * 문턱은 세모 가격밴드 등급과 맞춘 값이다. 기준값이 없으면 등급도 없다 — 지어내지 않는다.
 */
export function priceGrade(unitPrice: number, benchmark: MarketBenchmark | null | undefined): PriceGrade | null {
  if (!benchmark || benchmark.medianPrice <= 0) return null
  const ratio = unitPrice / benchmark.medianPrice
  if (ratio < 0.95) return 'A'
  if (ratio < 1.02) return 'B'
  return 'C'
}

/**
 * 배지에 적는 말. C(낙찰가보다 비쌈)에는 문구가 없다 — 몰이 제 상품에 «비싸다» 고 써 붙이지 않는다.
 * 비쌀 때는 말하지 않고, 싸거나 비슷할 때만 알린다(2026-12-16 대표 «없어도 되지 않을까»). 값의 위치는 상세의 가격 밴드가 보여 준다.
 */
export const GRADE_COPY: Record<Exclude<PriceGrade, 'C'>, { short: string; long: string }> = {
  A: { short: '낙찰가보다 싸다', long: '최근 낙찰가 중앙값보다 5% 이상 저렴한 가격입니다' },
  B: { short: '낙찰가 수준', long: '최근 낙찰가 중앙값과 비슷한 수준입니다' },
}

/** 밴드의 양 끝(고객 단가 축 — 부가세 포함). 기준선까지 담고, 점이 끝에 붙지 않게 여유를 둔다. */
export function bandRange(
  offers: readonly CatalogOffer[],
  quantity: number,
  benchmark: MarketBenchmark | null | undefined,
  product?: Pick<Product, 'taxCategory'>,
): { min: number; max: number } {
  const prices = offers.map(offer => customerUnitPriceAt(offer, quantity, product))
  if (benchmark) prices.push(customerMedianPrice(benchmark, product))
  const lo = Math.min(...prices)
  const hi = Math.max(...prices)
  const pad = Math.max((hi - lo) * 0.12, Math.round(lo * 0.015), 1)
  return { min: lo - pad, max: hi + pad }
}

/** 0~100 위치. 밴드 밖 값은 끝에 붙인다. */
export function bandPosition(value: number, range: { min: number; max: number }): number {
  if (range.max <= range.min) return 50
  const ratio = (value - range.min) / (range.max - range.min)
  return Math.min(100, Math.max(0, ratio * 100))
}

/**
 * «N개부터 1위 업체가 바뀝니다» / «N개부터 단가가 더 내려갑니다».
 *
 * 구간 단가 때문에 수량이 늘면 1위가 뒤집힌다. 손님이 슬라이더를 움직이기 전에
 * 그 문턱을 미리 알려 준다. 문턱은 모든 오퍼의 `tiers.minQuantity`·최소 주문 수량 중 지금 수량보다 큰 것.
 */
export function nextThresholdHint(offers: readonly CatalogOffer[], quantity: number): string | null {
  const current = bestOffer(offers, quantity)
  if (!current) return null

  // 구간 단가가 시작되는 수량과, 업체가 주문을 받기 시작하는 수량(최소 주문 수량) 둘 다 1위를 바꿀 수 있다.
  const thresholds = [
    ...new Set(offers.flatMap(offer => [...offer.tiers.map(tier => tier.minQuantity), offerMinQuantity(offer)])),
  ]
    .filter(min => min > quantity)
    .sort((a, b) => a - b)

  for (const threshold of thresholds) {
    const next = bestOffer(offers, threshold)
    if (!next) continue
    if (next.offerId !== current.offerId) return `${threshold}개부터 1위 업체가 바뀝니다`
    if (unitPriceAt(next, threshold) < unitPriceAt(current, quantity)) {
      return `${threshold}개부터 단가가 더 내려갑니다`
    }
  }
  return null
}

/** 6개월 추이의 방향. 화면 문구 «인하 추세 / 유지 / 인상 추세» 의 근거. */
export function trendDirection(trend: readonly number[]): 'down' | 'flat' | 'up' | null {
  if (trend.length < 2) return null
  const first = trend[0]
  const last = trend[trend.length - 1]
  if (first <= 0) return null
  const change = (last - first) / first
  if (change <= -0.02) return 'down'
  if (change >= 0.02) return 'up'
  return 'flat'
}

import type { CatalogOffer, Product } from '@/components/Shop/product.data'
import { upcomingSeasons, type SeasonEvent } from '@/config/seasons'
import { stubCategories, stubPage, stubProduct } from '@/lib/catalog-stub'
import { mapLimit } from '@/lib/map-limit'
import { isSemoConfigured } from '@/lib/semo-api'
import * as semo from '@/lib/semo-feed'

export { SemoFeedError } from '@/lib/semo-feed'
export type {
  StorefrontCategoryGroup,
  StorefrontPage,
  StorefrontQuery,
  StorefrontSort,
} from '@/lib/semo-feed'

/**
 * 카탈로그 — 화면이 상품을 받는 **유일한 창구**. 서버 전용.
 *
 * `orders.ts` 와 같은 이음새다: 세모 키가 있으면 세모 피드(`semo-feed.ts`)가 정본이고,
 * 없으면 예시 카탈로그(`catalog-stub.ts`)가 자리를 지킨다. 화면은 어느 쪽인지 모른다 —
 * 다만 스텁일 때 «예시 데이터» 표식을 달 수 있게 `isStubCatalog()` 만 내준다.
 *
 * `SHOP_DEMO_CATALOG=1` 이면 키가 있어도 스텁을 쓴다 — 세모 `c-point` 스토어프론트에
 * 승인 품목이 0건인 동안 화면을 채워 보는 용도다. **운영 환경변수에는 넣지 않는다.**
 */
export function isStubCatalog(): boolean {
  return !isSemoConfigured() || process.env.SHOP_DEMO_CATALOG === '1'
}

export async function fetchStorefrontCategories() {
  if (isStubCatalog()) return stubCategories()
  return semo.fetchStorefrontCategories()
}

export async function fetchStorefrontPage(query: semo.StorefrontQuery = {}) {
  if (isStubCatalog()) return stubPage(query)
  return semo.fetchStorefrontPage(query)
}

/** 기관 맞춤 선반. 예시 카탈로그에는 기관 이력이 없어 빈 배열 */
export async function fetchBuyerShelves(memberId: string) {
  if (isStubCatalog()) return []
  return semo.fetchBuyerShelves(memberId)
}

/** 법적 구매 칩. 예시 카탈로그에는 제도가 없어 탭을 감춘다(null) */
export async function fetchMandatoryPrograms() {
  if (isStubCatalog()) return null
  return semo.fetchMandatoryPrograms()
}

/** 상품 한 건, 오퍼 없이. 목록·추천용. */
export async function fetchStorefrontProduct(itemId: string): Promise<Product | null> {
  if (isStubCatalog()) return stubProduct(itemId, false)
  return semo.fetchStorefrontProduct(itemId)
}

/**
 * 상품 한 건 + 공급사별 값.
 *
 * 상세와 장바구니가 쓴다. 세모 모드에서는 상품·오퍼 두 번을 부른다 — **함께** 부른다(오퍼는 품목 id 만 있으면
 * 되므로 상품을 기다릴 까닭이 없다. 예전에는 차례로 불러 한 건에 세모 두 번 만큼 기다렸다). 없는 상품이면 오퍼
 * 호출 한 번이 헛걸음이 되지만, 있는 상품이 거의 전부라 기다리는 시간을 줄이는 편이 낫다.
 */
export async function fetchProductWithOffers(itemId: string): Promise<Product | null> {
  if (isStubCatalog()) return stubProduct(itemId, true)
  return withOffers(semo.fetchStorefrontProduct(itemId), semo.fetchItemOffers(itemId))
}

async function withOffers(
  product: Promise<Product | null>,
  offers: Promise<CatalogOffer[]>,
): Promise<Product | null> {
  const [found, list] = await Promise.all([product, offers])
  if (!found) return null
  return { ...found, offers: list, offerCount: Math.max(found.offerCount, list.length) }
}

/**
 * 상세 한 장의 피드 호출 — 상품·판매처는 함께, 같은 분류 추천은 **상품이 오는 대로** 곁에서 시작한다
 * (판매처·링크 근거·배지를 기다리지 않는다). 예전 상세는 상품 → 판매처 → … → 추천을 차례로 기다렸다.
 *
 * 추천은 곁들이는 칸이라 따로 기다린다 — 못 받아도 상세는 떠야 하고, 그 처리는 화면 몫이다. 화면이 추천을
 * 기다리기 전에 끝나도(404·피드 장애) «처리 안 된 거부» 로 남지 않게 빈 catch 를 하나 달아 둔다.
 */
export function fetchProductDetail(itemId: string): {
  product: Promise<Product | null>
  related: Promise<Product[]>
} {
  if (isStubCatalog()) {
    const product = Promise.resolve(stubProduct(itemId, true))
    const related = product.then(found => (found ? fetchRelatedProducts(found.categoryId) : []))
    related.catch(() => {})
    return { product, related }
  }

  const bare = semo.fetchStorefrontProduct(itemId)
  const product = withOffers(bare, semo.fetchItemOffers(itemId))
  const related = bare.then(found => (found ? fetchRelatedProducts(found.categoryId) : []))
  related.catch(() => {})
  return { product, related }
}

/** 한 번에 새로 읽는 품목 수 상한 — 주문·견적이 받는 줄 수(200)와 같다. 예전 60 은 장바구니 61번째 줄부터를 지웠다 */
export const PRODUCT_LOOKUP_LIMIT = 200

/** 품목 단건 조회를 동시에 몇 개까지 — 한 품목이 상품·판매처 두 번이라 세모에는 이 두 배가 한꺼번에 간다 */
const LOOKUP_CONCURRENCY = 10

/**
 * 품목 id 목록 → 오퍼까지 붙은 상품 + **피드가 «없다» 고 답한 id**(장바구니·견적·찜용).
 *
 * 세모에 id 목록 필터가 없어 단건을 나눠 부른다. 장바구니는 원래 몇 줄 수준이라 이 편이 목록 전체를 받는 것보다
 * 훨씬 싸다. 상한(200)을 두어 폭주를 막고, 한꺼번에 10품목씩만 부른다(세모에 한 번에 얹는 짐).
 *
 * `missing` 은 조회해서 «없음»(404)이 확인된 id 뿐이다. 상한 밖이라 묻지 않은 id 는 어디에도 없다 — 장바구니는
 * `missing` 에 든 줄만 내린다(`cart.ts` `syncPrices`). 조회가 하나라도 실패하면(피드 장애) 통째로 던진다 —
 * 반쪽 결과로 «없는 품목» 을 가리면 일시 장애에 줄이 사라진다.
 */
export async function lookupProductsByIds(ids: string[]): Promise<{ items: Product[]; missing: string[] }> {
  const unique = [...new Set(ids)].filter(Boolean).slice(0, PRODUCT_LOOKUP_LIMIT)
  const results = await mapLimit(unique, LOOKUP_CONCURRENCY, id => fetchProductWithOffers(id))
  return {
    items: results.filter((item): item is Product => Boolean(item)),
    missing: unique.filter((_, index) => !results[index]),
  }
}

/** `lookupProductsByIds` 의 상품만(견적·예산·찜·재구매순) */
export async function fetchProductsByIds(ids: string[]): Promise<Product[]> {
  return (await lookupProductsByIds(ids)).items
}

export async function fetchRelatedProducts(categoryId: string | null | undefined, limit = 12) {
  if (isStubCatalog()) return stubPage({ categoryId: categoryId ?? undefined, limit }).items
  return semo.fetchRelatedProducts(categoryId, limit)
}

/* ── 뷰어 등급별 가림 ─────────────────────────────────────────────── */

// 순수 함수라 `viewer-mask.ts` 에 둔다(시험이 세모 연결 없이 읽는다). 부르는 곳은 그대로 여기서 꺼낸다.
export { maskForViewer, maskProducts } from '@/lib/viewer-mask'

/* ── 메인 큐레이션 ────────────────────────────────────────────────── */

export interface SeasonSection {
  event: SeasonEvent
  products: Product[]
}

export interface Curation {
  /** 히어로 자리의 시즌(가장 가까운 «featured»). 상품이 0건이면 null. */
  featuredSeason: SeasonSection | null
  /** 그 밖의 다가오는 시즌 — 칩으로만 보여 준다. */
  otherSeasons: SeasonEvent[]
  /** MD 픽. `mdRank` 가 있는 상품만, 없으면 추천순 앞부분. */
  mdPicks: Product[]
  /** 낙찰가 대비 저렴한 순. 기준값이 있는 상품만. */
  byBenchmark: Product[]
  /** 공공기관 주문 많은 순. `popularity` 가 있는 상품만 — 없으면 빈 배열이고 탭이 빠진다. */
  popular: Product[]
}

const CURATION_POOL = 40
const SHELF = 8

/**
 * 메인이 필요한 묶음을 한 번에.
 *
 * 세모에 «MD 픽» 같은 큐레이션 API 는 없다. 그래서 추천순 한 쪽(40건)을 받아 그 안에서
 * 세 축으로 나눈다 — 값이 없는 축은 빈 배열로 돌려주고 화면이 그 탭을 그리지 않는다.
 * 시즌 상품은 시즌 키워드로 검색한다(첫 키워드가 0건이면 다음 키워드).
 */
export async function fetchCuration(): Promise<Curation> {
  const seasons = upcomingSeasons()
  const featured = seasons.find(season => season.featured) ?? seasons[0] ?? null

  const [pool, seasonProducts] = await Promise.all([
    fetchStorefrontPage({ limit: CURATION_POOL }).then(page => page.items),
    featured ? searchSeason(featured) : Promise.resolve<Product[]>([]),
  ])

  const ranked = pool.filter(product => typeof product.mdRank === 'number')
  const mdPicks = (ranked.length > 0
    ? ranked.sort((a, b) => (a.mdRank ?? 0) - (b.mdRank ?? 0))
    : pool
  ).slice(0, SHELF)

  const byBenchmark = pool
    .filter(product => product.benchmark && product.benchmark.medianPrice > 0)
    .sort(
      (a, b) =>
        a.basePrice / a.benchmark!.medianPrice - b.basePrice / b.benchmark!.medianPrice,
    )
    .slice(0, SHELF)

  const popular = pool
    .filter(product => typeof product.popularity === 'number')
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, SHELF)

  return {
    featuredSeason:
      featured && seasonProducts.length > 0 ? { event: featured, products: seasonProducts } : null,
    otherSeasons: seasons.filter(season => season.key !== featured?.key),
    mdPicks,
    byBenchmark,
    popular,
  }
}

async function searchSeason(event: SeasonEvent): Promise<Product[]> {
  const found: Product[] = []
  for (const keyword of event.keywords) {
    const page = await fetchStorefrontPage({ q: keyword, limit: 6 })
    for (const product of page.items) {
      if (!found.some(item => item.id === product.id)) found.push(product)
    }
    if (found.length >= 3) break
  }
  return found.slice(0, 3)
}

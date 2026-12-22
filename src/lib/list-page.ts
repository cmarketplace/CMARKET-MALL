import { reactionsEnabled } from '@/config/reactions'
import {
  fetchProductsByIds,
  fetchStorefrontPage,
  maskForViewer,
  type StorefrontPage,
  type StorefrontQuery,
  type StorefrontSort,
} from '@/lib/catalog'
import { forViewer, sortByViewerPrice } from '@/lib/direct-offers'
import { attachSocialProof, reorderRanking } from '@/lib/reactions-server'
import type { ShopMember } from '@/lib/shop-member'

/**
 * 상품 목록 한 쪽 — 목록 API(`/api/shop/items`)와 목록 화면의 서버 첫 쪽(`app/shop/products/page.tsx`)이 **같은 길**로
 * 받는다. 화면은 서버가 그린 첫 쪽의 질의가 자기가 부를 질의와 같으면 다시 부르지 않으므로(`list-query.ts`), 두 곳의
 * 결과가 어긋나면 안 된다 — 그래서 질의 읽기·재구매순·보는 사람대로 접기를 여기 한 벌만 둔다. 서버 전용.
 */

const SORTS: StorefrontSort[] = ['recommended', 'price_asc', 'price_desc', 'name']

export type ListPageQuery = StorefrontQuery & {
  offset: number
  /** «기관 재구매순» — 반응 스위치가 켜졌을 때만 있는 정렬(꺼져 있으면 추천순으로 떨어진다) */
  reorder: boolean
}

/** 목록 API 질의(`URLSearchParams`) → 세모 목록 조건. 모르는 정렬은 추천순, 한 쪽은 120(최대 500) */
export function listQueryOf(params: URLSearchParams): ListPageQuery {
  const sortParam = params.get('sort') as StorefrontSort | null
  return {
    q: params.get('q') ?? undefined,
    categoryId: params.get('categoryId') ?? undefined,
    rootCategoryId: params.get('rootCategoryId') ?? undefined,
    // 법적 구매 — 제도 코드 하나 또는 any. 모르는 값은 세모가 무시한다
    program: params.get('program')?.trim() || undefined,
    sort: sortParam && SORTS.includes(sortParam) ? sortParam : undefined,
    limit: Math.min(Number(params.get('limit')) || 120, 500),
    offset: Math.max(Number(params.get('offset')) || 0, 0),
    reorder: params.get('sort') === 'reorder' && reactionsEnabled(),
  }
}

/** 세모에서 한 쪽(보는 사람과 무관한 부분) */
export async function fetchListPage(query: ListPageQuery): Promise<StorefrontPage> {
  return query.reorder ? reorderFirst(query) : fetchStorefrontPage(query)
}

/**
 * 보는 사람대로 — 등급대로 접고(실명·기준값), 발주기관은 직접 계약을 받는 업체의 값만 본다(대표 2026-12-22, `forViewer`).
 * 가격순은 세모가 정렬한 쪽을 발주기관 값으로 다시 세운다 — «직접 계약 업체 없음» 은 맨 뒤(그 쪽 안에서만, 쪽을 넘는 순서는
 * 세모 몫). 반응 스위치가 켜져 있으면 배지를 붙인다(꺼져 있으면 받은 그대로).
 */
export async function forListViewer(
  page: StorefrontPage,
  query: ListPageQuery,
  member: ShopMember | null,
): Promise<StorefrontPage> {
  const shown = page.items.map(item => forViewer(maskForViewer(item, member?.tier ?? null), member?.customerType))
  const ordered =
    !query.reorder && member?.customerType === 'INSTITUTION' ? sortByViewerPrice(shown, query.sort) : shown
  return { ...page, items: await attachSocialProof(ordered, member) }
}

/**
 * «기관 재구매순» — 사회적 증거가 있는 상품(실제 발주기관 재구매·구매 2곳 이상)을 앞에, 나머지는 추천순.
 *
 * 분류·검색이 걸려 있으면 그 쪽 안에서만 앞으로 당긴다(다른 분류 상품을 끼워 넣지 않는다).
 * «전체» 첫 쪽이면 순위 상품을 맨 앞에 싣고, 다음 쪽들에서는 이미 실은 것을 뺀다 — 합계는 그대로다.
 */
async function reorderFirst(query: ListPageQuery): Promise<StorefrontPage> {
  const [ranked, page] = await Promise.all([
    reorderRanking(),
    fetchStorefrontPage({ ...query, sort: undefined }),
  ])
  if (ranked.length === 0) return page

  const rank = new Map(ranked.map((id, index) => [id, index]))
  const filtered = Boolean(query.q || query.categoryId || query.rootCategoryId)
  if (filtered) {
    const front = page.items
      .filter(item => rank.has(item.id))
      .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
    return { items: [...front, ...page.items.filter(item => !rank.has(item.id))], total: page.total }
  }

  const rest = page.items.filter(item => !rank.has(item.id))
  if (query.offset > 0) return { items: rest, total: page.total }
  const rankedProducts = await fetchProductsByIds(ranked)
  return { items: [...rankedProducts, ...rest], total: page.total }
}

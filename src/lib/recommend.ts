import type { Product } from '@/components/Shop/product.data'

/**
 * 장바구니 아래 «추천 상품» 의 차례 — 담은 상품과 **같은 소분류 → 같은 대분류 → 나머지(추천순)**.
 *
 * 후보는 장바구니 화면이 이미 받아 둔 추천순 한 쪽이다(`app/shop/cart/page.tsx`). 이 함수는 새로 부르지
 * 않고 그 안에서 차례만 바꾼다 — 장바구니는 브라우저에 있어 서버가 «무엇을 담았는지» 모른 채 후보를 받기
 * 때문이다. 같은 점수끼리는 받은 차례(추천순)를 지킨다.
 *
 * 분류 값이 비어 있는 상품(세모가 아직 안 준 칸·예전에 담은 줄)은 «같은 분류» 로 치지 않는다.
 */

type Categorized = Pick<Product, 'id'> & Partial<Pick<Product, 'categoryId' | 'categoryGroup'>>

export interface RankedRecommendations<T> {
  items: T[]
  /** 앞쪽에 놓인 «같은 분류» 상품 수. 0 이면 예전처럼 추천순 그대로다 */
  related: number
}

const key = (value: string | null | undefined) => value?.trim() ?? ''

export function rankRecommendations<T extends Categorized>(
  candidates: T[],
  { relatedTo = [], excludeIds = [], limit = 12 }: { relatedTo?: Categorized[]; excludeIds?: string[]; limit?: number } = {},
): RankedRecommendations<T> {
  const leaves = new Set(relatedTo.map(item => key(item.categoryId)).filter(Boolean))
  const roots = new Set(relatedTo.map(item => key(item.categoryGroup)).filter(Boolean))
  const excluded = new Set([...excludeIds, ...relatedTo.map(item => item.id)])

  const score = (item: T) =>
    leaves.has(key(item.categoryId)) ? 2 : roots.has(key(item.categoryGroup)) ? 1 : 0

  const ranked = candidates
    .filter(item => !excluded.has(item.id))
    .map((item, index) => ({ item, index, score: score(item) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, Math.max(limit, 0))

  return {
    items: ranked.map(entry => entry.item),
    related: ranked.filter(entry => entry.score > 0).length,
  }
}

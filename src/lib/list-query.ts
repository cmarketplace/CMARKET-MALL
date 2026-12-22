/**
 * 상품 목록 조건 ↔ 주소(쿼리). 새로고침·뒤로가기·공유한 주소에서 같은 목록이 다시 열리게 한다(`Shop.tsx`).
 *
 * 이름은 짧게, 이미 쓰던 것은 그대로 둔다:
 *   q        검색어 — 랜딩·홈의 검색 링크가 이미 쓴다
 *   program  의무구매 제도 코드 또는 `any` — 메뉴 링크가 이미 쓴다
 *   cat      대분류 이름
 *   sub      소분류 이름
 *   sort     정렬(`price_asc`·`price_desc`·`name`·`reorder`). 추천순이면 싣지 않는다
 *   wish     `1` 이면 찜한 상품만
 *
 * 분류는 id 가 아니라 **이름**으로 싣는다 — 화면의 칩이 이름으로 움직이고, 주고받은 주소를 사람이 읽을 수
 * 있다. 이름이 바뀌었거나 없는 분류면 화면이 «전체» 로 연다(`Shop.tsx`).
 */

import { ANY_PROGRAM } from '@/lib/mandatory'
import type { StorefrontCategoryGroup } from '@/lib/semo-feed'

export interface ListQuery {
  q: string
  cat: string
  sub: string
  program: string
  /** 알려진 정렬만. 모르는 값·추천순은 빈 문자열 */
  sort: string
  wish: boolean
}

/** 주소에 싣는 정렬. 추천순은 기본값이라 싣지 않는다 */
export const LIST_SORTS = ['price_asc', 'price_desc', 'name', 'reorder'] as const

const KEYS = ['q', 'cat', 'sub', 'program', 'sort', 'wish'] as const

/** 검색어 상한 — 머리말 검색창(maxLength 100)과 같다. 주소가 끝없이 길어지지 않게 */
const MAX_TEXT = 100

function text(value: string | null): string {
  return (value ?? '').trim().slice(0, MAX_TEXT)
}

/** 주소(useSearchParams·URLSearchParams)에서 목록 조건을 읽는다. 없거나 모르는 값은 빈 값이다 */
export function readListQuery(params: { get(name: string): string | null }): ListQuery {
  const sort = text(params.get('sort'))
  return {
    q: text(params.get('q')),
    cat: text(params.get('cat')),
    sub: text(params.get('sub')),
    program: text(params.get('program')),
    sort: (LIST_SORTS as readonly string[]).includes(sort) ? sort : '',
    wish: params.get('wish') === '1',
  }
}

/**
 * 지금 주소의 쿼리(`location.search`)에서 목록 조건만 바꿔 끼운 쿼리. `''` 또는 `'?…'` 를 돌려준다.
 *
 * 빈 값은 싣지 않는다. 목록 조건이 아닌 키(광고 추적 등)는 그대로 둔다. 키 순서는 늘 같아서,
 * 같은 조건이면 같은 문자열이 나온다 — 쓰기 전에 지금 주소와 견줘 쓸데없이 고쳐 쓰지 않는다.
 */
export function withListQuery(search: string, query: ListQuery): string {
  const params = new URLSearchParams(search)
  for (const key of KEYS) params.delete(key)

  const next = new URLSearchParams()
  if (query.q.trim()) next.set('q', query.q.trim().slice(0, MAX_TEXT))
  if (query.program) next.set('program', query.program)
  if (query.cat) next.set('cat', query.cat)
  if (query.cat && query.sub) next.set('sub', query.sub)
  if ((LIST_SORTS as readonly string[]).includes(query.sort)) next.set('sort', query.sort)
  if (query.wish) next.set('wish', '1')
  for (const [key, value] of params) next.append(key, value)

  const out = next.toString()
  return out ? `?${out}` : ''
}

/* ── 주소 조건 → 화면 칸 → 목록 API 질의 ───────────────────────────────────────────── */
// 화면(`Shop.tsx`)과 서버 첫 쪽(`app/shop/products/page.tsx`)이 같은 함수를 쓴다 — 서버가 주소의 조건으로 첫 쪽을 그리고,
// 화면은 자기가 부를 질의가 서버가 그린 질의와 같으면 다시 부르지 않는다(`listPageQuery` 문자열로 견준다).

/** 대분류 «전체» 칸 */
export const LIST_ALL = '전체'
/** 이름이 빈 세모 대분류 */
export const LIST_OTHER = '기타'
/** 대분류 «의무구매» 칸 — 세모 분류가 아니라 의무구매 제도로 거른다(메뉴·요청 탭과 같은 이름) */
export const LIST_MANDATORY = '의무구매'
/** 목록 한 쪽 크기 */
export const LIST_PAGE_SIZE = 120

/** 칸을 고르는 데 필요한 것 — 세모 분류 색인 · 상품이 있는 제도 칩 · 반응 스위치(«기관 재구매순» 정렬) */
export interface ListIndex {
  groups: readonly StorefrontCategoryGroup[]
  programChips: readonly { code: string; label: string }[]
  reactionsEnabled: boolean
}

/** 화면이 고른 칸과 정렬. `sort` 가 빈 문자열이면 추천순 */
export interface ListSelection {
  root: string
  leaf: string
  sort: string
}

/** 대분류 이름 — 이름이 비면 «기타» */
export function rootNameOf(group: StorefrontCategoryGroup): string {
  return group.rootCategoryName?.trim() || LIST_OTHER
}

/**
 * 주소 조건 → 화면 칸(대분류·소분류)과 정렬.
 *
 * 메뉴의 `?program=` 이 있으면(상품이 있는 제도가 하나라도 있을 때) 의무구매 칸이 먼저다 — 모르는 제도 코드면 그 칸의 «전체».
 * 분류는 이름이다. 지금 세모 분류에 없는 이름(바뀌었거나 잘못 적힌 주소)이면 «전체» 로 연다. «기관 재구매순» 은 반응
 * 스위치가 켜졌을 때만 있다 — 꺼진 몰에서 그 주소로 열면 추천순이다.
 */
export function listSelection(query: ListQuery, index: ListIndex): ListSelection {
  const sort = query.sort && (query.sort !== 'reorder' || index.reactionsEnabled) ? query.sort : ''
  if (index.programChips.length > 0 && query.program) {
    const chip = index.programChips.find(item => item.code === query.program)
    return { root: LIST_MANDATORY, leaf: chip?.label ?? LIST_ALL, sort }
  }
  const group = index.groups.find(item => rootNameOf(item) === query.cat)
  if (!group) return { root: LIST_ALL, leaf: LIST_ALL, sort }
  const hasLeaf = group.children.some(child => child.categoryName?.trim() === query.sub)
  return { root: query.cat, leaf: hasLeaf ? query.sub : LIST_ALL, sort }
}

/**
 * 화면 칸 → 목록 API(`/api/shop/items`) 질의 문자열. 키 순서가 늘 같아서 같은 조건이면 같은 문자열이다.
 * 찜만 보기(id 목록)는 여기서 다루지 않는다 — 조건이 통째로 다르다.
 *
 * 소분류가 정해졌으면 그것이 가장 좁은 축이다. 아니면 대분류로 거른다. 의무구매 칸은 고른 제도(안 골랐으면 «하나라도 해당»).
 */
export function listPageQuery(
  state: { q: string; root: string; leaf: string; sort: string },
  index: Pick<ListIndex, 'groups' | 'programChips'>,
  offset: number,
  limit: number = LIST_PAGE_SIZE,
): string {
  const params = new URLSearchParams()
  if (state.q.trim()) params.set('q', state.q.trim())
  if (state.sort && state.sort !== 'recommended') params.set('sort', state.sort)

  const group = index.groups.find(item => rootNameOf(item) === state.root)
  const leaf =
    state.root !== LIST_ALL && state.leaf !== LIST_ALL
      ? group?.children.find(child => (child.categoryName?.trim() || '') === state.leaf)
      : undefined

  if (state.root === LIST_MANDATORY) {
    params.set('program', index.programChips.find(chip => chip.label === state.leaf)?.code ?? ANY_PROGRAM)
  } else if (leaf?.categoryId) params.set('categoryId', leaf.categoryId)
  else if (group?.rootCategoryId) params.set('rootCategoryId', group.rootCategoryId)

  params.set('limit', String(limit))
  params.set('offset', String(offset))
  return params.toString()
}

/**
 * 서버가 첫 쪽을 그릴 질의 — 주소를 화면과 같은 규칙으로 읽는다. 찜만 보기면 null(id 는 브라우저에만 있다 — 화면이 부른다).
 */
export function firstPageQuery(query: ListQuery, index: ListIndex): string | null {
  if (query.wish) return null
  const selection = listSelection(query, index)
  return listPageQuery({ q: query.q, ...selection }, index, 0)
}

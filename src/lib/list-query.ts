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

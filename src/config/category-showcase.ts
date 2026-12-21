/**
 * 홈의 카테고리 카드 — **상품 사진은 이 파일에서만 갈아 끼운다.**
 *
 * `image` 에 경로를 넣으면 그 카드가 사진으로 바뀐다. 비어 있으면 같은 크기·같은 자리의
 * 빈 면이 그대로 서 있다 — 사진이 들어와도 카드 크기나 배치가 흔들리지 않게 하려는 것이다.
 * 없는 사진을 그림으로 지어내지 않는다.
 *
 * 그림은 `scripts/build-mockups.mjs` 가 그리는 배경 없는 SVG 다(`public/images/categories/<id>.svg`).
 * 예전 PNG 사진에는 과자 포장·시약병 라벨·토너의 상표와 제품 글자가 찍혀 있어 대표 2026-12-22
 * «분류 그림도 상표 없는 그림으로» 에 따라 직접 그린 그림으로 바꿨다. 판 크기는 예전 PNG 와 같아서
 * 카드 안 크기·자리는 그대로다. 글자·상표·남의 사진을 넣지 않는다.
 *
 * 라벨은 **사진에 보이는 물건**에 맞춘다(2026-12-17). 예전에는 프린터·토너 사진에 «사무용품»,
 * 문구 사진에 «우체국»(기관 이름이지 상품 갈래가 아니다), 안전용품 사진에 «용품» 이 붙어 있었다.
 *
 * 카드를 누르면 몰 검색(`/shop/products?q=…`)으로 간다. 몰 검색은 **상품명·제조사·규격**만 보고
 * 분류 이름은 보지 않으므로(세모 `item_search_keys`), `query` 에는 분류 이름이 아니라 상품명에
 * 흔히 들어가는 낱말을 둔다.
 */
export interface ShowcaseCategory {
  /** 카드 식별자 겸 파일 이름 */
  id: string
  /** 작은 라벨 */
  label: string
  /** 본문 두 줄 */
  lines: [string, string]
  /** 몰 검색어 — 상품명에 들어가는 낱말 */
  query: string
  /** 예: '/images/categories/office.svg'. 비어 있으면 자리만 잡아 둔다. */
  image: string
}

export const SHOWCASE_CATEGORIES: ShowcaseCategory[] = [
  {
    id: 'post',
    label: '문구·사무용품',
    lines: ['매일 쓰는 것부터', '제대로 채워두세요'],
    query: '볼펜',
    image: '/images/categories/post.svg',
  },
  {
    id: 'office',
    label: '잉크·토너',
    lines: ['프린터 소모품도', '떨어지기 전에'],
    query: '토너',
    image: '/images/categories/office.svg',
  },
  {
    id: 'snack',
    label: '간식',
    lines: ['잠깐의 휴식도', '넉넉하게 채워두세요'],
    query: '간식',
    image: '/images/categories/snack.svg',
  },
  {
    id: 'reagent',
    label: '시약',
    lines: ['연구에 필요한 것', '여기서 바로'],
    query: '시약',
    image: '/images/categories/reagent.svg',
  },
  {
    id: 'supplies',
    label: '안전용품',
    lines: ['현장에서 필요한 것까지', '한 번에'],
    query: '안전',
    image: '/images/categories/supplies.svg',
  },
]

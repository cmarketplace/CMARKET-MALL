/**
 * 랜딩의 상품 갈래 — 첫 장면의 무대와 진열 카드가 함께 쓴다. **상품 사진은 이 파일에서만 갈아 끼운다.**
 *
 * 없는 사진을 그림으로 지어내지 않는다.
 *
 * 파일은 배경이 없는(투명) PNG 로 `public/images/categories/` 에 둔다:
 *   snack.png · reagent.png · post.png · supplies.png
 * 잉크·토너만 `public/images/landing/toner-set.webp` 다 — 예전 사진(office.png)은 빛 번짐까지 들어간
 * 검은 배경용이라, 색 면 위에 올리려고 토너만 오려 냈다.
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
  /** 사진 뒤에 까는 면 색 — 첫 장면의 네모와 진열 카드가 같은 색을 쓴다. 검은 글자가 읽히는 밝기로 둔다 */
  tile: string
  /** 몰 검색어 — 상품명에 들어가는 낱말 */
  query: string
  /** 예: '/images/categories/post.png' */
  image: string
}

export const SHOWCASE_CATEGORIES: ShowcaseCategory[] = [
  {
    id: 'post',
    label: '문구·사무용품',
    tile: '#ffd25e',
    query: '볼펜',
    image: '/images/categories/post.png',
  },
  {
    id: 'office',
    label: '잉크·토너',
    tile: '#cfc4ff',
    query: '토너',
    image: '/images/landing/toner-set.webp',
  },
  {
    id: 'snack',
    label: '간식',
    tile: '#ffb59e',
    query: '간식',
    image: '/images/categories/snack.png',
  },
  {
    id: 'reagent',
    label: '시약',
    tile: '#a9dcff',
    query: '시약',
    image: '/images/categories/reagent.png',
  },
  {
    id: 'supplies',
    label: '안전용품',
    tile: '#ffc24d',
    query: '안전',
    image: '/images/categories/supplies.png',
  },
]

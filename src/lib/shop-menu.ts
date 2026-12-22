/**
 * 몰 메뉴 — 머리말 두 번째 줄의 묶음과 칸을 **여기 한 곳**에 둔다.
 *
 * 예전에는 13칸을 한 줄로 늘어놓아(홈·전체 상품·법적 구매·정기구독·…·내 요청) 휴대폰에서는 다섯 칸 뒤가
 * 보이지 않았다(2026-12-18 data-38 문제 11). 이제 네 묶음으로 접는다.
 *
 * - «홈» 칸은 없다 — 몰 이름과 로고가 둘 다 `/shop` 으로 간다(문제 34).
 * - «주문 내역» 은 머리말 오른쪽 바로가기와 «내 구매» 묶음 두 곳만(계정 메뉴에서는 뺐다).
 * - 예전 칸으로 갈 수 있던 곳은 모두 남긴다. `shop-menu.test.mjs` 가 지킨다.
 *
 * 칸을 조건으로 뺄 때(예: 열린 회차가 없는 공동구매·연간 단가계약, 몰 기능 스위치)는 이 표를 고치지 말고
 * `visibleShopMenu` 의 두 번째 인자로 거른다 — 칸마다 `key` 가 있어 그것으로 가리킨다.
 *
 * `'use client'` 를 붙이지 않는다 — 서버 화면에서도 같은 표를 읽을 수 있어야 한다.
 */

export type ShopMenuKey =
  | 'products'
  | 'mandatory'
  | 'season'
  | 'group-buy'
  | 'subscribe'
  | 'services'
  | 'annual'
  | 'request'
  | 'budget'
  | 'savings'
  | 'tools'
  | 'orders'
  | 'subscriptions'
  | 'requests'

export interface ShopMenuItem {
  key: ShopMenuKey
  href: string
  label: string
  /** 지금 화면이 이 칸인지. 없으면 «이 칸의 화면» 이 따로 없는 바로가기(#앵커·?거르개)다 */
  match?: (pathname: string) => boolean
}

export interface ShopMenuGroup {
  key: 'shop' | 'contract' | 'request' | 'mine'
  label: string
  items: ShopMenuItem[]
}

const startsWith = (prefix: string) => (pathname: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`)

export const SHOP_MENU: ShopMenuGroup[] = [
  {
    key: 'shop',
    label: '상품',
    items: [
      { key: 'products', href: '/shop/products', label: '전체 상품', match: startsWith('/shop/products') },
      // 의무구매 제도별 상품 — 상품 목록의 «의무구매» 탭으로 바로 연다
      { key: 'mandatory', href: '/shop/products?program=any', label: '의무구매 상품' },
      { key: 'season', href: '/shop#season', label: '시즌 상품' },
      { key: 'group-buy', href: '/shop/group-buy', label: '공동구매', match: startsWith('/shop/group-buy') },
    ],
  },
  {
    key: 'contract',
    label: '구독·계약',
    items: [
      { key: 'subscribe', href: '/shop#subscribe', label: '정기구독' },
      { key: 'services', href: '/shop/services', label: '사무실 관리', match: startsWith('/shop/services') },
      { key: 'annual', href: '/shop/annual', label: '연간 단가계약', match: startsWith('/shop/annual') },
    ],
  },
  {
    key: 'request',
    label: '요청·도구',
    items: [
      // 첫 탭은 링크로 물품등록 요청(2026-12-16 대표 결정 — «링크로 사기» 를 대신한다). 같은 화면에서 구해드림·꾸러미로 옮긴다
      { key: 'request', href: '/shop/request?type=link', label: '물품등록 요청·구해드림', match: pathname => pathname === '/shop/request' },
      { key: 'budget', href: '/shop/budget', label: '예산 채우기', match: startsWith('/shop/budget') },
      { key: 'savings', href: '/shop/savings', label: '절감액 계산', match: startsWith('/shop/savings') },
      // 의무구매 계산·기관별 품목·법정 점검은 첫 화면(랜딩)의 «담당자 도구» 에 있다
      { key: 'tools', href: '/#tools', label: '담당자 도구' },
    ],
  },
  {
    key: 'mine',
    label: '내 구매',
    items: [
      { key: 'orders', href: '/shop/orders', label: '주문 내역', match: startsWith('/shop/orders') },
      { key: 'subscriptions', href: '/shop/subscriptions', label: '내 구독', match: startsWith('/shop/subscriptions') },
      { key: 'requests', href: '/shop/requests', label: '내 요청', match: startsWith('/shop/requests') },
    ],
  },
]

/** 보일 칸만 남긴다. 칸이 하나도 남지 않은 묶음은 통째로 접는다. */
export function visibleShopMenu(
  menu: readonly ShopMenuGroup[] = SHOP_MENU,
  show: (item: ShopMenuItem) => boolean = () => true,
): ShopMenuGroup[] {
  return menu
    .map(group => ({ ...group, items: group.items.filter(show) }))
    .filter(group => group.items.length > 0)
}

/** 지금 화면의 칸. 없으면 null(몰 홈·상품 상세·장바구니처럼 메뉴에 없는 화면) */
export function activeShopMenuItem(menu: readonly ShopMenuGroup[], pathname: string): ShopMenuItem | null {
  for (const group of menu) {
    for (const item of group.items) if (item.match?.(pathname)) return item
  }
  return null
}

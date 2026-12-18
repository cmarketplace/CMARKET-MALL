import ShopNotFound from '@/components/Shop/ShopNotFound'

/**
 * 몰 안에서 `notFound()` 를 부른 화면(예: 꺼져 있는 찜 화면) — 몰 머리말·메뉴 안에서 한국어로 안내한다.
 * 경로에 아예 맞지 않는 주소는 맨 위 `app/not-found.tsx` 가 받는다.
 */
export default function ShopNotFoundPage() {
  return <ShopNotFound />
}

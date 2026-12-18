import ShopNotFound from '@/components/Shop/ShopNotFound'

/** 세모에 없는 상품(`page.tsx` 의 `notFound()`). 피드 장애는 여기로 오지 않는다 — 그건 «불러오지 못했습니다». */
export default function ProductNotFound() {
  return <ShopNotFound kind="product" />
}

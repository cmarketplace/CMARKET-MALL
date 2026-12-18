/**
 * 전에 링크로 담아 팔던 상품(«대신 사 드림» 오퍼) 스위치 — 켜면 그 상품의 수량별 단가 근거를 붙이고, 결제 직전에
 * 인터넷 판매가를 다시 읽는다. 링크로 새로 담는 길은 없다: 링크는 물품등록 요청으로 받는다(2026-12-16 대표 결정,
 * `/shop/request?type=link`).
 *
 * **기본은 꺼짐**이다. 그런 상품이 몰에 남아 있을 때만 Vercel 환경변수 `SHOP_LINK_BUY=1` 로 켠다.
 * 서버 전용 값이다(`NEXT_PUBLIC_` 아님). 클라이언트는 레이아웃이 내려 주는 값(ShopProvider)으로만 안다.
 */
export function linkBuyEnabled(): boolean {
  return process.env.SHOP_LINK_BUY?.trim() === '1'
}

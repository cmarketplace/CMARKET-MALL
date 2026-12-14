import { featureEnabled } from '@/lib/semo-config'

/**
 * «링크로 바로 사기» 스위치 — URL 하나로 사진·제품명·규격·판매가를 읽어 세모 물품으로 등록하고, 판매 금액을 자동으로 정해
 * 장바구니 → 씨마켓 구매대행 주문까지 잇는다(대표 2026-10-21 «세모네모에 url만 넣으면 … 판매금액 자동 책정»).
 *
 * 2026-12-14 부터 **세모 관리자의 몰 기능 스위치 `LINK_BUY`** 가 정본이다(`semo-config.ts`). 꺼져 있으면 «링크로 사기» 화면이
 * 예전과 같고(담당자에게 맡기는 요청 양식) `/api/shop/link-items/*` 는 404.
 *
 * 예전 환경변수 `SHOP_LINK_BUY=1` 은 세모 키가 없거나 세모가 아직 `/config` 를 내지 않은(404) **legacy 모드에서만** 읽는다.
 * 세모가 응답하지 않으면 꺼진다. 켜기 전 조건은 그대로다 — 세모 URL 담기 엔진(세모 PR #1530)과 «대신 사 드림» 판매자 지정.
 *
 * 서버 전용 값이다. 클라이언트는 레이아웃이 내려 주는 값(ShopProvider `features.LINK_BUY`)으로만 안다.
 */
export async function linkBuyEnabled(): Promise<boolean> {
  return featureEnabled('LINK_BUY')
}

import { featureEnabled } from '@/lib/semo-config'

/**
 * «반응» 스위치 — 찜(하트)·내 찜·사회적 증거 배지·기관 재구매순·납품 사진 후기·도움돼요 (2026-10-19).
 *
 * 2026-12-14 부터 **세모 관리자의 몰 기능 스위치 `REACTIONS`** 가 정본이다(`semo-config.ts`). 꺼져 있으면 화면이 예전과 같다:
 * 하트 대신 원래 북마크(브라우저 저장, `BOOKMARKS` 스위치), 배지·후기·내 찜 메뉴 없음, `/shop/wishlist`·`/api/shop/reactions/*` 는 404.
 *
 * 예전 환경변수 `SHOP_REACTIONS=1` 은 세모 키가 없거나 세모가 아직 `/config` 를 내지 않은(404) **legacy 모드에서만** 읽는다.
 * 세모가 응답하지 않으면 꺼진다.
 *
 * 서버 전용 값이다. 클라이언트는 레이아웃이 내려 주는 값(ShopProvider `features.REACTIONS`)으로만 안다.
 */
export async function reactionsEnabled(): Promise<boolean> {
  return featureEnabled('REACTIONS')
}

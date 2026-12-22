import { SessionProvider } from "next-auth/react";

import { auth } from "@/auth";
import ShopFooter from "@/components/Shop/ShopFooter";
import { reactionsEnabled } from "@/config/reactions";
import { openRoundsToday } from "@/config/rounds";
import { IS_SSO_CONFIGURED } from "@/lib/shop-auth";
import { getShopMember } from "@/lib/shop-member";

import { ShopProvider } from "../providers/ShopProvider";

// 메뉴가 «오늘» 열린 회차로 칸을 고른다 — 빌드 때 날짜로 굳지 않게 요청마다 그린다(몰 화면들도 모두 force-dynamic).
export const dynamic = "force-dynamic";

/**
 * 쇼핑몰 공통 껍데기.
 *
 * 입장 판정은 여기가 아니라 `src/proxy.ts` 가 한다 — `/shop` 전 경로를 한 곳에서 막는다.
 * 이 레이아웃이 하는 일은 그 결과(세션)를 화면으로 내려보내고, 모든 몰 화면 밑에 바닥글(문의처·약관)을 붙이는 것이다.
 *
 * 세션을 **서버에서** 읽어 넘긴다. SessionProvider 에 값을 주지 않으면 클라이언트가
 * `/api/auth/session` 을 따로 왕복하고, 그동안 헤더의 사용자 이름이 비어 깜빡인다.
 *
 * SSO 설정이 없는 로컬에서는 `auth()` 를 부르지 않는다 — AUTH_SECRET 이 없으면 던지고,
 * 그러면 쇼핑몰 전 화면이 500 이 된다(게이트도 같은 이유로 로컬에서는 통과시킨다).
 */
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  // Provider 는 **항상** 세운다. 빼면 `useSession()` 이 컨텍스트 없이 불려 헤더가 터진다
  // (개발은 throw, 운영 빌드는 undefined 구조분해 → prerender 실패).
  //
  // 대신 미설정일 때 `null` 을 «이미 확인했고 비어 있다» 로 넘긴다. `undefined` 로 두면
  // 클라이언트가 `/api/auth/session` 을 부르는데, 설정이 없는 그 경로는 MissingSecret 으로
  // 떨어져 콘솔이 빨갛게 된다. `null` 이면 그 왕복 자체가 일어나지 않는다.
  const session = IS_SSO_CONFIGURED ? await auth() : null;

  // 장바구니는 사람마다 따로 저장한다 — 사무실 PC 를 여럿이 쓰면 앞사람이 담은 품목이 다음 사람
  // 장바구니에 뜬다. 주인은 주문·견적의 소유 키와 같은 `memberKey`(씨마켓 sub, 데모면 데모 신원)다.
  // SSO 설정이 없는 로컬은 신원 자체가 없어 한 사람으로 본다 — 운영은 그 상태로 /shop 을 열지 않는다(proxy).
  const member = await getShopMember();
  const cartOwner = member?.memberKey ?? (IS_SSO_CONFIGURED ? null : "LOCAL::dev");

  return (
    <SessionProvider session={session}>
      {/* 몰 전체를 랜딩 색으로(`globals.css` .shop-theme) — 남색 단추·연회색 면·낱말 단위 줄바꿈 */}
      <div className="shop-theme flex flex-1 flex-col">
        {/* 반응 스위치(SHOP_REACTIONS)는 서버 값이라 여기서 읽어 내려보낸다 — 기본 꺼짐 */}
        {/* 열린 회차가 없는 공동구매·연간 단가계약은 메뉴에서 뺀다 — 날짜로 판단(src/config/rounds.ts) */}
        <ShopProvider owner={cartOwner} reactionsEnabled={reactionsEnabled()} openRounds={openRoundsToday()}>
          {children}
        </ShopProvider>
        <ShopFooter />
      </div>
    </SessionProvider>
  );
}

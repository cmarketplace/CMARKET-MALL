import { NextResponse } from "next/server";

import { lookupProductsByIds, maskForViewer, SemoFeedError } from "@/lib/catalog";
import { forViewer } from "@/lib/direct-offers";
import { fetchListPage, forListViewer, listQueryOf } from "@/lib/list-page";
import { attachSocialProof } from "@/lib/reactions-server";
import { getShopMember } from "@/lib/shop-member";

/**
 * 목록 조회 창구.
 *
 * **피드를 브라우저가 직접 부를 수는 없다** — 파트너 API 키는 서버 전용이고, 그 키는 이
 * 쇼핑몰만 쓰는 것도 아니다. 그래서 필터·정렬·페이지를 이 라우트가 받아 서버에서 대신 부른다.
 *
 * 상품이 18,000건이 된 뒤로 «전부 받아서 클라이언트가 거르기» 가 성립하지 않는다.
 * 걸러진 결과만 넘어오게 하는 것이 이 라우트의 존재 이유다.
 *
 * `ids=` 모드는 **공급사별 값까지** 준다(장바구니·북마크). 비로그인이면 실명은 가린다 —
 * 가리는 자리는 서버다(`catalog.ts` 의 `maskForViewer`).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  try {
    // 등급은 요청마다 세션에서 — 목록에도 낙찰가 기준값·«N곳» 이 실리므로 목록도 접는다.
    const member = await getShopMember();
    const tier = member?.tier ?? null;

    const ids = params.get("ids");
    if (ids) {
      const idList = ids.split(",").filter(Boolean);
      const lookup = await lookupProductsByIds(idList);
      const items = lookup.items;
      // 반응 스위치가 꺼져 있으면 attachSocialProof 는 받은 그대로 돌려준다.
      // 발주기관은 직접 계약을 받는 업체의 값만 본다(대표 2026-12-22, `forViewer`) — 기업은 그대로
      const masked = await attachSocialProof(
        items.map(item => forViewer(maskForViewer(item, tier), member?.customerType)),
        member,
      );
      // `missing` — 피드가 «없다» 고 답한 id 만. 장바구니는 이것만 내린다(상한 밖이라 묻지 않은 줄은 그대로 둔다)
      const listed = new Set(masked.map(item => item.id));
      const missing = lookup.missing.filter(id => !listed.has(id));
      return NextResponse.json({ items: masked, total: masked.length, missing });
    }

    // 목록 — 목록 화면의 서버 첫 쪽과 같은 길(`list-page.ts`). 화면은 둘의 결과가 같다고 보고 첫 쪽을 다시 부르지 않는다
    const query = listQueryOf(params);
    return NextResponse.json(await forListViewer(await fetchListPage(query), query, member));
  } catch (error) {
    // 피드 장애를 빈 목록으로 삼키면 화면에서 품절과 구분되지 않는다.
    // 사유는 **서버 로그에만** 남긴다. 예전엔 `SemoFeedError` 문장을 그대로 내려보냈는데 거기에는 세모가 준 오류
    // 본문(앞 300자)·환경변수 이름이 들어 있다 — 손님 브라우저가 알 필요가 없는 내부 사정이다.
    console.error("[shop/api]", error instanceof SemoFeedError ? error.message : error);
    return NextResponse.json({ error: "상품을 불러오지 못했습니다" }, { status: 502 });
  }
}

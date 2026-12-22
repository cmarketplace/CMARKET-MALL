import { NextResponse } from "next/server";

import { fetchStorefrontCategories, SemoFeedError } from "@/lib/catalog";

/**
 * 카테고리 인덱스 창구.
 *
 * `/api/shop/items` 와 같은 이유로 존재한다 — 파트너 API 키는 서버 전용이라 브라우저가
 * 피드를 직접 부를 수 없다.
 *
 * 세모에 이 경로가 아직 없으면 `groups: []` 를 돌려준다 — «없는 구간» 은 장애가 아니다.
 */
export async function GET() {
  try {
    const groups = await fetchStorefrontCategories();
    return NextResponse.json({ groups: groups ?? [] });
  } catch (error) {
    // 사유는 서버 로그에만 — 세모 오류 본문·환경변수 이름을 브라우저로 내려보내지 않는다(`items/route.ts` 와 같다).
    console.error("[shop/api/categories]", error instanceof SemoFeedError ? error.message : error);
    return NextResponse.json({ error: "카테고리를 불러오지 못했습니다" }, { status: 502 });
  }
}

import { LoadingScreen } from "@/components/Shop/LoadingScreen";
import { Suspense } from "react";

import Shop from "@/components/Shop/Shop";
import type { Product } from "@/components/Shop/product.data";
import { reactionsEnabled } from "@/config/reactions";
import {
  fetchMandatoryPrograms,
  fetchStorefrontCategories,
  SemoFeedError,
  type StorefrontCategoryGroup,
} from "@/lib/catalog";
import { fetchListPage, forListViewer, listQueryOf } from "@/lib/list-page";
import { firstPageQuery, LIST_ALL, listPageQuery, readListQuery } from "@/lib/list-query";
import type { MandatoryProgramIndex } from "@/lib/mandatory";
import { getShopMember } from "@/lib/shop-member";

// 보는 사람 등급에 따라 목록의 기준값이 빠지고, 주소의 조건으로 첫 쪽을 고른다 — 요청마다 그린다.
export const dynamic = "force-dynamic";

interface ShopPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** 조건 없는 «전체» 첫 쪽(추천순) — 주소에 목록 조건이 없으면 분류 색인을 기다리지 않고 바로 부른다 */
const PLAIN_QUERY = listPageQuery(
  { q: "", root: LIST_ALL, leaf: LIST_ALL, sort: "" },
  { groups: [], programChips: [] },
  0,
);

export default async function ShopPage({ searchParams }: ShopPageProps) {
  // 주소의 목록 조건(검색어·분류·제도·정렬·찜) — 화면(`Shop.tsx`)이 `useSearchParams` 로 읽는 것과 같은 값. 같은 키가
  // 여럿이면 브라우저(URLSearchParams.get)처럼 첫 값.
  const raw = await searchParams;
  const address = readListQuery({
    get: name => {
      const value = raw[name];
      return (Array.isArray(value) ? value[0] : value) ?? null;
    },
  });
  const plain = !address.q && !address.cat && !address.sub && !address.program && !address.sort && !address.wish;

  let categories: StorefrontCategoryGroup[] | null = null;
  let mandatory: MandatoryProgramIndex | null = null;
  let initialItems: Product[] = [];
  let initialTotal = 0;
  /** 서버가 그린 첫 쪽의 목록 API 질의 — 화면의 첫 조회가 이것과 같으면 다시 부르지 않는다 */
  let servedQuery: string | null = null;
  let loadFailed = false;

  // try/catch 는 가져오기만 감싼다. JSX 까지 감싸면 렌더 도중의 오류까지 삼켜서
  // «피드 장애» 로 잘못 보고한다.
  try {
    /*
     * 주소의 조건대로 첫 쪽을 그린다. 예전에는 조건과 상관없이 «전체» 120건을 그려 보내고, 조건이 있으면 화면이 그것을
     * 버리고 같은 조건으로 다시 불렀다(세모 목록 두 번, 첫 쪽 두 번 그리기). 분류·제도 이름을 id 로 바꾸려면 색인이 있어야
     * 해서, 조건이 있으면 색인을 받은 뒤에 부른다. 조건이 없으면 예전처럼 색인과 함께 부른다. 찜만 보기는 id 가 브라우저에만
     * 있어 화면이 부른다(서버는 목록을 부르지 않는다).
     */
    const plainPage = plain ? fetchListPage(listQueryOf(new URLSearchParams(PLAIN_QUERY))) : null;
    // 색인이 먼저 실패해 이 약속을 기다리지 않게 되어도 «처리 안 된 거부» 로 남지 않게
    plainPage?.catch(() => {});
    const [index, member, programs] = await Promise.all([
      fetchStorefrontCategories(),
      getShopMember(),
      // 법적 구매 칩은 덤이다 — 이 조회가 실패해도 목록은 그린다(탭만 감춘다)
      fetchMandatoryPrograms().catch(() => null),
    ]);
    const query = plain
      ? PLAIN_QUERY
      : firstPageQuery(address, {
          groups: index ?? [],
          // 화면의 칩과 같게 — 상품이 있는 제도만
          programChips: (programs?.programs ?? []).filter(program => program.itemCount > 0),
          reactionsEnabled: reactionsEnabled(),
        });
    if (query) {
      const listQuery = listQueryOf(new URLSearchParams(query));
      // 반응 스위치가 꺼져 있으면 배지 없이 받은 그대로. 발주기관은 직접 계약을 받는 업체의 값만 본다(대표 2026-12-22)
      const page = await forListViewer(await (plainPage ?? fetchListPage(listQuery)), listQuery, member);
      initialItems = page.items;
      initialTotal = page.total;
      servedQuery = query;
    }
    // 색인은 첫 쪽까지 받은 뒤에 싣는다 — 예전처럼 하나라도 실패하면 칩 없이 «불러오지 못했습니다» 다
    categories = index;
    mandatory = programs;
  } catch (error) {
    // 피드가 죽은 것과 «상품이 없는 쇼핑몰» 은 손님에게 다르게 보여야 한다.
    // 빈 목록으로 삼키면 품절과 구분되지 않는다.
    if (!(error instanceof SemoFeedError)) throw error;
    console.error("[shop]", error.message);
    loadFailed = true;
    // 예전과 같게 — 화면 조건이 «전체» 면 실패 안내(다시 시도 단추)를 그대로 보이고, 조건이 있으면 화면이 한 번 더 불러 본다
    servedQuery = PLAIN_QUERY;
  }

  return (
    <Suspense fallback={<LoadingScreen />}>
      <Shop
        categories={categories}
        initialItems={initialItems}
        initialTotal={initialTotal}
        servedQuery={servedQuery}
        loadFailed={loadFailed}
        mandatory={mandatory}
      />
    </Suspense>
  );
}

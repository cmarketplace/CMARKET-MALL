"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { useShop } from "@/app/providers/ShopProvider";
import { getSnapshot as readBookmarkIds } from "@/lib/bookmarks";
import { readListQuery, withListQuery, type ListQuery } from "@/lib/list-query";
import { ANY_PROGRAM, type MandatoryProgramIndex } from "@/lib/mandatory";
import type { StorefrontCategoryGroup } from "@/lib/semo-feed";
import { getWishSnapshot } from "@/lib/wishes";
import type { Product } from "./product.data";
import LoginExpiredNotice from "./LoginExpiredNotice";
import ShopNav from "./ShopNav";
import ShopStatusPage from "./ShopStatusPage";
import ShopCategoryFilter from "./ShopCategoryFilter";
import ProductGrid, { type SortOrder } from "./ProductGrid";

/**
 * 분류 축은 **세모가 준 것을 그대로 쓴다.**
 *
 * KCL 몰은 여기서 세모 계층을 자기 언어 네 칸으로 접었다(시약류·초자류·특별공급·사무용품).
 * 그 표는 실제로 들어온 18,000건을 보고 정한 것이라, 품목이 무엇일지 모르는 몰에 그대로
 * 옮기면 «표에 없는 분류» 가 조용히 사라진다. 그래서 이 몰은 접지 않는다 —
 * 뎁스1 은 세모의 최상단, 뎁스2 는 그 아래 소분류다.
 *
 * C-POINT 의 품목이 채워지고 «이 몰의 언어» 가 정해지면 그때 매핑 층을 여기에 끼운다.
 */
export type MajorCategory = string;

interface ShopProps {
  /** 세모 카테고리 인덱스. 대분류·소분류 칩이 전부 여기서 나온다 */
  categories?: StorefrontCategoryGroup[] | null;
  /** 서버가 미리 그려 준 첫 쪽 */
  initialItems?: Product[];
  initialTotal?: number;
  /** 피드를 못 불러왔다. «상품 0건» 과는 다른 안내를 띄운다. */
  loadFailed?: boolean;
  /** 법적 구매 칩(제도별 상품 수). 세모에 아직 없거나 0건이면 탭을 감춘다 */
  mandatory?: MandatoryProgramIndex | null;
}

/** 한 번에 받는 상품 수 */
const PAGE_SIZE = 120;
const ALL = "전체";
const OTHER = "기타";
/** 대분류 탭 하나 — 세모 분류가 아니라 의무구매 제도로 거른다. 이름은 «의무구매» 하나로 쓴다(메뉴·요청 탭과 같게) */
const MANDATORY = "의무구매";

export default function Shop({
  categories,
  initialItems = [],
  initialTotal = 0,
  loadFailed = false,
  mandatory = null,
}: ShopProps) {
  /**
   * 목록 조건(검색어·분류·정렬·찜)은 주소에 산다 — 새로고침·뒤로가기·주고받은 주소에서 같은 목록이 열리게
   * (`lib/list-query.ts`). 주소를 첫 상태로 읽고, 그 뒤로는 이 화면이 조건을 바꿀 때마다 주소를 고쳐
   * 쓴다(아래 «주소에 싣기»). 바깥에서 주소가 바뀔 때만 다시 읽는다(아래 «바깥에서 주소가 바뀌면»).
   * 랜딩 검색의 `?q=` 도 이 길로 들어온다.
   */
  const searchParams = useSearchParams();
  const [fromAddress] = useState(() => readListQuery(searchParams));
  const initialQuery = fromAddress.q;

  /** 법적 구매 칩 — 상품이 있는 제도만. 이름 → 코드 */
  const programChips = useMemo(
    () => (mandatory?.programs ?? []).filter(program => program.itemCount > 0),
    [mandatory],
  );
  const hasMandatory = programChips.length > 0;
  /** `?program=women`(또는 any) 로 열면 그 칩으로 바로 들어간다 — 메뉴 «의무구매 상품» 링크 */
  const initialProgram = searchParams.get("program")?.trim() ?? "";
  const initialProgramLabel =
    programChips.find(program => program.code === initialProgram)?.label ?? ALL;
  const opensMandatory = hasMandatory && Boolean(initialProgram);

  const groups = useMemo(() => categories ?? [], [categories]);

  // 반응 스위치가 켜지면 찜은 세모에 있다(`wishes.ts`), 꺼져 있으면 예전처럼 이 브라우저에 둔다.
  const { reactionsEnabled, bookmarkedIds } = useShop();

  /** «기관 재구매순» 은 반응 스위치가 켜졌을 때만 있다 — 꺼진 몰에서 그 주소로 열면 추천순이다. */
  const sortFrom = (query: ListQuery): SortOrder =>
    query.sort && (query.sort !== "reorder" || reactionsEnabled) ? (query.sort as SortOrder) : "recommended";
  /**
   * 주소의 분류는 이름이다. 지금 세모 분류에 없는 이름(바뀌었거나 잘못 적힌 주소)이면 «전체» 로 연다.
   * 메뉴의 `?program=` 이 있으면 그쪽(의무구매 칸)이 먼저다(아래 `opensMandatory`·`applyAddress`).
   */
  const categoryFrom = (query: ListQuery): { root: MajorCategory; leaf: string } => {
    const group = groups.find(item => (item.rootCategoryName?.trim() || OTHER) === query.cat);
    if (!group) return { root: ALL, leaf: ALL };
    const hasLeaf = group.children.some(child => child.categoryName?.trim() === query.sub);
    return { root: query.cat, leaf: hasLeaf ? query.sub : ALL };
  };

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [sortOrder, setSortOrder] = useState<SortOrder>(() => sortFrom(fromAddress));
  const [bookmarksOnly, setBookmarksOnly] = useState(fromAddress.wish);
  /** 뎁스1 — 세모 최상단 분류. `전체` 면 필터를 걸지 않는다 */
  const [activeRoot, setActiveRoot] = useState<MajorCategory>(() =>
    opensMandatory ? MANDATORY : categoryFrom(fromAddress).root,
  );
  /** 뎁스2 — 고른 대분류의 소분류. 대분류가 `전체` 일 때는 칩이 곧 대분류다 */
  const [activeLeaf, setActiveLeaf] = useState(() =>
    opensMandatory ? initialProgramLabel : categoryFrom(fromAddress).leaf,
  );

  /**
   * 바깥에서 주소가 바뀌면 조건을 주소에 맞춘다 — 이 화면에 있는 채로 메뉴 «전체 상품»·«법적 구매» 를
   * 누르면 Next 는 화면을 새로 만들지 않아, 주소는 «전체» 인데 목록은 고른 분류로 남았다.
   *
   * 이 화면이 스스로 고쳐 쓴 주소(아래 «주소에 싣기»)도 한 박자 늦게 여기로 돌아온다. 그 사이 손님이 다른
   * 칩을 눌렀을 수 있으니, 돌아온 주소가 «내가 쓴 것» 이면 건너뛴다(`written`).
   */
  const address = searchParams.toString();
  const [seenAddress, setSeenAddress] = useState(address);
  const [written, setWritten] = useState<string[]>([]);
  if (address !== seenAddress) {
    setSeenAddress(address);
    const echo = written.indexOf(address);
    if (echo >= 0) setWritten(written.slice(echo + 1));
    else applyAddress(readListQuery(searchParams));
  }

  function applyAddress(query: ListQuery) {
    const program = hasMandatory && query.program ? query.program : "";
    const category = categoryFrom(query);
    setSearchQuery(query.q);
    setSortOrder(sortFrom(query));
    setBookmarksOnly(query.wish);
    setActiveRoot(program ? MANDATORY : category.root);
    setActiveLeaf(program ? (programChips.find(chip => chip.code === program)?.label ?? ALL) : category.leaf);
  }

  const rootNames = useMemo(
    () => groups.map(group => group.rootCategoryName?.trim() || OTHER),
    [groups],
  );
  const majorCategories = useMemo(
    () => [ALL, ...(hasMandatory ? [MANDATORY] : []), ...rootNames],
    [rootNames, hasMandatory],
  );

  const activeGroup = useMemo(
    () => groups.find(group => (group.rootCategoryName?.trim() || OTHER) === activeRoot),
    [groups, activeRoot],
  );

  /**
   * 칩 줄은 언제나 «지금 칸의 한 단계 아래» 다.
   *
   * 대분류가 `전체` 면 아래 단계가 곧 대분류들이라 칩이 그것을 보여 주고, 누르면 그 칸으로
   * 들어간다. 칩과 드롭다운이 서로 다른 축을 가리키면 손님이 지금 어디에 있는지 잃는다.
   */
  const leafCategories = useMemo(() => {
    if (activeRoot === ALL) return rootNames;
    if (activeRoot === MANDATORY) return programChips.map(program => program.label);
    return (activeGroup?.children ?? [])
      .map(child => child.categoryName?.trim() || "")
      .filter(Boolean);
  }, [activeRoot, rootNames, activeGroup, programChips]);

  /**
   * 서버가 그려 준 첫 쪽(조건 없는 «전체», 추천순)과 같은 조건인가. 주소에 조건이 실려 열렸으면 아니다 —
   * 그때 서버 첫 쪽을 잠깐이라도 보여 주면 «복사용지» 칸에 다른 상품이 깔린다.
   */
  const unfiltered = !searchQuery.trim() && activeRoot === ALL && !bookmarksOnly && sortOrder === "recommended";
  /**
   * 마지막 요청이 「더 보기」였나. 그것이 실패하면 받아 둔 목록은 맞는 목록이라 지우지 않고, 목록 아래에서
   * «다시 시도» 하게 한다 — 조건을 바꾼 뒤의 실패(목록 전체가 틀림)와 다르게 보인다.
   */
  const [lastWasMore, setLastWasMore] = useState(false);

  const [items, setItems] = useState<Product[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [isLoading, setIsLoading] = useState(false);
  /**
   * 목록을 처음부터 다시 받는 중.
   *
   * 「더 보기」로 이어받는 중(`isLoading`)과 구분한다 — 그때는 이미 있는 목록을 지우면
   * 안 되지만, 분류를 바꾼 직후에는 **직전 분류의 상품이 남아 있는 것 자체가 틀린 화면**이다.
   */
  const [isReloading, setIsReloading] = useState(!unfiltered);
  const [failed, setFailed] = useState(loadFailed);
  /**
   * 목록 API 가 401 — 로그인이 끝났다. 그때 보던 주소(다시 로그인한 뒤 돌아올 곳)를 담는다.
   * «불러오지 못했습니다 · 잠시 후 다시» 와 다른 안내라 `failed` 와 따로 둔다.
   */
  const [expiredAt, setExpiredAt] = useState<string | null>(null);
  const requestId = useRef(0);

  /** 지금 조건으로 서버에서 한 쪽 받아온다. 늦게 온 응답이 최신 결과를 덮지 않게 번호를 단다. */
  const load = useCallback(
    async (offset: number, append: boolean) => {
      const mine = ++requestId.current;
      setIsLoading(true);
      if (!append) setIsReloading(true);
      // 새로 받기 시작하면 지난 실패 안내는 걷는다. 다시 실패하면 아래 catch 가 다시 세운다.
      setFailed(false);
      setLastWasMore(append);

      try {
        const params = new URLSearchParams();

        if (bookmarksOnly) {
          // 북마크는 목록이 아니라 «이 id 들» 이라 조건이 통째로 다르다.
          const ids = reactionsEnabled ? getWishSnapshot() : readBookmarkIds();
          if (ids.length === 0) {
            if (mine === requestId.current) {
              setItems([]);
              setTotal(0);
            }
            return;
          }
          params.set("ids", ids.join(","));
        } else {
          if (searchQuery.trim()) params.set("q", searchQuery.trim());
          if (sortOrder !== "recommended") params.set("sort", sortOrder);

          // 소분류가 정해졌으면 그것이 가장 좁은 축이다. 아니면 대분류로 거른다.
          const leaf =
            activeRoot !== ALL && activeLeaf !== ALL
              ? activeGroup?.children.find(
                  child => (child.categoryName?.trim() || "") === activeLeaf,
                )
              : undefined;

          if (activeRoot === MANDATORY) {
            // 칩을 안 골랐으면 «제도 하나라도 해당» 전체
            const program = programChips.find(chip => chip.label === activeLeaf);
            params.set("program", program?.code ?? ANY_PROGRAM);
          } else if (leaf?.categoryId) params.set("categoryId", leaf.categoryId);
          else if (activeGroup?.rootCategoryId)
            params.set("rootCategoryId", activeGroup.rootCategoryId);

          params.set("limit", String(PAGE_SIZE));
          params.set("offset", String(offset));
        }

        const res = await fetch(`/api/shop/items?${params.toString()}`);
        if (res.status === 401) {
          // 기다려도 풀리지 않는다 — 실패 안내 대신 «다시 로그인» 을 띄운다(proxy.ts 가 세션 없는 API 에 주는 값).
          if (mine === requestId.current) setExpiredAt(window.location.pathname + window.location.search);
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { items: Product[]; total: number };
        if (mine !== requestId.current) return; // 더 새 요청이 이미 떴다

        setFailed(false);
        setItems(prev => (append ? [...prev, ...data.items] : data.items));
        setTotal(data.total);
      } catch {
        if (mine === requestId.current) setFailed(true);
      } finally {
        if (mine === requestId.current) {
          setIsLoading(false);
          setIsReloading(false);
        }
      }
    },
    [bookmarksOnly, searchQuery, sortOrder, activeRoot, activeLeaf, activeGroup, reactionsEnabled, programChips],
  );

  /**
   * 세모에 둔 찜(반응 스위치)은 화면이 뜬 뒤에 도착한다 — «찜한 상품만» 이면 도착했을 때 다시 받는다
   * (`?wish=1` 로 열면 첫 조회가 빈 찜으로 끝난다). 브라우저에 둔 찜은 처음부터 있어 이 일이 없다.
   */
  const wishesReady = bookmarksOnly && reactionsEnabled && bookmarkedIds.length > 0;

  /**
   * 조건이 바뀌면 첫 쪽부터 다시 받는다. 검색은 글자마다 부르지 않고 잠깐 기다린다 —
   * 「복사용지」를 치는 동안 다섯 번 부를 이유가 없다.
   */
  const isFirstRender = useRef(true);
  useEffect(() => {
    let delay = searchQuery ? 300 : 0;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      // 서버가 이미 첫 쪽을 그려 줬다. 같은 조건이면 다시 부르지 않는다.
      if (unfiltered) return;
      // 주소에 실린 검색어는 이미 다 친 글자다 — 기다리지 않는다.
      delay = 0;
    }
    const timer = setTimeout(() => void load(0, false), delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, sortOrder, activeRoot, activeLeaf, bookmarksOnly, wishesReady]);

  /**
   * 주소에 싣기 — 조건이 바뀌면 지금 주소를 고쳐 쓴다(`replaceState`).
   *
   * 새 칸을 쌓지 않고 지금 칸을 고친다: 분류를 열 번 바꿨다고 뒤로가기를 열 번 누르게 하지 않는다.
   * 상세로 갔다가 뒤로 오면 이 주소로 다시 열려 같은 조건이 된다. 검색어는 목록처럼 손을 멈춘 뒤에 쓴다.
   */
  useEffect(() => {
    const timer = setTimeout(
      () => {
        const program =
          activeRoot === MANDATORY
            ? (programChips.find(chip => chip.label === activeLeaf)?.code ?? ANY_PROGRAM)
            : "";
        const byCategory = activeRoot !== ALL && activeRoot !== MANDATORY;
        const next = withListQuery(window.location.search, {
          q: searchQuery,
          program,
          cat: byCategory ? activeRoot : "",
          sub: byCategory && activeLeaf !== ALL ? activeLeaf : "",
          sort: sortOrder === "recommended" ? "" : sortOrder,
          wish: bookmarksOnly,
        });
        if (next === window.location.search) return;
        // 이 주소가 위 «바깥에서 주소가 바뀌면» 으로 돌아올 때 알아보게 먼저 적어 둔다.
        setWritten(list => [...list, next.slice(1)]);
        window.history.replaceState(null, "", `${window.location.pathname}${next}${window.location.hash}`);
      },
      searchQuery ? 300 : 0,
    );
    return () => clearTimeout(timer);
  }, [searchQuery, sortOrder, activeRoot, activeLeaf, bookmarksOnly, programChips]);

  const changeMajorCategory = (category: MajorCategory) => {
    setActiveRoot(category);
    setActiveLeaf(ALL);
  };

  /** 칩. 대분류가 `전체` 면 칩이 대분류라 그 칸으로 들어가고, 아니면 소분류를 좁힌다. */
  const changeCategory = (category: string) => {
    if (activeRoot === ALL) {
      if (category === ALL) return;
      changeMajorCategory(category);
      return;
    }
    setActiveLeaf(category);
  };

  if (expiredAt) {
    return (
      <ShopStatusPage>
        <LoginExpiredNotice next={expiredAt} />
      </ShopStatusPage>
    );
  }

  return (
    <section className="min-h-screen w-full bg-white">
      <ShopNav />

      <div className="container-shop">
        <div className="pb-24">
          <ShopCategoryFilter
            categories={leafCategories}
            activeCategory={activeRoot === ALL ? ALL : activeLeaf}
            onCategoryChange={changeCategory}
            majorCategories={majorCategories}
            activeMajorCategory={activeRoot}
            onMajorCategoryChange={changeMajorCategory}
          />

          {activeRoot === MANDATORY && (
            <p className="bg-light-soft text-muted-strong mb-4 rounded-lg px-4 py-3 text-sm leading-relaxed">
              업체 인증(여성기업·장애인기업·창업기업·사회적기업·중증장애인생산품 등)은 <b>인증 업체에게 사야</b> 실적으로
              인정됩니다. 상품 상세의 판매처 표에서 배지가 붙은 판매처를 고르세요. 기술개발·녹색·혁신제품은 품명·규격에
              인증 표시가 있는 상품입니다.
            </p>
          )}

          <ProductGrid
            products={items}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeCategory={activeRoot === ALL ? ALL : activeLeaf}
            // 뎁스3 은 두지 않는다 — 세모 계층을 접지 않으므로 칩이 이미 말단이다.
            serverSubcategories={null}
            serverSubcategory={ALL}
            onServerSubcategoryChange={() => {}}
            loadFailed={failed && !lastWasMore}
            loadMoreFailed={failed && lastWasMore}
            onRetry={() => void load(0, false)}
            serverMode
            serverTotal={total}
            sortOrder={sortOrder}
            onSortChange={setSortOrder}
            bookmarksOnly={bookmarksOnly}
            onBookmarksOnlyChange={setBookmarksOnly}
            isLoading={isLoading}
            isReloading={isReloading}
            hasMore={!bookmarksOnly && items.length < total}
            onLoadMore={() => void load(items.length, true)}
          />
        </div>
      </div>
    </section>
  );
}

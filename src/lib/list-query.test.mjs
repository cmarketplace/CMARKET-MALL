// 상품 목록 조건 ↔ 주소 — `node --test src/lib/list-query.test.mjs`
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

// 소스가 `@/…` 별칭을 쓰므로 resolve 훅 하나만 건다(다른 시험과 같다).
const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { readListQuery, withListQuery, listSelection, listPageQuery, firstPageQuery } = await import("./list-query.ts");

const EMPTY = { q: "", cat: "", sub: "", program: "", sort: "", wish: false };

test("빈 주소는 조건 없음", () => {
  assert.deepEqual(readListQuery(new URLSearchParams("")), EMPTY);
});

test("이미 쓰던 q·program 은 그대로 읽는다", () => {
  const query = readListQuery(new URLSearchParams("q=%EB%B3%B5%EC%82%AC%EC%9A%A9%EC%A7%80&program=any"));
  assert.equal(query.q, "복사용지");
  assert.equal(query.program, "any");
});

test("모르는 정렬·찜 값은 버린다", () => {
  assert.equal(readListQuery(new URLSearchParams("sort=cheapest")).sort, "");
  assert.equal(readListQuery(new URLSearchParams("sort=price_asc")).sort, "price_asc");
  assert.equal(readListQuery(new URLSearchParams("wish=yes")).wish, false);
  assert.equal(readListQuery(new URLSearchParams("wish=1")).wish, true);
});

test("검색어는 앞뒤 공백을 떼고 100자에서 자른다", () => {
  assert.equal(readListQuery(new URLSearchParams(`q=${"가".repeat(150)}`)).q.length, 100);
  assert.equal(readListQuery(new URLSearchParams("q=%20%20볼펜%20")).q, "볼펜");
});

test("조건 없음 → 빈 쿼리, 같은 조건 → 늘 같은 문자열", () => {
  assert.equal(withListQuery("", EMPTY), "");
  const a = withListQuery("", { ...EMPTY, sort: "price_asc", cat: "사무용품", sub: "필기구", q: "볼펜" });
  const b = withListQuery("?sort=name&q=x", { ...EMPTY, q: "볼펜", sub: "필기구", cat: "사무용품", sort: "price_asc" });
  assert.equal(a, b);
  assert.deepEqual(readListQuery(new URLSearchParams(a)), {
    ...EMPTY,
    q: "볼펜",
    cat: "사무용품",
    sub: "필기구",
    sort: "price_asc",
  });
});

test("주소에서 읽은 조건을 다시 쓰면 같은 주소", () => {
  const search = withListQuery("", { ...EMPTY, q: "A4 80g", program: "women", wish: true });
  assert.equal(withListQuery(search, readListQuery(new URLSearchParams(search))), search);
});

test("추천순·빈 값·대분류 없는 소분류는 싣지 않는다", () => {
  assert.equal(withListQuery("", { ...EMPTY, sort: "recommended" }), "");
  assert.equal(withListQuery("", { ...EMPTY, sub: "필기구" }), "");
  assert.equal(withListQuery("", { ...EMPTY, q: "   " }), "");
});

test("목록 조건이 아닌 키는 남기고, 지운 조건은 뺀다", () => {
  const next = withListQuery("?utm_source=mail&cat=%EC%82%AC%EB%AC%B4%EC%9A%A9%ED%92%88&wish=1", EMPTY);
  assert.equal(next, "?utm_source=mail");
});

/* ── 주소 → 칸 → 목록 API 질의(화면과 서버 첫 쪽이 같은 함수) ─────────────────────────── */

const GROUPS = [
  {
    rootCategoryId: "r-office",
    rootCategoryName: "사무용품",
    itemCount: 10,
    children: [
      { categoryId: "c-paper", categoryName: "복사용지", itemCount: 5 },
      { categoryId: null, categoryName: "이름만", itemCount: 1 },
    ],
  },
  { rootCategoryId: null, rootCategoryName: null, itemCount: 2, children: [] },
  { rootCategoryId: "r-lab", rootCategoryName: " 시약 ", itemCount: 3, children: [] },
];
const CHIPS = [{ code: "women", label: "여성기업" }];
const INDEX = { groups: GROUPS, programChips: CHIPS, reactionsEnabled: false };

/**
 * main(7ea4cd0) 의 `Shop.tsx` 가 첫 상태와 첫 조회 질의를 만들던 식 그대로 — 함수로 옮긴 뒤에도 질의가 한 글자도 다르지
 * 않은지 견주는 기준이다(목록 API 가 받는 조건이 바뀌면 화면이 다른 상품을 보인다).
 */
function mainFirstQuery(query, { groups, programChips, reactionsEnabled }) {
  const ALL = "전체";
  const OTHER = "기타";
  const MANDATORY = "의무구매";
  const hasMandatory = programChips.length > 0;
  const initialProgram = query.program;
  const initialProgramLabel = programChips.find(program => program.code === initialProgram)?.label ?? ALL;
  const opensMandatory = hasMandatory && Boolean(initialProgram);
  const sortOrder = query.sort && (query.sort !== "reorder" || reactionsEnabled) ? query.sort : "recommended";
  const categoryFrom = q => {
    const group = groups.find(item => (item.rootCategoryName?.trim() || OTHER) === q.cat);
    if (!group) return { root: ALL, leaf: ALL };
    const hasLeaf = group.children.some(child => child.categoryName?.trim() === q.sub);
    return { root: q.cat, leaf: hasLeaf ? q.sub : ALL };
  };
  const activeRoot = opensMandatory ? MANDATORY : categoryFrom(query).root;
  const activeLeaf = opensMandatory ? initialProgramLabel : categoryFrom(query).leaf;
  const activeGroup = groups.find(group => (group.rootCategoryName?.trim() || OTHER) === activeRoot);

  const params = new URLSearchParams();
  if (query.q.trim()) params.set("q", query.q.trim());
  if (sortOrder !== "recommended") params.set("sort", sortOrder);
  const leaf =
    activeRoot !== ALL && activeLeaf !== ALL
      ? activeGroup?.children.find(child => (child.categoryName?.trim() || "") === activeLeaf)
      : undefined;
  if (activeRoot === MANDATORY) {
    const program = programChips.find(chip => chip.label === activeLeaf);
    params.set("program", program?.code ?? "any");
  } else if (leaf?.categoryId) params.set("categoryId", leaf.categoryId);
  else if (activeGroup?.rootCategoryId) params.set("rootCategoryId", activeGroup.rootCategoryId);
  params.set("limit", "120");
  params.set("offset", "0");
  return params.toString();
}

const ADDRESSES = [
  "",
  "q=복사용지",
  "q=%20풀%20",
  "cat=사무용품",
  "cat=사무용품&sub=복사용지",
  "cat=사무용품&sub=이름만",
  "cat=사무용품&sub=없는소분류",
  "cat=없는분류&sub=복사용지",
  "cat=기타",
  "cat=시약",
  "program=women",
  "program=unknown",
  "program=any&cat=사무용품",
  "sort=price_asc",
  "sort=name&q=볼펜&cat=사무용품&sub=복사용지",
  "sort=reorder",
  "sort=cheapest",
];

test("주소 → 첫 조회 질의 — 함수로 옮긴 뒤에도 main 화면이 만들던 질의와 한 글자도 같다", () => {
  for (const reactionsEnabled of [false, true]) {
    for (const programChips of [CHIPS, []]) {
      const index = { groups: GROUPS, programChips, reactionsEnabled };
      for (const address of ADDRESSES) {
        const query = readListQuery(new URLSearchParams(address));
        assert.equal(firstPageQuery(query, index), mainFirstQuery(query, index), `${address} (반응 ${reactionsEnabled}, 칩 ${programChips.length})`);
      }
    }
  }
});

test("조건 없는 주소의 첫 쪽은 «전체» 120건 — 서버가 색인을 기다리지 않고 바로 부르는 질의와 같다", () => {
  const plain = listPageQuery({ q: "", root: "전체", leaf: "전체", sort: "" }, { groups: [], programChips: [] }, 0);
  assert.equal(plain, "limit=120&offset=0");
  assert.equal(firstPageQuery(readListQuery(new URLSearchParams("")), INDEX), plain);
  // 없는 분류는 «전체» 로 열린다 — 그때도 같은 질의라 화면이 다시 부르지 않는다
  assert.equal(firstPageQuery(readListQuery(new URLSearchParams("cat=없는분류")), INDEX), plain);
});

test("찜만 보기는 서버가 첫 쪽을 그리지 않는다(id 가 브라우저에만 있다)", () => {
  assert.equal(firstPageQuery(readListQuery(new URLSearchParams("wish=1&cat=사무용품")), INDEX), null);
});

test("칸 고르기 — 의무구매가 분류보다 먼저, 모르는 제도는 그 칸의 «전체», 칩이 없으면 의무구매 칸이 없다", () => {
  assert.deepEqual(listSelection(readListQuery(new URLSearchParams("program=women&cat=사무용품")), INDEX), {
    root: "의무구매",
    leaf: "여성기업",
    sort: "",
  });
  assert.deepEqual(listSelection(readListQuery(new URLSearchParams("program=zzz")), INDEX), { root: "의무구매", leaf: "전체", sort: "" });
  assert.deepEqual(
    listSelection(readListQuery(new URLSearchParams("program=women&cat=사무용품&sub=복사용지")), { ...INDEX, programChips: [] }),
    { root: "사무용품", leaf: "복사용지", sort: "" },
  );
  // «기관 재구매순» 은 반응 스위치가 켜졌을 때만
  assert.equal(listSelection(readListQuery(new URLSearchParams("sort=reorder")), INDEX).sort, "");
  assert.equal(listSelection(readListQuery(new URLSearchParams("sort=reorder")), { ...INDEX, reactionsEnabled: true }).sort, "reorder");
});

test("더 보기 질의 — 같은 조건에서 offset 만 바뀐다", () => {
  const state = { q: "볼펜", root: "사무용품", leaf: "복사용지", sort: "price_desc" };
  assert.equal(listPageQuery(state, INDEX, 120), "q=%EB%B3%BC%ED%8E%9C&sort=price_desc&categoryId=c-paper&limit=120&offset=120");
});

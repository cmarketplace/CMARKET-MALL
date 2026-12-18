// 상품 목록 조건 ↔ 주소 — `node --test src/lib/list-query.test.mjs`
import { test } from "node:test";
import assert from "node:assert/strict";

const { readListQuery, withListQuery } = await import("./list-query.ts");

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

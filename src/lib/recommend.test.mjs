// 장바구니 «추천 상품» 차례 — `node --test src/lib/recommend.test.mjs`
import { test } from "node:test";
import assert from "node:assert/strict";

const { rankRecommendations } = await import("./recommend.ts");

const item = (id, categoryGroup, categoryId) => ({ id, categoryGroup, categoryId });

// 받아 둔 후보(추천순)
const POOL = [
  item("gift", "명절·선물", "cat:gift"),
  item("toner", "사무용품", "cat:toner"),
  item("mask", "위생·청소", "cat:ppe"),
  item("postit", "사무용품", "cat:pen"),
  item("cup", "위생·청소", "cat:cup"),
  item("pen", "사무용품", "cat:pen"),
];

const ids = result => result.items.map(entry => entry.id);

test("장바구니가 비면 추천순 그대로", () => {
  const result = rankRecommendations(POOL);
  assert.deepEqual(ids(result), POOL.map(entry => entry.id));
  assert.equal(result.related, 0);
});

test("같은 소분류 → 같은 대분류 → 나머지, 같은 점수끼리는 추천순", () => {
  const result = rankRecommendations(POOL, { relatedTo: [item("pen", "사무용품", "cat:pen")] });
  assert.deepEqual(ids(result), ["postit", "toner", "gift", "mask", "cup"]);
  assert.equal(result.related, 2);
});

test("담은 상품과 빼라는 상품은 추천에 없다", () => {
  const result = rankRecommendations(POOL, {
    relatedTo: [item("mask", "위생·청소", "cat:ppe")],
    excludeIds: ["gift"],
  });
  assert.deepEqual(ids(result), ["cup", "toner", "postit", "pen"]);
  assert.equal(result.related, 1);
});

test("분류 값이 빈 줄은 «같은 분류» 로 치지 않는다", () => {
  const old = { id: "old" }; // 예전에 담겨 분류 칸이 없는 줄
  const blank = item("blank", "", "");
  const result = rankRecommendations([blank, ...POOL], { relatedTo: [old, item("x", " ", "")] });
  assert.equal(result.related, 0);
  assert.equal(result.items[0].id, "blank");
});

test("개수 상한", () => {
  const result = rankRecommendations(POOL, { relatedTo: [item("pen", "사무용품", "cat:pen")], limit: 2 });
  assert.deepEqual(ids(result), ["postit", "toner"]);
  assert.equal(result.related, 2);
  assert.equal(rankRecommendations(POOL, { limit: 0 }).items.length, 0);
});

// 우체국 순위 목록의 숫자·문구 — `npm test` (node --test, 의존성 없음).
import { test } from "node:test";
import assert from "node:assert/strict";

const { shelfStatText, shelfTabLabel, toDay, toShelfStats } = await import("./shelf-ranking.ts");

const ROW = { itemId: "a", orgCount: 30, buyCount: 80, quantity: 18955, unit: "개", quantityPartial: false };

test("숫자가 온전한 줄만 품목 id 로 찾는다", () => {
  const stats = toShelfStats([ROW, { ...ROW, itemId: "b", orgCount: 0 }, { ...ROW, itemId: 3 }, null, "x"]);
  assert.deepEqual(Object.keys(stats), ["a"]);
});

test("세모가 숫자를 안 주면 빈 표", () => {
  for (const raw of [undefined, null, {}, "[]"]) assert.deepEqual(toShelfStats(raw), {});
  assert.equal(shelfStatText("postal_frequent", undefined), null);
});

test("근거 문구 — 많이 산 목록은 수량, 나머지는 횟수", () => {
  const { a } = toShelfStats([ROW]);
  assert.equal(shelfStatText("postal_frequent", a), "우체국\u00a030곳 · 80회 구매");
  assert.equal(shelfStatText("postal_yearend", a), "우체국\u00a030곳 · 80회 구매");
  assert.equal(shelfStatText("postal_most", a), "18,955개 · 우체국\u00a030곳");
});

test("다른 단위를 빼고 셌으면 «이상», 단위를 모르면 횟수로", () => {
  const { a } = toShelfStats([{ ...ROW, quantityPartial: true }]);
  assert.equal(shelfStatText("postal_most", a), "18,955개 이상 · 우체국\u00a030곳");
  const unknown = toShelfStats([{ ...ROW, unit: "?" }]).a;
  assert.equal(shelfStatText("postal_most", unknown), "우체국\u00a030곳 · 80회 구매");
});

test("단추 이름은 세모 제목에서 만든다(해가 바뀌면 저절로 따라간다)", () => {
  assert.equal(shelfTabLabel("우체국이 올해 연말에 산 제품"), "올해 연말에 산");
  assert.equal(shelfTabLabel("우체국이 지난 연말에 산 제품"), "지난 연말에 산");
  assert.equal(shelfTabLabel("우체국이 가장 많이 산 제품"), "가장 많이 산");
  assert.equal(shelfTabLabel("다른 제목"), "다른 제목");
});

test("날짜는 YYYY-MM-DD 만", () => {
  assert.equal(toDay("2026-12-17"), "2026-12-17");
  for (const raw of ["2026.12.17", "", null, 20261217]) assert.equal(toDay(raw), null);
});

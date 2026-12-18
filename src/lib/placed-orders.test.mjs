// 방금 낸 주문의 손 기록 — `node --test src/lib/placed-orders.test.mjs` (window 가 없어 메모리로 돈다)
import { test } from "node:test";
import assert from "node:assert/strict";

const { rememberPlacedOrder, findPlacedOrder, takeItemsToClear } = await import("./placed-orders.ts");

test("적은 주문은 찾을 수 있고, 장바구니에서 뺄 품목은 한 번만 준다", () => {
  rememberPlacedOrder("CP1", ["a", "b", "a"]);
  assert.deepEqual(findPlacedOrder("CP1")?.itemIds, ["a", "b"]);
  assert.equal(findPlacedOrder("NOPE"), null);

  assert.deepEqual(takeItemsToClear("CP1"), ["a", "b"]);
  // 새로고침·뒤로 가기로 다시 열어도 또 빼지 않는다 — 그 사이 다시 담은 같은 품목을 지키려고
  assert.deepEqual(takeItemsToClear("CP1"), []);
  // 뺀 뒤에도 «방금 낸 주문» 이라는 사실은 남는다(조회 실패 화면이 «접수됨» 을 말한다)
  assert.notEqual(findPlacedOrder("CP1"), null);
  assert.deepEqual(takeItemsToClear("NOPE"), []);
});

test("최근 다섯 건만 든다", () => {
  for (let i = 0; i < 7; i++) rememberPlacedOrder(`K${i}`, [`i${i}`]);
  assert.equal(findPlacedOrder("K0"), null);
  assert.equal(findPlacedOrder("K1"), null);
  assert.notEqual(findPlacedOrder("K2"), null);
  assert.notEqual(findPlacedOrder("K6"), null);
});

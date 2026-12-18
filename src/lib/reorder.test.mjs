// 우리 기관 재주문 — `node --test src/lib/reorder.test.mjs` (의존성 없음)
// 지난번 수량은 «취소되지 않은 가장 최근 주문» 의 것이고, 담기는 더하지 않고 그 수량으로 맞춘다.
import { test } from "node:test";
import assert from "node:assert/strict";

const { detectRepeats, reorderStep, reorderNotice, quantityLabel } = await import("./reorder.ts");

const item = (itemId, quantity, unit = "박스", name = itemId) => ({
  seq: 1, itemId, name, spec: null, unit, quantity, unitPrice: 1000, offerId: null, supplierName: null,
});
const order = (createdAt, items, status = "SETTLED") => ({ orderNo: createdAt, status, createdAt, items });

test("두 번 이상 산 품목만, 지난번 수량·단위는 가장 최근 주문에서", () => {
  // 목록은 최신순으로 오지만 순서에 기대지 않는다
  const rows = detectRepeats([
    order("2026-12-13T00:00:00Z", [item("a4", 10), item("pen", 4, "다스")]),
    order("2026-10-18T00:00:00Z", [item("a4", 7, "권", "옛 이름"), item("once", 1)]),
    order("2026-11-17T00:00:00Z", [item("a4", 12), item("pen", 5, "다스")]),
  ]);
  assert.deepEqual(rows.map(row => [row.itemId, row.count, row.lastQuantity, row.unit]), [
    ["a4", 3, 10, "박스"],
    ["pen", 2, 4, "다스"],
  ]);
  assert.equal(rows[0].name, "a4"); // 이름도 최근 주문의 것
  assert.equal(rows[0].intervalDays, 28); // 10-18 → 12-13, 56일 / 2번
});

test("취소된 주문은 세지도, 지난번 수량으로 쓰지도 않는다", () => {
  const rows = detectRepeats([
    order("2026-12-15T00:00:00Z", [item("a4", 99)], "CANCELED"),
    order("2026-12-01T00:00:00Z", [item("a4", 10)]),
    order("2026-11-01T00:00:00Z", [item("a4", 8)]),
    order("2026-10-01T00:00:00Z", [item("toner", 2)], "CANCELED"),
    order("2026-09-01T00:00:00Z", [item("toner", 2)]),
  ]);
  assert.deepEqual(rows.map(row => [row.itemId, row.count, row.lastQuantity]), [["a4", 2, 10]]);
});

test("많이 산 순으로 다섯 개까지", () => {
  const orders = [1, 2, 3].map(day =>
    order(`2026-12-0${day}T00:00:00Z`, ["a", "b", "c", "d", "e", "f"].slice(0, day === 3 ? 1 : 6).map(id => item(id, 1))),
  );
  const rows = detectRepeats(orders);
  assert.equal(rows.length, 5);
  assert.equal(rows[0].itemId, "a");
  assert.equal(rows[0].count, 3);
});

test("담기는 더하지 않고 지난번 수량으로 맞춘다", () => {
  assert.deepEqual(reorderStep(null, 10), { kind: "add", quantity: 10 });
  assert.deepEqual(reorderStep(0, 10), { kind: "add", quantity: 10 });
  assert.deepEqual(reorderStep(3, 10), { kind: "set", quantity: 10, previous: 3 });
  assert.deepEqual(reorderStep(30, 10), { kind: "set", quantity: 10, previous: 30 });
  // 두 번 눌러도 두 배가 되지 않는다
  assert.deepEqual(reorderStep(10, 10), { kind: "same", quantity: 10 });
  // 이상한 수량은 1개 이상 정수로
  assert.deepEqual(reorderStep(null, 0), { kind: "add", quantity: 1 });
  assert.deepEqual(reorderStep(null, 2.7), { kind: "add", quantity: 2 });
});

test("알림은 몇 개가 담겼는지, 바뀌었으면 무엇이 바뀌었는지 말한다", () => {
  assert.equal(quantityLabel(1200, "개"), "1,200개");
  assert.equal(quantityLabel(3, null), "3개");
  assert.equal(reorderNotice({ kind: "add", quantity: 10 }, "박스"), "장바구니에 10박스를 담았습니다.");
  assert.equal(reorderNotice({ kind: "add", quantity: 3 }, "통"), "장바구니에 3통을 담았습니다.");
  assert.equal(
    reorderNotice({ kind: "set", quantity: 10, previous: 3 }, "박스"),
    "장바구니에 있던 3박스를 지난번 수량 10박스로 바꿨습니다.",
  );
  assert.equal(
    reorderNotice({ kind: "set", quantity: 4, previous: 1 }, "병"),
    "장바구니에 있던 1병을 지난번 수량 4병으로 바꿨습니다.",
  );
  // ㄹ 받침 뒤는 «로»
  assert.equal(reorderNotice({ kind: "set", quantity: 2, previous: 1 }, "롤"), "장바구니에 있던 1롤을 지난번 수량 2롤로 바꿨습니다.");
  assert.equal(reorderNotice({ kind: "same", quantity: 2 }, null), "이미 장바구니에 2개가 담겨 있습니다.");
});

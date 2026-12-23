// 잘못 누르면 돈과 주문이 바뀌던 곳(대표 12-24) — 주문 취소·구매확정·업체 거절·절감액 계산. `npm test`.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { cancelAsk } = await import("./cancel-ask.ts");
const { confirmEffect, partToAnswer } = await import("./order-parts.ts");
const { productCustomerPrice } = await import("./offer-pricing.ts");
const { countedProduct, needsCheck, savingsSummary } = await import("./savings.ts");

const order = (over = {}) => ({
  items: [{ name: "장갑" }, { name: "비커" }],
  totalPayable: 73_500,
  paymentMethod: "POINT",
  supplierCount: 2,
  ...over,
});

test("주문 취소: 업체가 여럿이면 «전체» 라고 말하고, 돌아올 금액과 곳을 보인다", () => {
  const ask = cancelAsk(order());
  assert.equal(ask.label, "주문 전체 취소");
  assert.match(ask.question, /업체 2곳/);
  assert.equal(ask.items, "장갑 외 1종");
  assert.match(ask.refund, /73,500원이 .*포인트/);
});

test("주문 취소: 후불이면 돌려받을 돈이 없다고 말한다", () => {
  const ask = cancelAsk(order({ supplierCount: 1, paymentMethod: null, items: [{ name: "장갑" }] }));
  assert.equal(ask.label, "주문 취소");
  assert.equal(ask.items, "장갑");
  assert.match(ask.refund, /돌려받을 돈은 없어요/);
});

test("구매확정: 직접 구매는 보낼 금액을 말한다", () => {
  assert.match(confirmEffect(true, 225_500), /225,500원을 보낼 차례/);
  assert.doesNotMatch(confirmEffect(false, 225_500), /보낼 차례/);
});

test("답할 업체 칸: 변경 제안이 먼저, 다음이 거절, 없으면 null", () => {
  const declined = { unitId: "u1", status: "PENDING", declineRequest: { reason: "재고 없음" } };
  const changing = { unitId: "u2", status: "ACCEPTED", change: { changeId: "c1" } };
  const plain = { unitId: "u3", status: "PENDING", declineRequest: null };
  assert.equal(partToAnswer({ supplierParts: [plain, declined] }).unitId, "u1");
  assert.equal(partToAnswer({ supplierParts: [declined, changing] }).unitId, "u2");
  assert.equal(partToAnswer({ supplierParts: [plain] }), null);
  assert.equal(partToAnswer({}), null);
});

test("절감액: 이름이 다른 줄은 «같은 상품이에요» 를 눌러야 합계와 담기에 들어간다", () => {
  const product = (id, name) => ({ id, name, basePrice: 1_000, unit: "개" });
  const row = (name) => ({ name, spec: "", quantity: 2, unitPrice: 5_000 });
  const same = { row: row("복사용지 A4"), candidates: [product("p1", "복사용지 A4")], chosen: "p1", confirmed: false };
  const other = { row: row("볼펜 검정"), candidates: [product("p2", "수성 사인펜 빨강")], chosen: "p2", confirmed: false };

  assert.equal(needsCheck(same), false);
  assert.equal(needsCheck(other), true);
  assert.equal(countedProduct(other), null);
  const before = savingsSummary([same, other]);
  assert.deepEqual([before.matched, before.waiting, before.before], [1, 1, 10_000]);
  assert.equal(before.saving, 10_000 - productCustomerPrice(same.candidates[0]) * 2);

  const after = savingsSummary([same, { ...other, confirmed: true }]);
  assert.deepEqual([after.matched, after.waiting, after.before], [2, 0, 20_000]);
  // «비교에서 빼기» 는 확인할 것도 없다
  assert.equal(needsCheck({ ...other, chosen: null }), false);
});

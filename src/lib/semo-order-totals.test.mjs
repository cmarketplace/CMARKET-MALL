// 세모 주문 금액 칸 → 몰 주문 칸 — `npm test` (node --test, 의존성 없음).
import { test } from "node:test";
import assert from "node:assert/strict";

const { mallOrderTotals } = await import("./semo-order-totals.ts");
const { amountRows } = await import("./cart-amounts.ts");

test("배송비가 든 세모 주문 — totalSupply 에서 배송비를 빼서 옮기고, 요약 세 줄 합 = 총액(SEMO #2200)", () => {
  // 시험 표 «한 묶음 섞임 — 1만 + 3만, 3,000»: 세모 totalSupply = 상품 40,000 + 배송비 3,000
  const semo = { totalSupply: 43_000, totalVat: 1_075, totalPayable: 44_075, shippingSupply: 3_000, shippingTaxFree: 2_250 };
  const mall = mallOrderTotals(semo);
  assert.deepEqual(mall, { totalSupply: 40_000, totalShipping: 3_000, shippingTaxFree: 2_250, shippingPayable: null, totalVat: 1_075, totalPayable: 44_075 });
  const rows = amountRows(
    { supply: mall.totalSupply, shipping: mall.totalShipping, vat: mall.totalVat, total: mall.totalPayable },
    { shippingTaxFree: mall.shippingTaxFree },
  );
  assert.deepEqual(rows.map(r => [r.key, r.text]), [
    ["supply", "40,000원"],
    ["vat", "1,000원"],
    ["shipping", "3,075원(부가세 포함)"],
  ]);
  assert.equal(rows.reduce((s, r) => s + r.amount, 0), 44_075);
});

test("배송비가 없는 세모 주문(옛 주문·배송조건 없음) — 받은 그대로", () => {
  assert.deepEqual(mallOrderTotals({ totalSupply: 20_000, totalVat: 2_000, totalPayable: 22_000 }), {
    totalSupply: 20_000,
    totalShipping: 0,
    shippingTaxFree: null,
    shippingPayable: null,
    totalVat: 2_000,
    totalPayable: 22_000,
  });
  // 스텁처럼 totalShipping 을 따로 주는 모양도 그대로
  assert.equal(mallOrderTotals({ totalSupply: 20_000, totalVat: 2_300, totalPayable: 25_300, totalShipping: 3_000 }).totalShipping, 3_000);
});

test("배송비가 무료 묶음뿐인 주문(shippingSupply 0) — 공급가액 그대로, 배송비 0", () => {
  assert.deepEqual(mallOrderTotals({ totalSupply: 45_455, totalVat: 4_545, totalPayable: 50_000, shippingSupply: 0 }), {
    totalSupply: 45_455,
    totalShipping: 0,
    shippingTaxFree: 0,
    shippingPayable: null,
    totalVat: 4_545,
    totalPayable: 50_000,
  });
});

test("포함가 배송비 주문 — 세모 shippingPayable(3,000)을 배송비 줄로, 공급가액은 배송비 공급가액(2,727)을 뺀 값", () => {
  // 과세 포함가 상품 22,000 + 포함가 배송비 3,000(대표 12-19): 세모 totalSupply 22,727 = 상품 20,000 + 배송비 2,727
  const mall = mallOrderTotals({ totalSupply: 22_727, totalVat: 2_273, totalPayable: 25_000, shippingSupply: 2_727, shippingTaxFree: 0, shippingPayable: 3_000 });
  assert.equal(mall.totalSupply, 20_000);
  assert.equal(mall.shippingPayable, 3_000);
  const rows = amountRows(
    { supply: mall.totalSupply, shipping: mall.totalShipping, vat: mall.totalVat, total: mall.totalPayable, shippingPayable: mall.shippingPayable },
    { shippingTaxFree: mall.shippingTaxFree },
  );
  assert.deepEqual(rows.map(r => [r.key, r.text]), [
    ["supply", "20,000원"],
    ["vat", "2,000원"],
    ["shipping", "3,000원(부가세 포함)"],
  ]);
});

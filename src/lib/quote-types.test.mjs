// 세모 견적 줄 → 몰 줄 단가 칸 — `npm test` (node --test, 의존성 없음).
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { quoteLinePricing } = await import("./quote-types.ts");
const { calculateCartAmounts } = await import("./cart-amounts.ts");

const total = (line, quantity) => calculateCartAmounts([{ ...quoteLinePricing(line), quantity }]).total;

test("포함가로 잠근 과세 줄은 포함가로 합계를 낸다", () => {
  const line = { unitPrice: 6_000, priceTaxType: "INCLUSIVE", taxCategory: "TAXABLE" };
  assert.deepEqual(quoteLinePricing(line), { unitPrice: 5_455, unitGrossPrice: 6_000, taxFree: false });
  assert.equal(total(line, 100), 600_000);
});

test("포함가로 잠긴 면세 줄은 1.1 로 나누지 않는다 — 98,200원은 98,200원", () => {
  for (const taxCategory of ["EXEMPT", "ZERO_RATED"]) {
    const line = { unitPrice: 98_200, priceTaxType: "INCLUSIVE", taxCategory };
    assert.deepEqual(quoteLinePricing(line), { unitPrice: 98_200, unitGrossPrice: null, taxFree: true });
    assert.equal(total(line, 1), 98_200);
    assert.equal(total(line, 3), 294_600);
  }
});

test("별도가 줄은 그대로, 축·구분이 없으면 별도·과세(옛 견적서)", () => {
  assert.deepEqual(quoteLinePricing({ unitPrice: 6_273, priceTaxType: "EXCLUSIVE", taxCategory: "TAXABLE" }), {
    unitPrice: 6_273,
    unitGrossPrice: null,
    taxFree: false,
  });
  assert.deepEqual(quoteLinePricing({ unitPrice: 6_273 }), { unitPrice: 6_273, unitGrossPrice: null, taxFree: false });
  assert.equal(total({ unitPrice: 7_000, priceTaxType: "EXCLUSIVE", taxCategory: "EXEMPT" }, 2), 14_000);
});

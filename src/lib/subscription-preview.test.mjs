// 정기배송 미리보기 = 세모 회차 예상 결제액 — `npm test` (node --test, 의존성 없음).
// 세모 `estimateSubscription`(open-mall-subscription.ts)은 인원당 줄(수량 = 인원)·기본료 줄(수량 1)로
// `calculateStorefrontOrderAmounts` 를 돌린다. #2162 뒤에는 포함가 오퍼가 unitPrice = 포함가 · INCLUSIVE 로 온다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { previewSubscription, monthlyPayableOf } = await import("./subscription-types.ts");

/** 세모 `calculateStorefrontOrderAmounts` 를 옮긴 것(cart-amounts.test.mjs 의 semoOrderAmounts 와 같다) */
function semoOrderAmounts(lines) {
  const sum = ls => ls.reduce((s, l) => s + l.quantity * l.salePrice, 0);
  const taxable = lines.filter(l => l.taxCategory === "TAXABLE");
  const exemptSupply = sum(lines.filter(l => l.taxCategory !== "TAXABLE"));
  const exSupply = Math.round(sum(taxable.filter(l => l.priceTaxType === "EXCLUSIVE")));
  const exVat = Math.round(exSupply * 0.1);
  const inTotal = Math.round(sum(taxable.filter(l => l.priceTaxType === "INCLUSIVE")));
  const inSupply = Math.floor((20 * inTotal + 11) / 22);
  const supply = exSupply + inSupply + Math.round(exemptSupply);
  const vat = exVat + (inTotal - inSupply);
  return { supply, vat, payable: supply + vat };
}

/** 세모 `estimateSubscription` 을 옮긴 것 */
function semoEstimate(plan, people, frequency) {
  const lines = [{ offer: plan.perPerson, quantity: people }];
  if (plan.baseFee) lines.push({ offer: plan.baseFee, quantity: 1 });
  const a = semoOrderAmounts(
    lines.map(({ offer, quantity }) => ({
      quantity,
      salePrice: offer.unitPrice,
      priceTaxType: offer.priceTaxType,
      taxCategory: offer.taxCategory,
    })),
  );
  return { cycleSupply: a.supply, cycleVat: a.vat, cyclePayable: a.payable, monthly: a.payable * frequency.multiplier };
}

const FREQUENCIES = [
  { label: "주 1회", multiplier: 4, intervalDays: 7 },
  { label: "격주", multiplier: 2, intervalDays: 14 },
  { label: "월 1회", multiplier: 1, intervalDays: null },
];
const AXES = ["EXCLUSIVE", "INCLUSIVE"];
const CATEGORIES = ["TAXABLE", "EXEMPT", "ZERO_RATED"];

test("별도·포함·면세 플랜 × 인원 × 주기 — 몰 미리보기 = 세모 회차 예상(1원까지)", () => {
  let seed = 9;
  const rand = n => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  let checked = 0;
  for (let i = 0; i < 40_000; i += 1) {
    const offerOf = () => ({
      offeringId: `o${rand(1e6)}`,
      itemId: "i",
      name: "n",
      unitPrice: 1 + rand(200_000),
      priceTaxType: AXES[rand(2)],
      taxCategory: CATEGORIES[rand(6) === 0 ? 1 + rand(2) : 0],
    });
    const plan = { perPerson: offerOf(), baseFee: rand(2) ? offerOf() : null, frequencies: FREQUENCIES };
    const people = 1 + rand(500);
    const frequencyIndex = rand(3);
    const mall = previewSubscription(plan, people, frequencyIndex);
    const semo = semoEstimate(plan, people, FREQUENCIES[frequencyIndex]);
    if (
      mall.cycleSupply !== semo.cycleSupply ||
      mall.cycleVat !== semo.cycleVat ||
      mall.cyclePayable !== semo.cyclePayable ||
      mall.monthlyPayable !== semo.monthly
    ) {
      assert.fail(`${JSON.stringify({ plan, people, frequencyIndex })}: 몰 ${JSON.stringify(mall)} ≠ 세모 ${JSON.stringify(semo)}`);
    }
    checked += 1;
  }
  assert.equal(checked, 40_000);
});

test("면세인데 INCLUSIVE 인 줄은 ÷1.1 하지 않는다 — 98,200원 × 3명 = 294,600원", () => {
  const plan = {
    perPerson: { offeringId: "a", itemId: "i", name: "n", unitPrice: 98200, priceTaxType: "INCLUSIVE", taxCategory: "EXEMPT" },
    baseFee: null,
    frequencies: FREQUENCIES,
  };
  const preview = previewSubscription(plan, 3, 2);
  assert.deepEqual(preview, { cycleSupply: 294600, cycleVat: 0, cyclePayable: 294600, monthlyPayable: 294600 });
});

test("포함가 6,000원 × 1명 — 6,001원이 아니라 6,000원(예전 ×1.1 어림이면 6,600원)", () => {
  const plan = {
    perPerson: { offeringId: "a", itemId: "i", name: "n", unitPrice: 6000, priceTaxType: "INCLUSIVE", taxCategory: "TAXABLE" },
    baseFee: null,
    frequencies: FREQUENCIES,
  };
  assert.equal(previewSubscription(plan, 1, 2).cyclePayable, 6000);
});

test("단가 없는 오퍼가 있으면 미리보기 없음", () => {
  const offer = { offeringId: "a", itemId: "i", name: "n", unitPrice: 1000, priceTaxType: "EXCLUSIVE", taxCategory: "TAXABLE" };
  assert.equal(previewSubscription({ perPerson: { ...offer, unitPrice: null }, baseFee: null, frequencies: FREQUENCIES }, 3, 0), null);
  assert.equal(previewSubscription({ perPerson: offer, baseFee: { ...offer, unitPrice: null }, frequencies: FREQUENCIES }, 3, 0), null);
});

test("내 구독의 월 예상(부가세 포함) = 세모 회차 예상 결제액 × 배수", () => {
  assert.equal(monthlyPayableOf({ estimate: { cyclePayable: 33000 }, frequency: { multiplier: 4 } }), 132000);
  assert.equal(monthlyPayableOf({ estimate: { cyclePayable: null }, frequency: { multiplier: 4 } }), null);
});

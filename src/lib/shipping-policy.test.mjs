// 배송조건 계산 — `npm test` (node --test, 의존성 없음).
// 시험 표 `shipping-policy.cases.json` 은 세모 주문·견적 금액 시험과 같이 쓴다(CTO 창, 2026-12-19) — 표를 바꾸면 세모에도 보낸다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { calculateCartAmounts, supplyFromGross } = await import("./cart-amounts.ts");
const { groupShipping, shippingFeeFor, shippingPolicyTypeOf, returnFeeFor, shippingPartsOf } = await import("./shipping-policy.ts");
const table = JSON.parse(readFileSync(new URL("./shipping-policy.cases.json", import.meta.url), "utf8"));

/** 세모 줄 → 몰 금액 줄(`cart-amounts.ts`). 면세는 축과 무관하게 판매가 그대로(세모와 같음) */
function toAmountLine(line) {
  const taxFree = line.taxCategory === "EXEMPT" || line.taxCategory === "ZERO_RATED";
  if (!taxFree && line.priceTaxType === "INCLUSIVE") {
    return { unitPrice: supplyFromGross(line.salePrice), unitGrossPrice: line.salePrice, quantity: line.quantity };
  }
  return { unitPrice: line.salePrice, quantity: line.quantity, taxFree };
}

/** 표의 조건 → 오퍼 배송조건 칸 */
function toTerms(policy, policyId) {
  return {
    shippingPolicyId: policyId ?? null,
    shippingPolicyType: policy?.type ?? null,
    shippingFee: policy?.shippingFee ?? (policy?.type === "FREE" ? 0 : null),
    shippingFeeGross: policy?.shippingFeeGross ?? null,
    freeShippingOver: policy?.freeShippingOver ?? null,
    shippingPerQuantity: policy?.perQuantity ?? null,
  };
}

export function computeCase(c) {
  const inputs = c.lines.map(line => {
    const key = `${line.supplierId}|${line.shippingPolicyId ?? ""}`;
    return { supplier: line.supplierId, terms: toTerms(c.policies[key], line.shippingPolicyId), line: toAmountLine(line), item: line };
  });
  const groups = groupShipping(inputs);
  const parts = shippingPartsOf(groups);
  const amounts = calculateCartAmounts(inputs.map(i => i.line), { shippingParts: parts });
  return {
    goodsSupply: amounts.supply,
    shipping: amounts.shipping,
    shippingTaxFree: parts.taxFree,
    shippingPayable: amounts.shippingPayable,
    vat: amounts.vat,
    total: amounts.total,
    groups: groups.map(g => ({ key: g.key, goodsGross: g.goodsGross, quantity: g.quantity, shippingFee: g.shippingFee, shippingTaxFree: g.shippingTaxFree })),
  };
}

for (const c of table.cases) {
  test(`시험 표 — ${c.name}`, () => {
    const got = computeCase(c);
    assert.equal(got.goodsSupply + got.shipping + got.vat, got.total);
    if (c.expected) assert.deepEqual(got, c.expected);
    else console.log("expected 없음 —", c.name, JSON.stringify(got));
  });
}

test("유형 — 세모가 안 실으면 값으로(없음 · 무료 · 고정 · N원 이상 무료 · 수량별)", () => {
  assert.equal(shippingPolicyTypeOf({ shippingFee: null, freeShippingOver: null }), null);
  assert.equal(shippingPolicyTypeOf({ shippingFee: 0, freeShippingOver: null }), "FREE");
  assert.equal(shippingPolicyTypeOf({ shippingFee: 3_000, freeShippingOver: null }), "FIXED");
  assert.equal(shippingPolicyTypeOf({ shippingFee: 3_000, freeShippingOver: 50_000 }), "FREE_OVER");
  assert.equal(shippingPolicyTypeOf({ shippingFee: null, freeShippingOver: null, shippingPerQuantity: { every: 5, fee: 1_000 } }), "PER_QUANTITY");
  assert.equal(shippingPolicyTypeOf({ shippingFee: 3_000, freeShippingOver: 50_000, shippingPolicyType: "FIXED" }), "FIXED");
});

test("수량별 — ⌈수량 ÷ every⌉ × fee, 0개는 0, 조건이 깨졌으면 고정 배송비로", () => {
  const terms = { shippingPolicyType: "PER_QUANTITY", shippingFee: null, freeShippingOver: null, shippingPerQuantity: { every: 10, fee: 2_000 } };
  assert.deepEqual([0, 1, 10, 11, 20, 21].map(q => shippingFeeFor(terms, { goodsGross: 0, quantity: q })), [0, 2_000, 2_000, 4_000, 4_000, 6_000]);
  assert.equal(shippingFeeFor({ ...terms, shippingPerQuantity: null, shippingFee: 3_000 }, { goodsGross: 0, quantity: 30 }), 3_000);
});

test("반품비 — 처음 배송이 무료였으면 업체가 정한 값, 없으면 기본 값 · 포함가가 있으면 포함가 · 반품비가 없으면 null", () => {
  const base = { shippingFee: 3_000, freeShippingOver: null };
  assert.deepEqual(returnFeeFor({ ...base, returnFee: 3_000, returnFeeFreeShipping: 6_000 }, false), { amount: 3_000, includesVat: false });
  assert.deepEqual(returnFeeFor({ ...base, returnFee: 3_000, returnFeeFreeShipping: 6_000 }, true), { amount: 6_000, includesVat: false });
  assert.deepEqual(returnFeeFor({ ...base, returnFee: 3_000 }, true), { amount: 3_000, includesVat: false });
  assert.equal(returnFeeFor(base, true), null);
  // 포함가 3,000·6,000(대표 12-19) — 옛 공급가액 칸(2,727·5,455)보다 먼저
  const gross = { ...base, returnFee: 2_727, returnFeeFreeShipping: 5_455, returnFeeGross: 3_000, returnFeeFreeShippingGross: 6_000 };
  assert.deepEqual(returnFeeFor(gross, false), { amount: 3_000, includesVat: true });
  assert.deepEqual(returnFeeFor(gross, true), { amount: 6_000, includesVat: true });
});

/* ── 무작위 대조 — 세모 주문 산식으로 따로 셈한 값과 1원까지 ───────────────────────────── */

/** 세모 `calculateStorefrontOrderAmounts` 를 옮긴 것(`cart-amounts.test.mjs` 와 같음) */
function semoOrderAmounts(lines) {
  const sum = ls => ls.reduce((s, l) => s + l.quantity * l.salePrice, 0);
  const taxable = lines.filter(l => l.taxCategory === "TAXABLE");
  const exemptSupply = sum(lines.filter(l => l.taxCategory !== "TAXABLE"));
  const exSupply = Math.round(sum(taxable.filter(l => l.priceTaxType === "EXCLUSIVE")));
  const exVat = Math.round(exSupply * 0.1);
  const inTotal = Math.round(sum(taxable.filter(l => l.priceTaxType === "INCLUSIVE")));
  const inSupply = Math.floor((20 * inTotal + 11) / 22);
  const totalSupply = exSupply + inSupply + Math.round(exemptSupply);
  const totalVat = exVat + (inTotal - inSupply);
  return { supply: totalSupply, vat: totalVat, total: totalSupply + totalVat };
}

test("무작위 대조 2만 개 — 묶음마다 비율로 나눈 배송비(과세 몫 내림): 공급가액 축은 별도가 줄로, 포함가 축은 배송비끼리 한 번 역산한 값과 같다", () => {
  let seed = 20261219;
  const rand = n => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  const kinds = ["FIXED", "FREE_OVER", "PER_QUANTITY", "FREE", null];
  let mixedGroups = 0;
  for (let round = 0; round < 20_000; round++) {
    const policies = {};
    const lines = Array.from({ length: 1 + rand(7) }, () => {
      const supplierId = `s${rand(3)}`;
      const shippingPolicyId = rand(4) === 0 ? null : `p${rand(2)}`;
      const key = `${supplierId}|${shippingPolicyId ?? ""}`;
      if (!policies[key]) {
        const type = kinds[rand(kinds.length)];
        const gross = rand(2) === 0; // 포함가 축 조건(대표 12-19 «3,000원은 부가세 포함»)
        const fee = 500 + rand(9_500);
        const perFee = 100 + rand(5_000);
        policies[key] = type
          ? {
              type,
              shippingFee: gross ? supplyFromGross(fee) : fee,
              ...(gross ? { shippingFeeGross: fee } : {}),
              freeShippingOver: 10_000 + rand(200_000),
              perQuantity: { every: 1 + rand(12), fee: gross ? supplyFromGross(perFee) : perFee, ...(gross ? { feeGross: perFee } : {}) },
            }
          : undefined;
      }
      const taxCategory = rand(3) === 0 ? "EXEMPT" : "TAXABLE";
      const priceTaxType = rand(2) ? "INCLUSIVE" : "EXCLUSIVE";
      return { quantity: 1 + rand(60), salePrice: 1 + rand(120_000), priceTaxType, taxCategory, supplierId, shippingPolicyId };
    });
    const c = { lines, policies };
    const mall = computeCase(c);

    // 따로 셈: 묶음마다 F(몰 shippingFeeFor 와 같은 표의 값, 조건의 축 그대로) → T·E 는 세모 산식 → 과세 몫 ⌊F × T ÷ (T + E)⌋
    let taxableShipping = 0;
    let inclusiveShipping = 0;
    let taxFreeShipping = 0;
    for (const group of mall.groups) {
      const gl = lines.filter(l => `${l.supplierId}|${l.shippingPolicyId ?? ""}` === group.key);
      const taxable = gl.filter(l => l.taxCategory === "TAXABLE");
      const exempt = gl.filter(l => l.taxCategory !== "TAXABLE");
      const F = group.shippingFee;
      let share;
      if (taxable.length === 0) share = 0;
      else if (exempt.length === 0) share = F;
      else {
        mixedGroups += 1;
        const T = semoOrderAmounts(taxable).supply;
        const E = semoOrderAmounts(exempt).supply;
        share = T + E === 0 ? F : Number((BigInt(F) * BigInt(T)) / BigInt(T + E));
      }
      const policy = policies[group.key];
      if (policy?.shippingFeeGross !== undefined || (policy?.type === "PER_QUANTITY" && policy?.perQuantity?.feeGross !== undefined)) inclusiveShipping += share;
      else taxableShipping += share;
      taxFreeShipping += F - share;
    }
    const semo = semoOrderAmounts([
      ...lines,
      { quantity: 1, salePrice: taxableShipping, priceTaxType: "EXCLUSIVE", taxCategory: "TAXABLE" },
      { quantity: 1, salePrice: taxFreeShipping, priceTaxType: "EXCLUSIVE", taxCategory: "EXEMPT" },
    ]);
    // 포함가 축 배송비는 상품과 섞지 않고 배송비끼리 한 번 역산
    const inSupply = Math.floor((20 * inclusiveShipping + 11) / 22);
    const expected = { supply: semo.supply + inSupply, vat: semo.vat + (inclusiveShipping - inSupply), total: semo.total + inclusiveShipping };
    assert.deepEqual(
      { supply: mall.goodsSupply + mall.shipping, vat: mall.vat, total: mall.total },
      expected,
      JSON.stringify(c),
    );
    assert.equal(mall.shippingTaxFree, taxFreeShipping);
    assert.equal(mall.shippingPayable, taxableShipping + Math.round(taxableShipping * 0.1) + inclusiveShipping + taxFreeShipping);
  }
  assert.ok(mixedGroups > 3_000, `섞인 묶음 ${mixedGroups}개`);
});

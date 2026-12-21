// 발주기관은 업체와 직접 계약만(대표 2026-12-16) — `npm test` (node --test, 의존성 없음).
//   1) 경로는 고객 유형이 정하고, 발주기관 세션이 안전결제·카드·포인트를 보내면 주문 API 가 거절한다(`institutionOrderTerms`).
//   2) 결제 화면의 공급사별 금액(부가세·배송비 포함)은 세모가 공급사별 계약을 세우는 규칙과 같다(`direct-contracts.ts`).
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { orderRouteFor, institutionOrderTerms, allowedPaymentMethods, INSTITUTION_DIRECT_ONLY_MESSAGE } = await import("./order-types.ts");
const { directContracts, directContractsGap } = await import("./direct-contracts.ts");
const { calculateCartAmounts } = await import("./cart-amounts.ts");
const { shippingPartsOf } = await import("./shipping-policy.ts");
const { combine, combinationAmounts } = await import("./cart-combination.ts");
const { supplierKey, supplierLabel } = await import("./offer-pricing.ts");
const { subscriptionBillingFor, subscriptionBillingOf } = await import("./subscription-types.ts");

/* ── 경로·결제수단 ─────────────────────────────────────────────── */

test("경로는 고르지 않는다 — 발주기관은 공급사 직접 구매, 기업은 안전결제", () => {
  assert.equal(orderRouteFor("INSTITUTION"), "DIRECT");
  assert.equal(orderRouteFor("COMPANY"), "SAFE");
});

test("발주기관 결제 화면의 결제수단은 세금계산서 후불 하나뿐", () => {
  assert.deepEqual(allowedPaymentMethods("INSTITUTION", orderRouteFor("INSTITUTION")), ["TAX_INVOICE"]);
  // 기업 줄은 이 PR 이 건드리지 않는다 — 후불이 없다는 것만 본다(카드·포인트 구성은 기업 PR 몫).
  assert.ok(!allowedPaymentMethods("COMPANY", orderRouteFor("COMPANY")).includes("TAX_INVOICE"));
});

test("발주기관 주문 — 직접 구매 + 후불(또는 결제수단 비움)만 받는다", () => {
  const ok = { route: "DIRECT", paymentMethod: "TAX_INVOICE" };
  assert.deepEqual(institutionOrderTerms("DIRECT", "TAX_INVOICE"), ok);
  assert.deepEqual(institutionOrderTerms("DIRECT", undefined), ok);
  assert.deepEqual(institutionOrderTerms("DIRECT", null), ok);
});

test("발주기관 세션의 안전결제·카드·포인트는 거절한다(12-16 전에 열어 둔 화면)", () => {
  const refused = [
    ["SAFE", "TAX_INVOICE"], // 옛 화면의 «안전결제(후불)»
    ["SAFE", "CARD"],
    ["SAFE", "POINT"],
    ["SAFE", undefined],
    ["DIRECT", "CARD"],
    ["DIRECT", "POINT"],
    [undefined, undefined], // 경로를 비우면 옛 규칙에서는 안전결제였다 — 조용히 직접 구매로 바꿔 받지 않는다
    [undefined, "TAX_INVOICE"],
    ["direct", "TAX_INVOICE"],
    ["DIRECT", "BANK"],
  ];
  for (const [route, method] of refused) {
    assert.equal(institutionOrderTerms(route, method), INSTITUTION_DIRECT_ONLY_MESSAGE, `${route} / ${method}`);
  }
  assert.match(INSTITUTION_DIRECT_ONLY_MESSAGE, /공급사와 직접 계약/);
});

test("정기구독 — 발주기관은 후불, 기업·직원은 포인트. 이미 있는 구독은 세모 route 만 믿는다", () => {
  assert.equal(subscriptionBillingFor("INSTITUTION"), "INVOICE");
  assert.equal(subscriptionBillingFor("COMPANY"), "POINT");
  assert.equal(subscriptionBillingOf({ route: "DIRECT" }), "INVOICE");
  assert.equal(subscriptionBillingOf({ route: "SAFE" }), "POINT");
  // route 를 안 주는 옛 세모 = 모두 포인트로 결제하던 때
  assert.equal(subscriptionBillingOf({}), "POINT");
});

/* ── 공급사별 계약 금액 ─────────────────────────────────────────── */

const line = (supplier, fields) => ({ supplierKey: supplier, label: `업체 ${supplier}`, ...fields });
const shipment = (supplier, fields) => ({
  supplierKey: supplier,
  shippingFee: 0,
  shippingIncludesVat: false,
  shippingTaxFree: 0,
  shippingPayable: 0,
  ...fields,
});

test("공급사별 금액 = 그 공급사 줄 + 그 공급사 배송비(부가세 포함) — 포함가 6,000원 × 2 + 배송비 3,000원 = 15,000원", () => {
  const contracts = directContracts(
    [
      line("A", { unitPrice: 5_455, unitGrossPrice: 6_000, quantity: 2 }),
      line("B", { unitPrice: 10_000, quantity: 1 }),
    ],
    [
      shipment("A", { shippingFee: 3_000, shippingIncludesVat: true, shippingPayable: 3_000 }),
      shipment("B", { shippingFee: 2_727, shippingPayable: 3_000 }),
    ],
  );
  assert.deepEqual(
    contracts.map(c => [c.supplierKey, c.label, c.lineCount, c.amounts.total, c.shippingPayable, c.shipmentCount]),
    [
      ["A", "업체 A", 1, 15_000, 3_000, 1],
      // 별도 축: 공급가액 10,000 + 배송비 2,727 → 부가세 round(1,272.7) = 1,273 → 14,000
      ["B", "업체 B", 1, 14_000, 3_000, 1],
    ],
  );
  for (const c of contracts) assert.equal(c.amounts.supply + c.amounts.shipping + c.amounts.vat, c.amounts.total);
});

test("한 업체가 배송조건 둘을 쓰면 배송비 두 건이 그 업체 계약에 함께 든다 · 줄이 없는 업체의 배송 묶음은 버린다", () => {
  const contracts = directContracts(
    [
      line("A", { unitPrice: 1_000, quantity: 1 }),
      line("A", { unitPrice: 2_000, quantity: 1 }),
    ],
    [
      shipment("A", { shippingFee: 3_000, shippingIncludesVat: true, shippingPayable: 3_000 }),
      shipment("A", { shippingFee: 2_500, shippingIncludesVat: true, shippingPayable: 2_500 }),
      shipment("Z", { shippingFee: 9_999, shippingIncludesVat: true, shippingPayable: 9_999 }),
    ],
  );
  assert.equal(contracts.length, 1);
  assert.equal(contracts[0].lineCount, 2);
  assert.equal(contracts[0].shipmentCount, 2);
  assert.equal(contracts[0].shippingPayable, 5_500);
  // 상품 3,000 + 부가세 300 + 배송비(포함가) 5,500
  assert.equal(contracts[0].amounts.total, 8_800);
});

test("면세 업체는 부가세 0 · 무료배송이면 배송비 0", () => {
  const [contract] = directContracts([line("F", { unitPrice: 98_200, taxFree: true, quantity: 1 })], [shipment("F", {})]);
  assert.equal(contract.amounts.vat, 0);
  assert.equal(contract.shippingPayable, 0);
  assert.equal(contract.amounts.total, 98_200);
});

test("업체마다 부가세를 따로 사사오입하므로 더하면 주문 총액과 몇 원 다를 수 있다 — 그 차이를 숨기지 않는다", () => {
  const lines = [line("A", { unitPrice: 1_005, quantity: 1 }), line("B", { unitPrice: 1_005, quantity: 1 })];
  const contracts = directContracts(lines, []);
  // 업체마다 부가세 round(100.5) = 101 → 1,106 + 1,106
  assert.deepEqual(contracts.map(c => c.amounts.total), [1_106, 1_106]);
  // 주문 전체는 2,010 에서 한 번 → 부가세 201 → 2,211
  const orderTotal = calculateCartAmounts(lines).total;
  assert.equal(orderTotal, 2_211);
  assert.equal(directContractsGap(contracts, orderTotal), 1);
  // 금액이 맞아떨어지면 차이는 0
  const even = [line("A", { unitPrice: 1_000, quantity: 1 }), line("B", { unitPrice: 2_000, quantity: 1 })];
  assert.equal(directContractsGap(directContracts(even, []), calculateCartAmounts(even).total), 0);
});

/* ── 장바구니 조합과 함께 — 결제 화면이 넘기는 그대로 ─────────────────── */

const offer = fields => ({
  price: 0,
  grossPrice: null,
  taxCategory: null,
  priceRank: 1,
  leadDays: null,
  minQuantity: null,
  tiers: [],
  trend: [],
  trustScore: null,
  trustPercentile: null,
  recentAwards: null,
  directPurchase: true,
  shippingFee: null,
  freeShippingOver: null,
  ...fields,
});
const product = (id, offers) => ({ id, name: `품목 ${id}`, basePrice: offers[0].price, offers });

/** 결제 화면(`CheckoutView`)이 하는 그대로 — 조합 줄·배송 묶음 → 공급사별 계약 */
const contractsOf = result =>
  directContracts(
    result.lines.map(l => ({
      supplierKey: supplierKey(l.offer),
      label: supplierLabel(l.offer),
      unitPrice: l.unitPrice,
      unitGrossPrice: l.unitGrossPrice,
      taxFree: l.taxFree,
      quantity: l.quantity,
    })),
    result.groups,
  );

test("조합 결과로 낸 공급사별 금액 = 그 업체 품목만 따로 주문했을 때의 금액(세모 공급사별 계약과 같은 규칙)", () => {
  const hanbit = { supplierId: "sup-hanbit", supplierName: "한빛오피스(주)", shippingFee: 2_727, shippingFeeGross: 3_000, freeShippingOver: 100_000 };
  const green = { supplierId: "sup-green", supplierName: "그린위생", shippingFee: 3_000, freeShippingOver: 80_000 };
  const inputs = [
    { product: product("paper", [offer({ offerId: "p1", price: 21_727, grossPrice: 23_900, ...hanbit })]), quantity: 3 },
    { product: product("pen", [offer({ offerId: "p2", price: 455, grossPrice: 500, ...hanbit })]), quantity: 10 },
    { product: product("soap", [offer({ offerId: "p3", price: 4_545, ...green })]), quantity: 4 },
  ];
  const result = combine(inputs, "best");
  const contracts = contractsOf(result);

  assert.deepEqual(contracts.map(c => c.label), ["한빛오피스(주)", "그린위생"]);
  // 한빛 몫(종이·펜)만, 그린 몫(비누)만 따로 주문한 금액과 같다
  assert.equal(contracts[0].amounts.total, combinationAmounts(combine(inputs.slice(0, 2), "best")).total);
  assert.equal(contracts[1].amounts.total, combinationAmounts(combine(inputs.slice(2), "best")).total);
  // 한빛 상품 76,700원(포함가) < 100,000원 → 배송비 3,000원(포함가) · 그린 상품 19,998원 < 80,000원 → 3,000원 + 부가세 = 3,300원
  assert.equal(contracts[0].shippingPayable, 3_000);
  assert.equal(contracts[0].amounts.total, 23_900 * 3 + 500 * 10 + 3_000);
  assert.equal(contracts[1].shippingPayable, 3_300);

  // 합은 장바구니 요약 총액과 같거나 몇 원 다를 뿐이다
  const gap = directContractsGap(contracts, combinationAmounts(result).total);
  assert.ok(Math.abs(gap) <= contracts.length, `차이 ${gap}원`);
  // 배송 세 몫을 공급사별로 나눠 모으면 주문 전체 세 몫과 같다(배송비를 빠뜨리거나 두 번 세지 않는다)
  const parts = shippingPartsOf(result.groups);
  const summed = ["exclusiveTaxable", "inclusiveTaxable", "taxFree"].map(key =>
    [...new Set(result.groups.map(g => g.supplierKey))]
      .map(k => shippingPartsOf(result.groups.filter(g => g.supplierKey === k))[key])
      .reduce((a, b) => a + b, 0),
  );
  assert.deepEqual(summed, [parts.exclusiveTaxable, parts.inclusiveTaxable, parts.taxFree]);
});

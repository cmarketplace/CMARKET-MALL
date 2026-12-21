// 발주기관은 업체와 직접 계약만(대표 2026-12-16) — `npm test` (node --test, 의존성 없음).
//   1) 경로는 고객 유형이 정하고, 발주기관 세션이 안전결제·카드·포인트를 보내면 주문 API 가 거절한다(`institutionOrderTerms`).
//   2) 결제 화면의 공급사별 금액(부가세·배송비 포함)은 세모가 공급사별 계약을 세우는 규칙과 같고, 발주기관의 총 결제 금액은
//      그 합이다(`direct-contracts.ts`, 대표 12-21).
//   3) 직접 계약을 받지 않는 업체는 발주기관의 조합(최저가·업체 최소화)에 들어가지 않는다(`direct-offers.ts`, 대표 12-21).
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
const { directContracts, sumContractAmounts, directOrderAmounts, contractsOfCombination } = await import("./direct-contracts.ts");
const { acceptsDirectContract, nonDirectOffers, directOffersOf, noDirectSupplier, forDirectContract } = await import("./direct-offers.ts");
const { amountRows } = await import("./cart-amounts.ts");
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

test("발주기관 총 결제 금액 = 업체별 계약 금액의 합(내는 돈) — 한 번에 셈한 값과 1원 달라도 합을 보인다", () => {
  const lines = [line("A", { unitPrice: 1_005, quantity: 1 }), line("B", { unitPrice: 1_005, quantity: 1 })];
  const contracts = directContracts(lines, []);
  // 업체마다 부가세 round(100.5) = 101 → 1,106 + 1,106
  assert.deepEqual(contracts.map(c => c.amounts.total), [1_106, 1_106]);
  const sum = sumContractAmounts(contracts);
  assert.equal(sum.total, 2_212);
  // 주문 전체를 한 번에 셈하면 2,010 → 부가세 201 → 2,211 — 화면은 이 값이 아니라 계산서 두 장의 합 2,212 를 보인다
  assert.equal(calculateCartAmounts(lines).total, 2_211);
  // 금액 줄(공급가액·부가세·배송비)도 업체별 합 — 세 줄을 더하면 총액과 1원까지 같다
  assert.deepEqual([sum.supply, sum.vat, sum.shipping], [2_010, 202, 0]);
  const rows = amountRows(sum, { shippingTaxFree: 0 });
  assert.equal(rows.reduce((total, row) => total + row.amount, 0), sum.total);
});

test("업체별 합의 배송비 줄 — 포함가 배송비·별도 배송비가 섞여도 금액 줄의 합이 총액", () => {
  const contracts = directContracts(
    [line("A", { unitPrice: 5_455, unitGrossPrice: 6_000, quantity: 2 }), line("B", { unitPrice: 10_000, quantity: 1 })],
    [
      shipment("A", { shippingFee: 3_000, shippingIncludesVat: true, shippingPayable: 3_000 }),
      shipment("B", { shippingFee: 2_727, shippingPayable: 3_000 }),
    ],
  );
  const sum = sumContractAmounts(contracts);
  assert.equal(sum.total, 15_000 + 14_000);
  assert.equal(sum.shippingPayable, 6_000);
  const rows = amountRows(sum, { shippingTaxFree: 0 });
  assert.equal(rows.find(row => row.key === "shipping").amount, 6_000);
  assert.equal(rows.reduce((total, row) => total + row.amount, 0), sum.total);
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

  // 업체별 합은 한 번에 셈한 총액과 같거나 몇 원(업체 수 이하) 다를 뿐이다 — 발주기관 화면은 업체별 합을 보인다
  const gap = sumContractAmounts(contracts).total - combinationAmounts(result).total;
  assert.ok(Math.abs(gap) <= contracts.length, `차이 ${gap}원`);
  assert.equal(directOrderAmounts(result).total, sumContractAmounts(contracts).total);
  // 배송 세 몫을 공급사별로 나눠 모으면 주문 전체 세 몫과 같다(배송비를 빠뜨리거나 두 번 세지 않는다)
  const parts = shippingPartsOf(result.groups);
  const summed = ["exclusiveTaxable", "inclusiveTaxable", "taxFree"].map(key =>
    [...new Set(result.groups.map(g => g.supplierKey))]
      .map(k => shippingPartsOf(result.groups.filter(g => g.supplierKey === k))[key])
      .reduce((a, b) => a + b, 0),
  );
  assert.deepEqual(summed, [parts.exclusiveTaxable, parts.inclusiveTaxable, parts.taxFree]);
});

/* ── 직접 계약을 받지 않는 업체 — 발주기관 조합에서 뺀다(대표 12-21) ─────────── */

const seoul = { supplierId: "sup-seoulmro", supplierName: "서울MRO", directPurchase: false };
const hanbitOffer = { supplierId: "sup-hanbit", supplierName: "한빛오피스(주)" };
const daehan = { supplierId: "sup-daehan", supplierName: "대한문구유통" };

test("직접 계약 여부 — directPurchase false 만 받지 않는 업체다(값이 없으면 받는 것으로)", () => {
  assert.equal(acceptsDirectContract({ directPurchase: true }), true);
  assert.equal(acceptsDirectContract({ directPurchase: false }), false);
  assert.equal(acceptsDirectContract({}), true);
  const beaker = product("beaker", [offer({ offerId: "b3", price: 6_800, ...seoul }), offer({ offerId: "b1", price: 7_200, priceRank: 2, ...hanbitOffer })]);
  assert.deepEqual(nonDirectOffers(beaker).map(o => o.offerId), ["b3"]);
  assert.deepEqual(directOffersOf(beaker).map(o => o.offerId), ["b1"]);
  assert.equal(noDirectSupplier(beaker), false);
  assert.equal(noDirectSupplier(product("x", [offer({ offerId: "x3", price: 1_000, ...seoul })])), true);
  assert.equal(noDirectSupplier({ offers: [] }), false); // 오퍼가 아직 없으면 모른다
});

test("발주기관 최저가 조합은 더 싼 «직접 계약을 받지 않는 업체» 로 떨어지지 않는다", () => {
  const beaker = product("beaker", [offer({ offerId: "b3", price: 6_800, ...seoul }), offer({ offerId: "b1", price: 7_200, priceRank: 2, ...hanbitOffer })]);
  // 걸러지기 전에는 서울MRO(6,800)로 잡힌다 — 예전 화면이 결제 단계에서야 막던 경우
  assert.equal(combine([{ product: beaker, quantity: 2 }], "best").lines[0].offer.offerId, "b3");
  const filtered = forDirectContract(beaker);
  const [assigned] = combine([{ product: filtered, quantity: 2 }], "best").lines;
  assert.equal(assigned.offer.offerId, "b1");
  // «최저 대비» 도 고를 수 있는 업체끼리 — 한빛이 곧 최저
  assert.equal(assigned.cheapestCustomerUnitPrice, assigned.customerUnitPrice);
  // 원래 상품은 그대로(장바구니 저장값을 바꾸지 않는다)
  assert.equal(beaker.offers.length, 2);
});

test("발주기관 업체 최소화도 직접 계약을 받지 않는 업체로 모으지 않는다", () => {
  // 서울MRO 가 두 품목을 다 대고 더 싸지만 직접 계약을 받지 않는다 — 한빛으로 모인다
  const paper = product("paper", [
    offer({ offerId: "p3", price: 20_000, ...seoul }),
    offer({ offerId: "p1", price: 24_500, priceRank: 2, ...hanbitOffer }),
    offer({ offerId: "p2", price: 23_900, priceRank: 3, ...daehan }),
  ]);
  const pen = product("pen", [offer({ offerId: "n3", price: 3_000, ...seoul }), offer({ offerId: "n1", price: 3_600, priceRank: 2, ...hanbitOffer })]);
  const raw = combine([{ product: paper, quantity: 1 }, { product: pen, quantity: 1 }], "single");
  assert.ok(raw.lines.every(l => l.offer.supplierId === "sup-seoulmro"));
  const inputs = [paper, pen].map(p => ({ product: forDirectContract(p), quantity: 1 }));
  const single = combine(inputs, "single");
  assert.ok(single.lines.every(l => l.offer.supplierId === "sup-hanbit"));
  const best = combine(inputs, "best");
  assert.ok(best.lines.every(l => l.offer.directPurchase !== false));
});

test("파는 업체가 모두 직접 계약을 받지 않으면 상품을 그대로 둔다 — 장바구니·결제 화면이 «주문할 수 없음» 을 알린다", () => {
  const only = product("only", [offer({ offerId: "o3", price: 5_000, ...seoul })]);
  assert.equal(forDirectContract(only), only);
  const [assigned] = combine([{ product: forDirectContract(only), quantity: 1 }], "best").lines;
  assert.equal(assigned.offer.directPurchase, false); // 결제 화면 directBlockers 가 막는다
});

test("장바구니 요약·조합 카드의 발주기관 금액 = 결제 화면의 업체별 계약 합", () => {
  const inputs = [
    { product: forDirectContract(product("paper", [offer({ offerId: "p2", price: 23_900, ...daehan, shippingFee: 3_000, freeShippingOver: 50_000 })])), quantity: 1 },
    { product: forDirectContract(product("pen", [offer({ offerId: "n1", price: 1_005, ...hanbitOffer })])), quantity: 1 },
  ];
  const result = combine(inputs, "best");
  assert.equal(directOrderAmounts(result).total, sumContractAmounts(contractsOfCombination(result)).total);
  assert.equal(directOrderAmounts(result).total, contractsOf(result).reduce((total, c) => total + c.amounts.total, 0));
});

/* ── 값을 보이는 모든 자리 — 발주기관에게는 직접 계약을 받는 업체의 값만(대표 12-22) ─────────── */

const { forDirectViewer, forViewer, forViewerList, sortByViewerPrice, comparePriceForViewer } = await import("./direct-offers.ts");
const { productCustomerPrice } = await import("./offer-pricing.ts");
const { stubPage, stubProduct } = await import("./catalog-stub.ts");

test("오퍼가 있는 상품 — 값·최고가·«N곳» 을 받는 업체만으로, 오퍼는 그대로", () => {
  const beaker = product("beaker", [offer({ offerId: "b3", price: 6_800, ...seoul }), offer({ offerId: "b1", price: 7_200, priceRank: 2, ...hanbitOffer })]);
  const shown = forDirectViewer({ ...beaker, offerCount: 2, maxPrice: 7_200 });
  assert.equal(shown.basePrice, 7_200);
  assert.equal(productCustomerPrice(shown), 7_920);
  assert.equal(shown.offerCount, 1);
  assert.equal(shown.offers.length, 2); // 상세 공급사 카드는 받지 않는 업체도 «고를 수 없음» 으로 보인다
  assert.equal(shown.directUnavailable, undefined);
  // 받는 업체만 있으면 그대로(같은 객체)
  const plain = product("plain", [offer({ offerId: "p1", price: 1_000, ...hanbitOffer })]);
  assert.equal(forDirectViewer(plain), plain);
});

test("오퍼가 있는 상품 — 포함가 업체면 그 포함가가 카드 값", () => {
  const item = product("gross", [
    offer({ offerId: "g3", price: 4_000, ...seoul }),
    offer({ offerId: "g1", price: 5_455, grossPrice: 6_000, priceRank: 2, ...hanbitOffer }),
  ]);
  const shown = forDirectViewer(item);
  assert.deepEqual([shown.basePrice, shown.grossPrice, productCustomerPrice(shown)], [5_455, 6_000, 6_000]);
});

test("파는 업체가 모두 받지 않으면 값 대신 «직접 계약 업체 없음»(directUnavailable) — 상품은 숨기지 않는다", () => {
  const only = product("only", [offer({ offerId: "o3", price: 15_400, ...seoul })]);
  const shown = forDirectViewer(only);
  assert.equal(shown.directUnavailable, true);
  assert.equal(shown.id, "only");
});

test("오퍼가 없는 목록 줄 — 세모가 실어 준 direct* 값으로, 없으면 그대로(지금 세모는 직접 구매 원천이 없어 price 가 곧 그 값)", () => {
  const row = { id: "row", name: "줄", basePrice: 6_800, grossPrice: null, maxPrice: 7_200, offerCount: 2 };
  assert.equal(forDirectViewer(row), row);
  const withSemo = forDirectViewer({ ...row, directOfferCount: 1, directPrice: 7_200, directGrossPrice: null, directMaxPrice: 7_200 });
  assert.deepEqual([withSemo.basePrice, withSemo.offerCount, withSemo.maxPrice], [7_200, 1, 7_200]);
  assert.equal(forDirectViewer({ ...row, directOfferCount: 0, directPrice: null }).directUnavailable, true);
});

test("기업(공급기업·직원)은 그대로 — 받지 않는 업체 값도 지금처럼", () => {
  const beaker = product("beaker", [offer({ offerId: "b3", price: 6_800, ...seoul }), offer({ offerId: "b1", price: 7_200, priceRank: 2, ...hanbitOffer })]);
  assert.equal(forViewer(beaker, "COMPANY"), beaker);
  assert.equal(forViewer(beaker, null), beaker);
  assert.equal(forViewer(beaker, "INSTITUTION").basePrice, 7_200);
});

test("가격순 — 발주기관 값으로 세우고 «직접 계약 업체 없음» 은 오름·내림 모두 맨 뒤", () => {
  const items = [
    { id: "a", basePrice: 3_000, offerCount: 1 },
    { id: "none", basePrice: 100, offerCount: 1, directUnavailable: true },
    { id: "b", basePrice: 1_000, offerCount: 1 },
    { id: "c", basePrice: 2_000, offerCount: 1 },
  ];
  assert.deepEqual(sortByViewerPrice(items, "price_asc").map(p => p.id), ["b", "c", "a", "none"]);
  assert.deepEqual(sortByViewerPrice(items, "price_desc").map(p => p.id), ["a", "c", "b", "none"]);
  assert.deepEqual(sortByViewerPrice(items, "recommended").map(p => p.id), ["a", "none", "b", "c"]); // 가격순이 아니면 손대지 않는다
  assert.ok(comparePriceForViewer(items[1], items[0], "price_asc") > 0);
});

test("예시 카탈로그 목록 줄(오퍼 없음)도 발주기관 값 — 비커 7,920원(서울MRO 7,480원이 아니다), 교반 바 세트는 «직접 계약 업체 없음»", () => {
  const { items } = stubPage({ limit: 200 });
  const beakerRow = items.find(p => p.id === "st-beaker-500");
  assert.equal(beakerRow.offers, undefined);
  assert.equal(productCustomerPrice(beakerRow), 7_480); // 기업이 보는 값(모든 업체 최저)
  assert.equal(productCustomerPrice(forViewer(beakerRow, "INSTITUTION")), 7_920);
  const stir = forViewer(items.find(p => p.id === "st-stirbar-set"), "INSTITUTION");
  assert.equal(stir.directUnavailable, true);
  // 상세(오퍼 있음)도 같은 값
  assert.equal(productCustomerPrice(forViewer(stubProduct("st-beaker-500", true), "INSTITUTION")), 7_920);
  // 발주기관 가격순 — 교반 바 세트는 맨 뒤
  const sorted = sortByViewerPrice(forViewerList(items, "INSTITUTION"), "price_asc");
  assert.equal(sorted.at(-1).id, "st-stirbar-set");
  const prices = sorted.slice(0, -1).map(productCustomerPrice);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
});

/* ── #60 업체 고르기와 함께 — 발주기관은 직접 계약을 받지 않는 업체를 고를 수 없다(12-22 합친 뒤) ─────────── */

test("장바구니 줄에 받지 않는 업체가 골라져 있어도(예전 줄) 조합은 그 업체로 고정하지 않는다 — pinMissed 로 알린다", () => {
  const beaker = product("beaker", [offer({ offerId: "b3", price: 6_800, ...seoul }), offer({ offerId: "b1", price: 7_200, priceRank: 2, ...hanbitOffer })]);
  const [line] = combine([{ product: forDirectContract(beaker), quantity: 2, offerId: "b3" }], "best").lines;
  assert.equal(line.offer.offerId, "b1");
  assert.equal(line.pinned, false);
  assert.equal(line.pinMissed, true);
  // 받는 업체를 고르면 그대로 고정
  const [picked] = combine([{ product: forDirectContract(beaker), quantity: 2, offerId: "b1" }], "best").lines;
  assert.equal(picked.pinned, true);
  // 업체 최소화도 받지 않는 업체 고정을 따르지 않는다
  const [single] = combine([{ product: forDirectContract(beaker), quantity: 2, offerId: "b3" }], "single").lines;
  assert.equal(single.offer.directPurchase !== false, true);
});

test("업체별 계약 합에서 계약이 서지 않는 줄(받지 않는 업체로만 팔리는 상품)은 뺀다 — 살 수 없는 값을 총액에 넣지 않는다", () => {
  const only = product("only", [offer({ offerId: "o3", price: 15_400, ...seoul })]);
  const pen = product("pen", [offer({ offerId: "n1", price: 1_000, ...hanbitOffer })]);
  const result = combine([{ product: forDirectContract(only), quantity: 1 }, { product: forDirectContract(pen), quantity: 1 }], "best");
  assert.deepEqual(contractsOfCombination(result).map(c => c.supplierKey), ["sup-hanbit"]);
  assert.equal(directOrderAmounts(result).total, 1_100);
});

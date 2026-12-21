// 발주기관 업체 고르기(대표 2026-12-20 «업체 고르도록 둬») — 고른 줄은 어느 조합 방식에서도 그 업체로 간다.
// `npm test` (node --test, 의존성 없음).
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { combine, combinationAmounts, pinnedOffer, singleSupplierCandidates } = await import("./cart-combination.ts");

function offer(fields) {
  return {
    offerId: "o",
    price: 1_000,
    priceRank: 1,
    supplierId: null,
    supplierName: null,
    leadDays: null,
    minQuantity: null,
    tiers: [],
    trend: [],
    trustScore: null,
    recentAwards: null,
    directPurchase: true,
    shippingFee: null,
    freeShippingOver: null,
    priceTaxType: "EXCLUSIVE",
    taxCategory: "TAXABLE",
    grossPrice: null,
    ...fields,
  };
}

function product(id, offers) {
  return {
    id,
    name: id,
    codeLabel: "",
    code: "",
    basePrice: Math.min(...offers.map(o => o.price)),
    img: "",
    tag: "",
    categoryGroup: "",
    desc: "",
    manufacturer: "",
    brand: "",
    unit: "개",
    spec1: "",
    spec2: "",
    spec3: "",
    features: [],
    offerCount: offers.length,
    categoryId: "",
    maxPrice: null,
    offers,
    taxCategory: "TAXABLE",
  };
}

const sup = (id, name) => ({ supplierId: id, supplierName: name });

// p1: A 가 가장 싸고, C(인증 업체라 기관이 고름)는 비싸다. p2·p3 는 A·B 가 판다(C 는 없음).
const P1 = product("p1", [
  offer({ offerId: "p1:A", price: 100, priceRank: 1, ...sup("A", "가") }),
  offer({ offerId: "p1:B", price: 110, priceRank: 2, ...sup("B", "나") }),
  offer({ offerId: "p1:C", price: 130, priceRank: 3, ...sup("C", "다"), minQuantity: 5 }),
]);
const P2 = product("p2", [
  offer({ offerId: "p2:A", price: 200, priceRank: 1, ...sup("A", "가") }),
  offer({ offerId: "p2:B", price: 190, priceRank: 2, ...sup("B", "나") }),
]);
const P3 = product("p3", [
  offer({ offerId: "p3:A", price: 300, priceRank: 1, ...sup("A", "가") }),
  offer({ offerId: "p3:B", price: 320, priceRank: 2, ...sup("B", "나") }),
]);

test("최저가 조합 — 고른 줄은 고른 업체, 나머지는 줄마다 최저가", () => {
  const result = combine(
    [
      { product: P1, quantity: 5, offerId: "p1:C" },
      { product: P2, quantity: 1, offerId: null },
    ],
    "best",
  );
  assert.deepEqual(result.lines.map(line => line.offer.offerId), ["p1:C", "p2:B"]);
  assert.deepEqual(result.lines.map(line => line.pinned), [true, false]);
  // «최저 대비 +N원» 의 기준은 그대로 최저가다
  assert.equal(result.lines[0].cheapestUnitPrice, 100);
  assert.equal(result.supplierCount, 2);
});

test("업체 최소화 — 고른 줄을 덮어쓰지 않고, 고르지 않은 줄만 한 업체로 모은다", () => {
  const inputs = [
    { product: P1, quantity: 5, offerId: "p1:C" },
    { product: P2, quantity: 1, offerId: null },
    { product: P3, quantity: 1, offerId: null },
  ];
  // C 는 p2·p3 를 팔지 않는다 — 그래도 고르지 않은 두 줄을 댈 업체(A·B)가 있으면 업체 최소화가 된다
  assert.deepEqual(singleSupplierCandidates(inputs).sort(), ["A", "B"]);
  const single = combine(inputs, "single");
  assert.equal(single.mode, "single");
  assert.equal(single.lines[0].offer.offerId, "p1:C");
  assert.equal(single.lines[0].pinned, true);
  // p2+p3: A 500 vs B 510 — A 로 모인다
  assert.deepEqual(single.lines.slice(1).map(line => line.offer.supplierId), ["A", "A"]);
  assert.equal(single.supplierCount, 2);
});

test("업체 최소화 — 고른 줄의 업체로 모이면 업체 수가 줄어 그쪽을 고른다(배송비까지 견준다)", () => {
  const withShip = fee => ({ shippingFee: fee, shippingPolicyType: "FIXED" });
  const q1 = product("q1", [
    offer({ offerId: "q1:A", price: 100, priceRank: 1, ...sup("A", "가"), ...withShip(3_000) }),
    offer({ offerId: "q1:B", price: 120, priceRank: 2, ...sup("B", "나"), ...withShip(3_000) }),
  ]);
  const q2 = product("q2", [
    offer({ offerId: "q2:A", price: 100, priceRank: 1, ...sup("A", "가"), ...withShip(3_000) }),
    offer({ offerId: "q2:B", price: 101, priceRank: 2, ...sup("B", "나"), ...withShip(3_000) }),
  ]);
  // 기관이 q1 을 B 로 골랐다 — q2 를 A(1원 싸지만 배송비 한 번 더)보다 B(배송 한 번)로 모으는 편이 싸다
  const single = combine(
    [
      { product: q1, quantity: 1, offerId: "q1:B" },
      { product: q2, quantity: 1, offerId: null },
    ],
    "single",
  );
  assert.deepEqual(single.lines.map(line => line.offer.offerId), ["q1:B", "q2:B"]);
  assert.equal(single.shipmentCount, 1);
  assert.equal(single.shipping, 3_000);
  // 금액·배송비는 고른 업체 기준이다 — 상품 120 + 101, 배송 3,000(공급가액), 부가세 한 번
  const amounts = combinationAmounts(single);
  assert.equal(amounts.supply, 221);
  assert.equal(amounts.shipping, 3_000);
  assert.equal(amounts.total, 221 + 3_000 + Math.round((221 + 3_000) * 0.1));
});

test("모든 줄을 고르면 업체 최소화는 모을 줄이 없다 — 두 방식 결과가 같다", () => {
  const inputs = [
    { product: P2, quantity: 1, offerId: "p2:A" },
    { product: P3, quantity: 1, offerId: "p3:B" },
  ];
  assert.deepEqual(singleSupplierCandidates(inputs), []);
  const best = combine(inputs, "best");
  const single = combine(inputs, "single");
  assert.deepEqual(best.lines.map(line => line.offer.offerId), ["p2:A", "p3:B"]);
  assert.deepEqual(single.lines.map(line => line.offer.offerId), ["p2:A", "p3:B"]);
});

test("고른 업체가 지금 수량을 받지 않으면(최소 주문 수량) 쓰지 않고 방식대로 정한다 — pinMissed 로 알린다", () => {
  const input = { product: P1, quantity: 2, offerId: "p1:C" };
  assert.equal(pinnedOffer(input), null);
  const result = combine([input], "best");
  assert.equal(result.lines[0].offer.offerId, "p1:A");
  assert.equal(result.lines[0].pinned, false);
  assert.equal(result.lines[0].pinMissed, true);
});

test("고른 업체가 판매를 접었으면(오퍼 없음) 방식대로 — pinMissed", () => {
  const result = combine([{ product: P2, quantity: 1, offerId: "p2:사라진-업체" }], "best");
  assert.equal(result.lines[0].offer.offerId, "p2:B");
  assert.equal(result.lines[0].pinMissed, true);
});

test("고르지 않은 줄은 예전과 같다 — offerId 가 없거나 null 이면 pinned·pinMissed 모두 false", () => {
  const result = combine([{ product: P2, quantity: 1 }, { product: P3, quantity: 1, offerId: null }], "best");
  assert.deepEqual(result.lines.map(line => [line.offer.offerId, line.pinned, line.pinMissed]), [
    ["p2:B", false, false],
    ["p3:A", false, false],
  ]);
});

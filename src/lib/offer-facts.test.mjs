// 상품 상세 S7 — 배송·납품 사실 · 최소 주문 수량 · 조합 두 방식 · 옛 «직접 고르기» 계획.
// `npm test` (node --test, 의존성 없음). 예시 카탈로그(`catalog-stub.ts`)에는 최소 주문 수량이 있는 상품이 없어
// (세모 피드도 아직 안 싣는다) 화면 대신 여기서 규칙을 보인다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const facts = await import("./offer-facts.ts");
const { bestOffer, nextThresholdHint } = await import("./offer-pricing.ts");
const { combine, singleSupplierCandidates, COMBINATION_LABEL } = await import("./cart-combination.ts");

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
  };
}

/* ── 20 배송·납품 ─────────────────────────────────────────────── */

test("배송·납품 — 값이 있는 칸만, 배송비 · 무료배송 기준 · 납품까지 순서(배송비는 부가세 포함, 기준은 포함가 그대로)", () => {
  // 배송비는 공급가액이라 ×1.1 해서 보이고, 무료배송 기준은 처음부터 포함가(손님 결제 금액 기준)라 그대로 보인다
  const all = facts.offerFacts(offer({ shippingFee: 3_000, freeShippingOver: 50_000, leadDays: 3 }));
  assert.deepEqual(
    all.map(f => [f.label, f.value]),
    [
      ["배송비", "3,300원"],
      ["무료배송 기준", "50,000원 이상"],
      ["납품까지", "3영업일"],
    ],
  );
});

test("배송조건 유형 — 무료 · 고정 · N원 이상 무료 · 수량별(세모가 유형을 실으면 그 값)", () => {
  const values = o => facts.offerFacts(offer(o)).map(f => [f.key, f.value]);
  assert.deepEqual(values({ shippingPolicyType: "FREE", shippingFee: 0 }), [["shipping", "무료"]]);
  assert.deepEqual(values({ shippingPolicyType: "FIXED", shippingFee: 2_500, freeShippingOver: 30_000 }), [["shipping", "2,750원"]]);
  assert.deepEqual(values({ shippingPolicyType: "FREE_OVER", shippingFee: 3_000, freeShippingOver: 30_000 }), [
    ["shipping", "3,300원"],
    ["freeOver", "30,000원 이상"],
  ]);
  assert.deepEqual(values({ shippingPolicyType: "PER_QUANTITY", shippingFee: null, shippingPerQuantity: { every: 10, fee: 2_000 } }), [
    ["shipping", "10개마다 2,200원"],
  ]);
  assert.deepEqual(facts.offerFactTexts(offer({ shippingPolicyType: "PER_QUANTITY", shippingFee: null, shippingPerQuantity: { every: 10, fee: 2_000 } })), [
    "배송비 10개마다 2,200원",
  ]);
});

test("단순 변심 반품비 — 부가세 포함으로, 무료배송 조건이면 그때 값, «N원 이상 무료» 면 두 값, 불량·오배송은 무료", () => {
  const ret = o => facts.offerFacts(offer(o)).find(f => f.key === "returnFee")?.value ?? null;
  assert.equal(ret({ shippingPolicyType: "FIXED", shippingFee: 3_000, returnFee: 3_000 }), "3,300원");
  assert.equal(ret({ shippingPolicyType: "FREE", shippingFee: 0, returnFee: 3_000, returnFeeFreeShipping: 6_000 }), "6,600원");
  assert.equal(ret({ shippingPolicyType: "FREE", shippingFee: 0, returnFee: 3_000 }), "3,300원"); // 따로 안 정하면 같은 값
  assert.equal(
    ret({ shippingPolicyType: "FREE_OVER", shippingFee: 3_000, freeShippingOver: 50_000, returnFee: 3_000, returnFeeFreeShipping: 6_000 }),
    "3,300원 · 무료배송이었으면 6,600원",
  );
  assert.equal(ret({ shippingPolicyType: "FIXED", shippingFee: 3_000, returnFee: 0 }), "무료");
  assert.equal(ret({ shippingPolicyType: "FIXED", shippingFee: 3_000 }), null);
  assert.equal(ret({ shippingFee: 3_000, returnFee: 3_000, taxCategory: "EXEMPT" }), "3,000원");
  const texts = facts.offerFactTexts(offer({ shippingPolicyType: "FREE_OVER", shippingFee: 3_000, freeShippingOver: 50_000, returnFee: 3_000, returnFeeFreeShipping: 6_000 }));
  assert.deepEqual(texts, ["배송비 3,300원(50,000원 이상 무료)", "단순 변심 반품비 3,300원, 무료배송이었으면 6,600원(불량·오배송은 무료)"]);
  assert.match(facts.shippingNote(offer({ shippingPolicyType: "FIXED", shippingFee: 3_000, returnFee: 3_000 })), /결제 후 반품을 신청할 때 받고, 불량·오배송은 받지 않습니다/);
  // 배송비가 무료여도 반품비가 있으면 안내 글이 있다
  assert.match(facts.shippingNote(offer({ shippingPolicyType: "FREE", shippingFee: 0, returnFee: 3_000 })), /^단순 변심 반품비는/);
});

test("배송·납품 — 면세 오퍼는 금액 그대로, 배송비 부가세는 함께 담은 상품에 달렸다고 말한다", () => {
  for (const taxCategory of ["EXEMPT", "ZERO_RATED"]) {
    const o = offer({ shippingFee: 3_000, freeShippingOver: 50_000, taxCategory });
    assert.deepEqual(facts.offerFacts(o).map(f => f.value), ["3,000원", "50,000원 이상"]);
    assert.match(facts.shippingNote(o), /기준 이상이면 무료입니다\. 같은 묶음에 면세 상품만 있으면 배송비도 면세이고, 과세 상품과 섞이면 상품 공급가액 비율로 나눠 과세 몫에만 부가세 10%가 붙습니다/);
  }
  assert.equal(facts.shippingNote(offer({ shippingFee: 3_000 })), "같은 업체·같은 배송조건 상품은 묶어서 배송비를 한 번 받습니다. 배송비는 부가세 포함입니다.");
  // 오퍼에 과세 구분이 없으면 상품의 값을 본다(`isTaxFree` 와 같은 규칙)
  const o = offer({ shippingFee: 3_000 });
  assert.deepEqual(facts.offerFacts(o, { taxCategory: "EXEMPT" }).map(f => f.value), ["3,000원"]);
  assert.deepEqual(facts.offerFacts(o, { taxCategory: "TAXABLE" }).map(f => f.value), ["3,300원"]);
  assert.deepEqual(facts.offerFactTexts(o, { taxCategory: "EXEMPT" }), ["배송비 3,000원"]);
});

test("배송·납품 — 세모가 안 준 값(null)은 «무료»·«1개» 로 채우지 않는다", () => {
  // 2026-12-18 세모 피드의 실제 모양: 배송비·기준·최소 수량은 원천 없음(null), 납품 영업일만 있다
  assert.deepEqual(
    facts.offerFacts(offer({ leadDays: 2 })).map(f => f.key),
    ["lead"],
  );
  assert.deepEqual(facts.offerFacts(offer({})), []);
  assert.equal(facts.shippingNote(offer({})), null);
  assert.deepEqual(facts.offerFactTexts(offer({})), []);
});

test("배송·납품 — 배송비 0원은 «무료», 기준 금액은 배송비가 있을 때만", () => {
  assert.deepEqual(
    facts.offerFacts(offer({ shippingFee: 0, freeShippingOver: 50_000 })).map(f => [f.key, f.value]),
    [["shipping", "무료"]],
  );
  assert.deepEqual(facts.offerFactTexts(offer({ shippingFee: 0 })), ["무료배송"]);
  assert.equal(facts.shippingNote(offer({ shippingFee: 0 })), null);
});

test("배송·납품 — 납품까지는 영업일 한 말로(«리드타임»·«납기» 없음), 0 은 당일", () => {
  assert.equal(facts.leadDaysText(3), "3영업일");
  assert.equal(facts.leadDaysText(0), "당일");
  assert.equal(facts.leadDaysText(null), null);
  const texts = facts.offerFactTexts(offer({ shippingFee: 3_000, freeShippingOver: 100_000, leadDays: 2, minQuantity: 10 }));
  assert.deepEqual(texts, ["배송비 3,300원(100,000원 이상 무료)", "납품까지 2영업일", "최소 10개부터"]);
  for (const text of texts) assert.doesNotMatch(text, /리드타임|납기/);
});

test("배송비 — 같은 업체 묶음 결제 금액(부가세 포함)이 기준 이상이면 무료", () => {
  // 별도가 30,000·25,000 → 결제 금액 33,000 · 27,500. 하나만이면 기준 50,000 미달, 둘이면 60,500 ≥ 50,000
  const s = { supplierId: "s1", supplierName: "가", shippingFee: 3_000, freeShippingOver: 50_000 };
  const a = product("a", [offer({ ...s, offerId: "a:1", price: 30_000 })]);
  const b = product("b", [offer({ ...s, offerId: "b:1", price: 25_000 })]);
  assert.equal(combine([{ product: a, quantity: 1 }], "best").shipping, 3_000);
  assert.equal(combine([{ product: a, quantity: 1 }, { product: b, quantity: 1 }], "best").shipping, 0);
});

test("무료배송 기준 — 묶음 결제 금액(포함가 합) ≥ 기준이면 무료, 1원 모자라면 배송비", () => {
  for (const over of [50_000, 100_000, 30_000, 12_345]) {
    for (let gross = over - 3; gross <= over + 3; gross++) {
      const s = { supplierId: "s1", supplierName: "가", shippingFee: 3_000, freeShippingOver: over, taxCategory: "TAXABLE" };
      const a = product("a", [offer({ ...s, offerId: "a:1", price: Math.round(gross / 1.1), grossPrice: gross })]);
      assert.equal(combine([{ product: a, quantity: 1 }], "best").shipping, gross >= over ? 0 : 3_000, `기준 ${over} · 포함가 ${gross}`);
    }
  }
});

test("배송 묶음 — 업체 + 배송조건마다 한 번 · 같은 업체도 조건이 다르면 두 번 · 업체 수와 배송 건수는 따로 센다", () => {
  const p1 = { supplierId: "s1", supplierName: "가", shippingPolicyId: "p1", shippingPolicyType: "FIXED", shippingFee: 3_000, freeShippingOver: null };
  const p2 = { ...p1, shippingPolicyId: "p2", shippingPolicyType: "PER_QUANTITY", shippingFee: null, shippingPerQuantity: { every: 10, fee: 2_000 } };
  const a = product("a", [offer({ ...p1, offerId: "a:1", price: 10_000 })]);
  const b = product("b", [offer({ ...p1, offerId: "b:1", price: 5_000 })]);
  const c = product("c", [offer({ ...p2, offerId: "c:1", price: 1_000 })]);
  const d = product("d", [offer({ ...p2, offerId: "d:1", price: 1_000 })]);
  const result = combine(
    [
      { product: a, quantity: 1 },
      { product: b, quantity: 2 },
      { product: c, quantity: 7 },
      { product: d, quantity: 8 },
    ],
    "best",
  );
  // p1 묶음 3,000 한 번 + p2 묶음 수량 15 → ⌈15 ÷ 10⌉ × 2,000 = 4,000
  assert.deepEqual(result.groups.map(g => [g.key, g.quantity, g.shippingFee]), [
    ["s1|p1", 3, 3_000],
    ["s1|p2", 15, 4_000],
  ]);
  assert.equal(result.shipping, 7_000);
  assert.equal(result.supplierCount, 1);
  assert.equal(result.shipmentCount, 2);
});

test("신뢰 — 점수는 안 보이고 «신뢰 상위 N%» 만(대표 12-21), 하위 70%·값 없음·세모가 안 보냄은 아무것도 안 띄움", () => {
  assert.equal(facts.trustScoreText({ trustPercentile: 10, trustScore: 85 }), "신뢰 상위 10%");
  assert.equal(facts.trustScoreText({ trustPercentile: 1 }), "신뢰 상위 1%");
  assert.equal(facts.trustScoreText({ trustPercentile: 30 }), "신뢰 상위 30%");
  // 하위 70% 는 null 로 온다 — «하위 70%» 라고 쓰지 않는다
  assert.equal(facts.trustScoreText({ trustPercentile: null, trustScore: 85 }), null);
  // 세모가 아직 trustPercentile 을 안 보낸 피드 — 점수가 있어도 점수를 띄우지 않는다
  assert.equal(facts.trustScoreText({ trustScore: 85 }), null);
  assert.equal(facts.trustScoreText({ trustPercentile: 50 }), null);
  assert.equal(facts.trustScoreText({ trustPercentile: 0 }), null);
  assert.doesNotMatch(facts.TRUST_SCORE_NOTE, /점 만점|점수/);
  assert.match(facts.TRUST_SCORE_NOTE, /상위 %/);
  assert.doesNotMatch(facts.TRUST_SCORE_NOTE, /수수료/);
});

/* ── 21 최소 주문 수량 ────────────────────────────────────────── */

test("최소 주문 수량 — 값이 없거나 1보다 작으면 1, 소수는 올림", () => {
  assert.equal(facts.offerMinQuantity(offer({})), 1);
  assert.equal(facts.offerMinQuantity(offer({ minQuantity: 0 })), 1);
  assert.equal(facts.offerMinQuantity(offer({ minQuantity: 12 })), 12);
  assert.equal(facts.offerMinQuantity(offer({ minQuantity: 2.5 })), 3);
  assert.equal(facts.minimumReason(1), null);
  assert.match(facts.minimumReason(10), /최소 주문 수량은 10개입니다/);
});

test("최소 주문 수량 — 상품의 하한은 업체들 중 가장 낮은 최소 수량(오퍼가 없으면 1)", () => {
  assert.equal(facts.orderMinimum([]), 1);
  assert.equal(facts.orderMinimum([offer({ minQuantity: 10 }), offer({ minQuantity: 5 })]), 5);
  assert.equal(facts.orderMinimum([offer({ minQuantity: 10 }), offer({})]), 1);
});

test("최소 주문 수량 — 더 싼 업체도 그 수량을 못 받으면 받을 수 있는 곳 중 가장 싼 곳이 잡힌다", () => {
  const cheapBig = offer({ offerId: "big", price: 900, priceRank: 1, minQuantity: 10 });
  const pricier = offer({ offerId: "small", price: 1_000, priceRank: 2 });
  assert.equal(bestOffer([cheapBig, pricier], 1).offerId, "small");
  assert.equal(bestOffer([cheapBig, pricier], 9).offerId, "small");
  assert.equal(bestOffer([cheapBig, pricier], 10).offerId, "big");
  // 아무도 못 받는 수량이면(화면이 막지만) 가장 싼 곳을 돌려준다 — null 로 화면을 깨지 않는다
  assert.equal(bestOffer([cheapBig], 3).offerId, "big");
  // 최소 수량이 없는 오퍼끼리는 예전과 똑같다
  assert.equal(bestOffer([offer({ offerId: "x", price: 5 }), offer({ offerId: "y", price: 4, priceRank: 2 })], 1).offerId, "y");
});

test("최소 주문 수량 — 업체가 주문을 받기 시작하는 수량도 «N개부터 1위 업체가 바뀝니다» 문턱이다", () => {
  const cheapBig = offer({ offerId: "big", price: 900, priceRank: 1, minQuantity: 10 });
  const pricier = offer({ offerId: "small", price: 1_000, priceRank: 2 });
  assert.equal(nextThresholdHint([cheapBig, pricier], 1), "10개부터 1위 업체가 바뀝니다");
  assert.equal(nextThresholdHint([cheapBig, pricier], 10), null);
});

test("최소 주문 수량 — «업체 최소화» 는 그 줄 수량을 못 받는 업체로 모으지 않는다", () => {
  const p1 = product("p1", [
    offer({ offerId: "p1:A", price: 100, supplierId: "A", supplierName: "가", minQuantity: 10 }),
    offer({ offerId: "p1:B", price: 120, supplierId: "B", supplierName: "나", priceRank: 2 }),
  ]);
  const p2 = product("p2", [
    offer({ offerId: "p2:A", price: 50, supplierId: "A", supplierName: "가" }),
    offer({ offerId: "p2:B", price: 60, supplierId: "B", supplierName: "나", priceRank: 2 }),
  ]);
  assert.deepEqual(singleSupplierCandidates([{ product: p1, quantity: 3 }, { product: p2, quantity: 1 }]), ["B"]);
  const single = combine([{ product: p1, quantity: 3 }, { product: p2, quantity: 1 }], "single");
  assert.deepEqual(single.lines.map(l => l.offer.offerId), ["p1:B", "p2:B"]);
  // 10개면 A 도 받는다 — A 가 더 싸서 A 로 모인다
  const single10 = combine([{ product: p1, quantity: 10 }, { product: p2, quantity: 1 }], "single");
  assert.deepEqual(single10.lines.map(l => l.offer.offerId), ["p1:A", "p2:A"]);
});

/* ── 12 조합은 두 방식뿐 ──────────────────────────────────────── */

test("조합 방식 — «최저가 조합 / 업체 최소화» 둘뿐(직접 고르기 없음)", () => {
  assert.deepEqual(Object.entries(COMBINATION_LABEL), [
    ["best", "최저가 조합"],
    ["single", "업체 최소화"],
  ]);
});

test("조합 방식 — 옛 탭이 «manual» 을 보내면 최저가 조합으로 계산하고, 줄에 고른 업체(발주기관)는 그대로 쓴다", () => {
  const p = product("p", [
    offer({ offerId: "p:A", price: 100, supplierId: "A", supplierName: "가" }),
    offer({ offerId: "p:B", price: 150, supplierId: "B", supplierName: "나", priceRank: 2 }),
  ]);
  // 12-20 대표 «업체 고르도록 둬» — 줄의 offerId 는 발주기관이 고른 업체다(공급기업은 부르는 쪽이 비운다)
  const result = combine([{ product: p, quantity: 1, offerId: "p:B" }], "manual");
  assert.equal(result.mode, "best");
  assert.equal(result.lines[0].offer.offerId, "p:B");
  assert.equal(result.lines[0].pinned, true);
});

test("장바구니 계획 — 브라우저에 남은 옛 «직접 고르기»(manual)는 읽을 때 최저가 조합으로, 뺀 줄은 그대로", async () => {
  const store = new Map([["cpoint.cartPlan:T", JSON.stringify({ mode: "manual", deselectedIds: ["x", 3] })]]);
  globalThis.window = {
    localStorage: {
      getItem: key => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: key => store.delete(key),
    },
  };
  try {
    const plan = await import("./cart-plan.ts?legacy-manual");
    assert.deepEqual(plan.cartPlanStoreFor("T").getSnapshot(), { mode: "best", deselectedIds: ["x"] });

    store.set("cpoint.cartPlan:T", JSON.stringify({ mode: "single", deselectedIds: [] }));
    const fresh = await import("./cart-plan.ts?single");
    assert.equal(fresh.cartPlanStoreFor("T").getSnapshot().mode, "single");
  } finally {
    delete globalThis.window;
  }
});

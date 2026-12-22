// 공급사(RESTRICTED) 계정용 익명 오퍼 — `npm test` (node --test, 의존성 없음).
// 접은 오퍼의 공급가·포함가·과세 구분이 수량마다 «그 수량을 이긴 바로 그 업체» 의 값과 같아야
// 공급사 계정 장바구니가 세모 주문서와 1원까지 같다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { maskForViewer } = await import("./viewer-mask.ts");
const { bestOffer, grossUnitPriceAt, taxCategoryAt, unitPriceAt, isTaxFree } = await import("./offer-pricing.ts");
const { combine } = await import("./cart-combination.ts");
const { calculateCartAmounts } = await import("./cart-amounts.ts");

function offer(fields) {
  return {
    offerId: "o",
    price: 1000,
    grossPrice: null,
    taxCategory: "TAXABLE",
    priceRank: 1,
    supplierId: "s",
    supplierName: "업체",
    leadDays: 3,
    minQuantity: null,
    tiers: [],
    trend: [100, 90],
    trustScore: 80,
    trustPercentile: 10,
    recentAwards: 4,
    directPurchase: true,
    shippingFee: 3000,
    freeShippingOver: 50000,
    asOf: "2026-12-17",
    ...fields,
  };
}

function product(id, offers, fields = {}) {
  return {
    id,
    name: id,
    codeLabel: "",
    code: "",
    basePrice: Math.min(...offers.map(o => o.price)),
    grossPrice: null,
    taxCategory: "TAXABLE",
    img: "",
    tag: "",
    categoryGroup: "",
    desc: "",
    manufacturer: "",
    brand: "",
    unit: "",
    spec1: "",
    spec2: "",
    spec3: "",
    features: [],
    offerCount: offers.length,
    categoryId: "c",
    maxPrice: Math.max(...offers.map(o => o.price)),
    offers,
    ...fields,
  };
}

test("운영 4줄 장바구니(공급사 계정) — 1,078,090원 = 공급가액 981,745 + 부가세 96,345", () => {
  // 10,100원·1,200원은 업체 포함가(피드 공급가 = ÷1.1 반올림), 700원은 별도가, 6,100원은 면세. 각 상품에 업체 둘.
  const products = [
    product("a", [
      offer({ offerId: "a1", price: 9182, grossPrice: 10100, priceRank: 1, supplierId: "x" }),
      offer({ offerId: "a2", price: 9500, priceRank: 2, supplierId: "y" }),
    ]),
    product("b", [
      offer({ offerId: "b1", price: 1091, grossPrice: 1200, priceRank: 1, supplierId: "x" }),
      offer({ offerId: "b2", price: 1150, priceRank: 2, supplierId: "y" }),
    ]),
    product("c", [
      offer({ offerId: "c1", price: 6100, taxCategory: "EXEMPT", priceRank: 1, supplierId: "x" }),
      offer({ offerId: "c2", price: 6300, taxCategory: "EXEMPT", priceRank: 2, supplierId: "y" }),
    ], { taxCategory: "EXEMPT" }),
    product("d", [
      offer({ offerId: "d1", price: 700, priceRank: 1, supplierId: "x" }),
      offer({ offerId: "d2", price: 760, grossPrice: 836, priceRank: 2, supplierId: "y" }),
    ]),
  ];
  const quantities = { a: 100, b: 37, c: 3, d: 7 };
  const amountsFor = tier => {
    const inputs = products.map(p => ({ product: maskForViewer(p, tier), quantity: quantities[p.id] }));
    const result = combine(inputs, "best");
    return calculateCartAmounts(
      result.lines.map(line => ({
        unitPrice: line.unitPrice,
        unitGrossPrice: line.unitGrossPrice,
        taxFree: line.taxFree,
        quantity: line.quantity,
      })),
    );
  };
  const restricted = amountsFor("RESTRICTED");
  assert.deepEqual(
    { supply: restricted.supply, vat: restricted.vat, total: restricted.total },
    { supply: 981745, vat: 96345, total: 1078090 },
  );
  // 전 업체를 보는 계정(FULL)과 같다
  const full = amountsFor("FULL");
  assert.equal(full.total, restricted.total);
  assert.equal(full.supply, restricted.supply);
});

test("공급가는 A업체, 포함가는 B업체로 섞지 않는다 — 공급가가 같으면 세모 순위가 앞선 업체의 값", () => {
  const p = product("p", [
    offer({ offerId: "a", price: 5455, grossPrice: null, priceRank: 1 }),
    offer({ offerId: "b", price: 5455, grossPrice: 6000, priceRank: 2 }),
  ]);
  const [masked] = maskForViewer(p, "RESTRICTED").offers;
  assert.equal(masked.price, 5455);
  assert.equal(masked.grossPrice, null);
  const flipped = product("q", [
    offer({ offerId: "a", price: 5455, grossPrice: null, priceRank: 2 }),
    offer({ offerId: "b", price: 5455, grossPrice: 6000, priceRank: 1 }),
  ]);
  assert.equal(maskForViewer(flipped, "RESTRICTED").offers[0].grossPrice, 6000);
});

test("구간 공급가가 앞 구간과 같아도 이긴 업체가 바뀌면 그 업체의 포함가·과세 구분으로", () => {
  // 1개: A·B 100원 동률 → A(순위 1). 5개: B 90원. 10개: A·B 90원 동률 → A. 10개 구간의 포함가는 A 의 99원이다.
  const p = product("p", [
    offer({ offerId: "A", price: 100, grossPrice: 110, priceRank: 1, tiers: [{ minQuantity: 10, price: 90, grossPrice: 99 }] }),
    offer({
      offerId: "B",
      price: 100,
      grossPrice: 110,
      priceRank: 2,
      taxCategory: "EXEMPT",
      tiers: [{ minQuantity: 5, price: 90, grossPrice: 98 }],
    }),
  ]);
  const [masked] = maskForViewer(p, "RESTRICTED").offers;
  assert.deepEqual(
    masked.tiers.map(t => [t.minQuantity, t.price, t.grossPrice, t.taxCategory]),
    [
      [5, 90, 98, "EXEMPT"],
      [10, 90, 99, "TAXABLE"],
    ],
  );
  for (const q of [1, 4, 5, 9, 10, 50]) {
    const winner = bestOffer(p.offers, q);
    assert.equal(unitPriceAt(masked, q), unitPriceAt(winner, q), `공급가 ${q}개`);
    assert.equal(grossUnitPriceAt(masked, q), grossUnitPriceAt(winner, q), `포함가 ${q}개`);
    assert.equal(isTaxFree(masked, p, q), isTaxFree(winner, p, q), `면세 ${q}개`);
  }
  assert.equal(isTaxFree(masked, p, 5), true);
  assert.equal(isTaxFree(masked, p, 10), false);
});

test("무작위 2만 상품 × 수량 1~120 — 접은 오퍼의 공급가·포함가·과세 구분 = 그 수량을 이긴 업체의 값", () => {
  let seed = 17;
  const rand = n => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  const cats = ["TAXABLE", "TAXABLE", "TAXABLE", "EXEMPT", "ZERO_RATED"];
  for (let i = 0; i < 20_000; i += 1) {
    const count = 1 + rand(4);
    // 순위는 세모처럼 수량 1 공급가 오름차순(같으면 아무 순서)으로 매긴다
    const raw = Array.from({ length: count }, (_, k) => {
      const price = 50 + rand(40) * 5;
      const tiers = [];
      let last = price;
      for (const min of [5, 10, 30, 100]) {
        if (rand(3) === 0) {
          last = Math.max(1, last - rand(3) * 5);
          tiers.push({ minQuantity: min, price: last, grossPrice: rand(2) ? last + Math.round(last * 0.1) - rand(2) : null });
        }
      }
      return { offerId: `o${k}`, price, grossPrice: rand(2) ? price + Math.round(price * 0.1) - rand(2) : null, taxCategory: cats[rand(5)], tiers };
    });
    const ranked = [...raw].sort((a, b) => a.price - b.price || rand(3) - 1);
    const offers = ranked.map((o, idx) => offer({ ...o, priceRank: idx + 1 }));
    const p = product(`p${i}`, offers);
    const [masked] = maskForViewer(p, "RESTRICTED").offers;
    for (let q = 1; q <= 120; q += 1) {
      const winner = bestOffer(offers, q);
      if (
        unitPriceAt(masked, q) !== unitPriceAt(winner, q) ||
        grossUnitPriceAt(masked, q) !== grossUnitPriceAt(winner, q) ||
        (taxCategoryAt(masked, q) ?? null) !== (taxCategoryAt(winner, q) ?? null)
      ) {
        assert.fail(
          `상품 ${i} ${q}개: 접은 ${unitPriceAt(masked, q)}/${grossUnitPriceAt(masked, q)}/${taxCategoryAt(masked, q)} ≠ ` +
            `${winner.offerId} ${unitPriceAt(winner, q)}/${grossUnitPriceAt(winner, q)}/${taxCategoryAt(winner, q)} — ${JSON.stringify(offers.map(o => [o.offerId, o.price, o.grossPrice, o.taxCategory, o.tiers]))}`,
        );
      }
    }
  }
});

test("가림 — 새로 실리는 것은 금액과 과세 구분뿐(업체 실명·신뢰·리드타임·추이·배송비는 계속 비움)", () => {
  const p = product("p", [
    offer({ offerId: "a", price: 9182, grossPrice: 10100, supplierId: "x", supplierName: "가나상사", priceRank: 1 }),
    offer({ offerId: "b", price: 9500, supplierId: "y", supplierName: "다라상회", priceRank: 2 }),
  ]);
  const masked = maskForViewer(p, "RESTRICTED");
  const [o] = masked.offers;
  assert.equal(o.supplierId, null);
  assert.equal(o.supplierName, null);
  assert.equal(o.trustScore, null);
  assert.equal(o.trustPercentile, null);
  assert.equal(o.leadDays, null);
  assert.equal(o.recentAwards, null);
  assert.deepEqual(o.trend, []);
  assert.equal(o.shippingFee, null);
  assert.equal(o.freeShippingOver, null);
  assert.equal(o.directPurchase, false);
  assert.equal(o.grossPrice, 10100);
  assert.equal(o.taxCategory, "TAXABLE");
  assert.equal(masked.offerCount, 1);
  assert.equal(masked.maxPrice, null);
  assert.ok(!JSON.stringify(masked.offers).includes("가나상사"));
  assert.ok(!JSON.stringify(masked.offers).includes("다라상회"));
});

test("공급사 계정 화면 단가(포함가) = 그 수량을 이긴 업체의 고객 단가 — 구간마다 과세 구분이 달라도", async () => {
  const { customerUnitPriceAt, customerTierPrice } = await import("./offer-pricing.ts");
  const p = product("p", [
    offer({ offerId: "A", price: 100, grossPrice: 110, priceRank: 1, tiers: [{ minQuantity: 10, price: 90, grossPrice: 99 }] }),
    offer({ offerId: "B", price: 100, grossPrice: 110, priceRank: 2, taxCategory: "EXEMPT", tiers: [{ minQuantity: 5, price: 90, grossPrice: 98 }] }),
  ]);
  const [masked] = maskForViewer(p, "RESTRICTED").offers;
  for (const q of [1, 5, 9, 10, 40]) {
    assert.equal(customerUnitPriceAt(masked, q, p), customerUnitPriceAt(bestOffer(p.offers, q), q, p), `${q}개`);
  }
  // 5개 구간은 면세 업체(B) — 90원 그대로, 10개 구간은 과세 업체(A)의 포함가 99원
  assert.deepEqual(masked.tiers.map(t => customerTierPrice(masked, t, p)), [90, 99]);
});

test("공급사 계정에는 «직접 계약 업체» 로 본 값(몇 곳·최저·최고)도 싣지 않는다", () => {
  const product = {
    id: "p",
    offers: [offer({ offerId: "a", price: 1000 }), offer({ offerId: "b", price: 1200, supplierId: "t", supplierName: "다른 업체" })],
    offerCount: 2,
    maxPrice: 1200,
    directOfferCount: 2,
    directPrice: 1000,
    directGrossPrice: 1100,
    directMaxPrice: 1200,
    directUnavailable: true,
  };
  const masked = maskForViewer(product, "RESTRICTED");
  assert.equal(masked.directOfferCount, null);
  assert.equal(masked.directPrice, null);
  assert.equal(masked.directGrossPrice, null);
  assert.equal(masked.directMaxPrice, null);
  assert.equal(masked.directUnavailable, false);
  // 발주기관(FULL)은 그대로 받는다
  const full = maskForViewer(product, "FULL");
  assert.equal(full.directOfferCount, 2);
  assert.equal(full.directMaxPrice, 1200);
});

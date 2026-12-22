// 고객에게 보이는 단가(부가세 포함) — `npm test` (node --test, 의존성 없음).
// 규칙은 KCL몰 #94 `customerUnitPrice` 와 같다: 면세·영세는 그대로, 업체 포함가(grossPrice)가 있으면 그 값,
// 그 밖의 과세는 공급가액 + 부가세(10% 사사오입).
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { customerUnitPrice, customerPriceNote } = await import("./cart-amounts.ts");
const {
  customerUnitPriceAt,
  customerTierPrice,
  customerMedianPrice,
  productCustomerPrice,
  productCustomerMaxPrice,
  productPriceNote,
  bandRange,
  extraOverLowest,
} = await import("./offer-pricing.ts");
const { quoteLinkPrice } = await import("../config/link-errand.ts");

/** KCL몰 #94 `grossFromSupply` 를 그대로 옮긴 것 */
const kclGrossFromSupply = supply => supply + Math.round(supply * 0.1);

function offer(fields = {}) {
  return {
    offerId: "o1",
    price: 5455,
    grossPrice: null,
    taxCategory: null,
    priceRank: 1,
    supplierId: "s1",
    supplierName: "가",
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

test("업체 포함가가 있으면 그 값 — 6,000원은 6,000원(÷1.1 → ×1.1 의 1원 차이 없음)", () => {
  assert.equal(customerUnitPrice({ unitPrice: 5455, unitGrossPrice: 6000 }), 6000);
  // 포함가가 없으면 5,455 × 1.1 = 6,000.5 → 6,001
  assert.equal(customerUnitPrice({ unitPrice: 5455 }), 6001);
});

test("면세·영세는 그대로 — 포함가가 실려 와도 1.1 을 곱하지 않는다", () => {
  assert.equal(customerUnitPrice({ unitPrice: 98200, taxFree: true }), 98200);
  assert.equal(customerUnitPrice({ unitPrice: 98200, unitGrossPrice: 108020, taxFree: true }), 98200);
  assert.equal(customerPriceNote(true), "면세");
  assert.equal(customerPriceNote(false), "부가세 포함");
});

test("쓸 수 없는 포함가(0·소수·음수·문자열)는 버리고 ×1.1 로 간다", () => {
  for (const bad of [0, 6000.5, -1, Number.NaN, "6000", null, undefined]) {
    assert.equal(customerUnitPrice({ unitPrice: 5455, unitGrossPrice: bad }), 6001, String(bad));
  }
});

test("포함가가 없는 과세 단가는 KCL몰 #94 와 1원까지 같다(1 ~ 200,000원 전수)", () => {
  for (let price = 1; price <= 200_000; price += 1) {
    if (customerUnitPrice({ unitPrice: price }) !== kclGrossFromSupply(price)) {
      assert.fail(`${price}: ${customerUnitPrice({ unitPrice: price })} ≠ ${kclGrossFromSupply(price)}`);
    }
  }
});

test("오퍼 단가 — 구간이 적용되면 그 구간의 포함가, 구간 포함가가 없으면 구간 별도가 × 1.1", () => {
  const withTiers = offer({
    price: 5455,
    grossPrice: 6000,
    tiers: [
      { minQuantity: 10, price: 5000, grossPrice: 5500 },
      { minQuantity: 100, price: 4545, grossPrice: null },
    ],
  });
  assert.equal(customerUnitPriceAt(withTiers, 1), 6000);
  assert.equal(customerUnitPriceAt(withTiers, 10), 5500);
  // 100개 구간은 포함가가 없다 — 기본 단가의 포함가(6,000)를 섞지 않는다
  assert.equal(customerUnitPriceAt(withTiers, 100), 4545 + Math.round(454.5));
  assert.equal(customerTierPrice(withTiers, withTiers.tiers[0]), 5500);
  assert.equal(customerTierPrice(withTiers, withTiers.tiers[1]), 5000);
});

test("오퍼 단가 — 면세는 오퍼 값이 먼저, 없으면 상품 값", () => {
  assert.equal(customerUnitPriceAt(offer({ price: 1000, taxCategory: "EXEMPT" }), 1), 1000);
  assert.equal(customerUnitPriceAt(offer({ price: 1000 }), 1, { taxCategory: "ZERO_RATED" }), 1000);
  assert.equal(customerUnitPriceAt(offer({ price: 1000 }), 1, { taxCategory: "TAXABLE" }), 1100);
});

test("링크 상품 — 업체 가격이 이미 포함가면 그대로, 아니면 부가세를 더한다", () => {
  const link = { linkPrice: 10000, shipping: 0, errandFee: 2000, includeVat: true, shopName: "가게" };
  const inclusive = offer({ link });
  const exclusive = offer({ link: { ...link, includeVat: false } });
  const incUnit = customerUnitPriceAt(inclusive, 2);
  const exUnit = customerUnitPriceAt(exclusive, 2);
  assert.ok(incUnit > 0 && exUnit > 0);
  // 같은 링크라면 두 축의 고객 단가는 몇 원 안쪽으로 같다(반올림·올림 차이만)
  assert.ok(Math.abs(incUnit - exUnit) <= 2, `${incUnit} vs ${exUnit}`);
});

test("목록 상품 — 대표 단가·최고가·말", () => {
  assert.equal(productCustomerPrice({ basePrice: 5455, grossPrice: 6000 }), 6000);
  assert.equal(productCustomerPrice({ basePrice: 5455 }), 6001);
  assert.equal(productCustomerPrice({ basePrice: 5455, grossPrice: 6000, taxCategory: "EXEMPT" }), 5455);
  assert.equal(productCustomerMaxPrice({ maxPrice: 1000 }), 1100);
  assert.equal(productCustomerMaxPrice({ maxPrice: null }), null);
  assert.equal(productPriceNote({ taxCategory: "EXEMPT" }), "면세");
  assert.equal(productPriceNote({}), "부가세 포함");
});

test("낙찰가 중앙값(공급가액)을 같은 축으로 — 과세는 ×1.1, 면세는 그대로", () => {
  const benchmark = { medianPrice: 10000, sampleCount: 5, windowDays: 180, asOf: "2026-12-16" };
  assert.equal(customerMedianPrice(benchmark), 11000);
  assert.equal(customerMedianPrice(benchmark, { taxCategory: "EXEMPT" }), 10000);
});

test("가격 막대의 양 끝은 고객 단가 축 — 공급사 점과 기준선이 같은 축이다", () => {
  const offers = [offer({ offerId: "a", price: 9000 }), offer({ offerId: "b", price: 11000, priceRank: 2 })];
  const benchmark = { medianPrice: 10000, sampleCount: 5, windowDays: 180, asOf: "2026-12-16" };
  const range = bandRange(offers, 1, benchmark);
  // 9,900(9,000 포함) ~ 12,100(11,000 포함)을 담는다. 공급가 축(9,000 ~ 11,000)이면 12,100 이 밖으로 나간다.
  assert.ok(range.min < 9900 && range.max > 12100, JSON.stringify(range));
});

test("세모가 과세 줄 전부에 포함가를 실으면 «보이는 단가 × 수량» 의 합 = 장바구니 합계(무작위 2만 장바구니)", async () => {
  const { calculateCartAmounts } = await import("./cart-amounts.ts");
  let seed = 20261216;
  const rand = n => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  for (let cart = 0; cart < 20_000; cart += 1) {
    const lines = Array.from({ length: 1 + rand(8) }, () => {
      const taxFree = rand(10) === 0;
      const supply = 1 + rand(300_000);
      // 세모 스위치 뒤: 과세 줄은 원래 포함가 또는 별도가 × 1.1 반올림이 grossPrice 로 온다
      const gross = taxFree ? null : rand(2) === 0 ? supply + Math.round(supply * 0.1) : 10 * (1 + rand(30_000));
      return { unitPrice: supply, unitGrossPrice: gross, taxFree, quantity: 1 + rand(300) };
    });
    const shown = lines.reduce((sum, line) => sum + customerUnitPrice(line) * line.quantity, 0);
    const amounts = calculateCartAmounts(lines);
    if (shown !== amounts.total) assert.fail(`cart ${cart}: 줄 합 ${shown} ≠ 합계 ${amounts.total}`);
  }
});

test("링크 구매 창의 단가 = 장바구니 단가 = 1개 합계(별도가 링크, 무작위 3만 건)", async () => {
  const { calculateCartAmounts } = await import("./cart-amounts.ts");
  let seed = 7;
  const rand = n => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  for (let i = 0; i < 30_000; i += 1) {
    const link = { linkPrice: 100 + rand(500_000), shipping: rand(2) ? 0 : rand(10_000), errandFee: 2000, includeVat: false, shopName: "가게" };
    const quantity = 1 + rand(50);
    const quote = quoteLinkPrice({ linkPrice: link.linkPrice, shipping: link.shipping, quantity, includeVat: false });
    if (!quote) continue;
    const panel = customerUnitPrice({ unitPrice: quote.unitPrice }); // 링크 단가 그대로(없앤 «링크로 바로 사기» 창이 찍던 값)
    const cart = customerUnitPriceAt(offer({ link }), quantity); // 장바구니 줄 단가
    const total = calculateCartAmounts([{ unitPrice: quote.unitPrice, quantity: 1 }]).total;
    if (panel !== cart || cart !== total) assert.fail(`${JSON.stringify(link)} × ${quantity}: 창 ${panel} 장바구니 ${cart} 합계 ${total}`);
  }
});

test("면세 상품의 링크 오퍼 — 단가도 합계도 부가세 없이(두 함수의 면세 판단이 같다)", async () => {
  const { calculateCartAmounts } = await import("./cart-amounts.ts");
  const link = { linkPrice: 9000, shipping: 0, errandFee: 2000, includeVat: false, shopName: "가게" };
  const exempt = offer({ link, taxCategory: "EXEMPT" });
  const unit = customerUnitPriceAt(exempt, 1);
  const quote = quoteLinkPrice({ linkPrice: 9000, shipping: 0, quantity: 1, includeVat: false });
  assert.equal(unit, quote.unitPrice);
  assert.equal(calculateCartAmounts([{ unitPrice: quote.unitPrice, taxFree: true, quantity: 1 }]).total, unit);
  // 상품 쪽 면세도 같다
  assert.equal(customerUnitPriceAt(offer({ link }), 1, { taxCategory: "ZERO_RATED" }), quote.unitPrice);
});

test("«최저 대비» — 공급가가 같은 두 업체 중 포함가 업체를 골라도 «+-1원» 이 아니라 «최저 단가»", () => {
  const auto = customerUnitPriceAt(offer({ offerId: "a", price: 5455 }), 1); // 6,001
  const picked = customerUnitPriceAt(offer({ offerId: "b", price: 5455, grossPrice: 6000, priceRank: 2 }), 1); // 6,000
  assert.equal(auto, 6001);
  assert.equal(picked, 6000);
  assert.equal(extraOverLowest(picked, auto), null);
  assert.equal(extraOverLowest(auto, auto), null);
  assert.equal(extraOverLowest(6100, 6001), 99);
});

test("조합 카드 금액 = 장바구니 청구 총액(부가세 포함) — 예: A4 23,900원 1개 + 배송비 3,000원 = 29,590원", async () => {
  const { combinationAmounts } = await import("./cart-combination.ts");
  const line = { unitPrice: 23900, unitGrossPrice: null, taxFree: false, quantity: 1 };
  assert.equal(combinationAmounts({ lines: [line], shipping: 3000 }).total, 29590);
  // 같은 품목을 배송비 없이 한 곳에서 사면 26,290원 — 차이 3,300원(배송비 3,000 + 부가세 300)
  assert.equal(combinationAmounts({ lines: [line], shipping: 0 }).total, 26290);
});

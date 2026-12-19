// 장바구니 줄 표시값 1원 대조 — `npm test` (node --test, 의존성 없음).
//
// 대표 규칙 «합계 = 보이는 단가 × 수량». 장바구니 화면이 실제로 찍는 값으로 잰다:
//   - 줄(`CartItem`)      : line.customerUnitPrice × line.quantity  (보이는 단가 × 수량 = 줄 합계)
//   - 요약(`CartSummary`) : combinationAmounts(result).total          (총 결제 금액)
// 조합(`combine`)이 업체·구간·과세 구분을 정한 뒤의 줄이다 — 손으로 만든 금액 줄이 아니다.
//
// 세모네모 포함가 스위치(세모 #2171·#2175)가 켜져 과세 줄 전부에 포함가(grossPrice)가 실려 오면
// «줄 합계의 합 = 총 결제 금액» 이 1원까지 맞아야 한다. 배송비는 공급가액이라 부가세가 따로 붙는다(아래 시험).
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { combine, combinationAmounts } = await import("./cart-combination.ts");
const { supplyFromGross, vatFromSupply, lineTotal } = await import("./cart-amounts.ts");
const { stubProduct } = await import("./catalog-stub.ts");

/** 장바구니 화면이 찍는 값 — 줄마다 «단가 × 수량 = 줄 합계», 그 합 */
function shown(result) {
  const rows = result.lines.map(line => ({
    id: line.product.id,
    unit: line.customerUnitPrice,
    quantity: line.quantity,
    lineTotal: line.customerUnitPrice * line.quantity,
  }));
  return { rows, sum: rows.reduce((total, row) => total + row.lineTotal, 0) };
}

let seed = 20261218;
const rand = n => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed % n;
};

function offer(fields) {
  return {
    offerId: "o",
    price: 1000,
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

/**
 * 세모 스위치가 켜진 피드 모양의 무작위 상품 — 과세 오퍼는 포함가를 싣고 공급가는 그 포함가에서 역산한다
 * (세모 #2162 applyGrossPrice 와 같은 모양). 면세 상품·면세 오퍼가 섞이고, 구간도 구간 포함가를 싣는다.
 */
function switchedProduct(id) {
  const exemptProduct = rand(5) === 0;
  const offers = Array.from({ length: 1 + rand(3) }, (_, index) => {
    const exempt = exemptProduct || rand(8) === 0;
    const gross = 10 * (10 + rand(20_000)); // 100 ~ 200,090원, 업체가 정한 포함가
    const price = exempt ? gross : supplyFromGross(gross);
    const tiers =
      rand(3) === 0
        ? [{ minQuantity: 10 + rand(40), price: exempt ? gross - 50 : supplyFromGross(gross - 50), grossPrice: exempt ? null : gross - 50 }]
        : [];
    return offer({
      offerId: `${id}:${index}`,
      price,
      grossPrice: exempt ? null : gross,
      taxCategory: exempt ? "EXEMPT" : "TAXABLE",
      priceRank: index + 1,
      supplierId: `s${index}`,
      supplierName: `업체${index}`,
      tiers,
    });
  });
  return {
    id,
    name: `상품 ${id}`,
    basePrice: Math.min(...offers.map(o => o.price)),
    taxCategory: exemptProduct ? "EXEMPT" : "TAXABLE",
    offers,
  };
}

test("스위치 켠 피드 · 배송비 없음 — 줄마다 보이는 단가 × 수량, 그 합 = 총 결제 금액(무작위 1만 장바구니 · 두 조합)", () => {
  for (let cart = 0; cart < 10_000; cart += 1) {
    const inputs = Array.from({ length: 1 + rand(8) }, (_, index) => ({
      product: switchedProduct(`p${cart}-${index}`),
      quantity: 1 + rand(120),
    }));
    for (const mode of ["best", "single"]) {
      const result = combine(inputs, mode);
      const { rows, sum } = shown(result);
      // 줄 합계 = 금액 엔진이 그 줄을 세는 값(포함 줄은 포함가 × 수량, 면세 줄은 단가 × 수량)
      for (const line of result.lines) {
        const engine = lineTotal({ unitPrice: line.unitPrice, unitGrossPrice: line.unitGrossPrice, taxFree: line.taxFree, quantity: line.quantity });
        if (line.customerUnitPrice * line.quantity !== engine) {
          assert.fail(`${line.product.id} × ${line.quantity}: 보이는 ${line.customerUnitPrice * line.quantity} ≠ 엔진 ${engine}`);
        }
      }
      const total = combinationAmounts(result).total;
      if (sum !== total) assert.fail(`cart ${cart} ${mode}: 줄 합 ${sum} ≠ 총 결제 금액 ${total} ${JSON.stringify(rows)}`);
    }
  }
});

test("스위치 켠 피드 · 배송비 있음 — 줄 합 + 배송비 + 배송비 부가세 = 총 결제 금액(면세 줄만이면 배송비 부가세 0)", () => {
  for (let cart = 0; cart < 5_000; cart += 1) {
    const inputs = Array.from({ length: 1 + rand(6) }, (_, index) => {
      const product = switchedProduct(`q${cart}-${index}`);
      product.offers = product.offers.map(o => ({ ...o, shippingFee: 3000, freeShippingOver: rand(2) ? 50_000 : null }));
      return { product, quantity: 1 + rand(30) };
    });
    const result = combine(inputs, "best");
    const { sum } = shown(result);
    const amounts = combinationAmounts(result);
    // 배송비는 주된 거래를 따른다 — 면세 줄만 있으면 면세(대표 2026-12-19)
    const shippingVat = result.lines.every(line => line.taxFree) ? 0 : vatFromSupply(amounts.shipping);
    assert.equal(sum + amounts.shipping + shippingVat, amounts.total, `cart ${cart}`);
  }
});

test("예시 카탈로그 그대로(별도가 줄) — 단가가 10원 단위라 ×1.1 이 딱 떨어져 줄 합 = 총 결제 금액", () => {
  // 로컬 데모 화면(세모 키 없음)이 쓰는 카탈로그. 포함가·면세가 없다 — 화면 찍을 때는 응답을 바꿔 섞는다.
  const ids = ["st-a4-80", "st-toner-d111s", "st-monami-153", "st-kleenex-180", "st-ethanol-95"];
  const inputs = ids.map((id, index) => ({ product: stubProduct(id, true), quantity: [3, 1, 25, 12, 2][index] }));
  const result = combine(inputs, "best");
  const { sum } = shown(result);
  const amounts = combinationAmounts(result);
  assert.equal(sum + amounts.shipping + vatFromSupply(amounts.shipping), amounts.total);
});

test("포함가가 안 실린 별도가 줄이 섞이면 어긋날 수 있다 — 그래서 스위치가 먼저다(차이는 별도 줄 수량 × 0.5원 안)", () => {
  // 1,005원 × 1.1 = 1,105.5 → 보이는 단가 1,106원. 100개면 110,600원이지만 부가세는 합계에서 한 번(100,500 × 0.1)
  // 이라 총 결제 금액은 110,550원 — 50원 차이. 세모가 과세 줄 전부에 포함가를 실으면 이 줄이 생기지 않는다.
  const product = { id: "x", name: "별도가 상품", basePrice: 1005, offers: [offer({ offerId: "x:0", price: 1005 })] };
  const result = combine([{ product, quantity: 100 }], "best");
  assert.equal(shown(result).sum, 110_600);
  assert.equal(combinationAmounts(result).total, 110_550);

  // 무작위로 별도 줄을 섞어도 차이는 Σ(별도 줄 수량) × 0.5 + 0.5 를 넘지 않는다
  for (let cart = 0; cart < 5_000; cart += 1) {
    const inputs = Array.from({ length: 1 + rand(6) }, (_, index) => {
      const product = switchedProduct(`r${cart}-${index}`);
      if (rand(2) === 0) {
        // 포함가 없는 별도가 오퍼(스위치 전 모양)
        product.offers = product.offers.map(o => (o.taxCategory === "EXEMPT" ? o : { ...o, price: 100 + rand(200_000), grossPrice: null, tiers: [] }));
        product.basePrice = Math.min(...product.offers.map(o => o.price));
      }
      return { product, quantity: 1 + rand(60) };
    });
    const result = combine(inputs, "best");
    const exclusiveQuantity = result.lines.filter(line => !line.taxFree && line.unitGrossPrice == null).reduce((s, line) => s + line.quantity, 0);
    const diff = Math.abs(shown(result).sum - combinationAmounts(result).total);
    assert.ok(diff <= exclusiveQuantity * 0.5 + 0.5, `cart ${cart}: 차이 ${diff} > ${exclusiveQuantity * 0.5 + 0.5}`);
  }
});

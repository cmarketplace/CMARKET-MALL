// 장바구니 금액 — `npm test` (node --test, 의존성 없음).
// 기준은 세모 주문 금액(`storefront-order-amounts.ts` → `calculateQuoteAmounts`)이다. 몰 장바구니·견적서와
// 세모 주문서·영수증·계산서가 1원까지 같아야 하므로, 세모 산식을 그대로 옮긴 `semoOrderAmounts` 와 대조한다.
import { test } from "node:test";
import assert from "node:assert/strict";

const { calculateCartAmounts, supplyFromGross, lineTotal, lineSupply, amountRows, onlyTaxFree } = await import("./cart-amounts.ts");

/**
 * 세모 `calculateStorefrontOrderAmounts` 를 그대로 옮긴 것(2026-12-16 main 기준).
 * 줄: { quantity, salePrice, priceTaxType: 'EXCLUSIVE'|'INCLUSIVE', taxCategory: 'TAXABLE'|'EXEMPT'|'ZERO_RATED' }
 */
function semoOrderAmounts(lines) {
  const sum = ls => ls.reduce((s, l) => s + l.quantity * l.salePrice, 0);
  const taxable = lines.filter(l => l.taxCategory === "TAXABLE");
  const exemptSupply = sum(lines.filter(l => l.taxCategory !== "TAXABLE"));
  // EXCLUSIVE: 공급가액 = round(합) → 부가세 = round(공급가액 × 10%)
  const exSupply = Math.round(sum(taxable.filter(l => l.priceTaxType === "EXCLUSIVE")));
  const exVat = Math.round(exSupply * 0.1);
  // INCLUSIVE: 총액 = round(합) → 공급가액 = ⌊(20X+11)/22⌋ → 부가세 = 나머지
  const inTotal = Math.round(sum(taxable.filter(l => l.priceTaxType === "INCLUSIVE")));
  const inSupply = Math.floor((20 * inTotal + 11) / 22);
  const totalSupply = exSupply + inSupply + Math.round(exemptSupply);
  const totalVat = exVat + (inTotal - inSupply);
  return { supply: totalSupply, vat: totalVat, total: totalSupply + totalVat };
}

/** 몰 줄 → 세모가 계산할 줄(세모가 grossPrice 를 INCLUSIVE 로 넘기기 시작한 뒤의 모양). */
function toSemoLine(line) {
  const taxCategory = line.taxFree ? "EXEMPT" : "TAXABLE";
  if (!line.taxFree && typeof line.unitGrossPrice === "number") {
    return { quantity: line.quantity, salePrice: line.unitGrossPrice, priceTaxType: "INCLUSIVE", taxCategory };
  }
  return { quantity: line.quantity, salePrice: line.unitPrice, priceTaxType: "EXCLUSIVE", taxCategory };
}

const pick = ({ supply, vat, total }) => ({ supply, vat, total });

test("포함가 6,000원 × 100개 = 600,000원 (예전 계산은 600,050원)", () => {
  const amounts = calculateCartAmounts([{ unitPrice: 5_455, unitGrossPrice: 6_000, quantity: 100 }]);
  assert.deepEqual(pick(amounts), { supply: 545_455, vat: 54_545, total: 600_000 });

  // 포함가가 없으면 예전과 똑같다
  const legacy = calculateCartAmounts([{ unitPrice: 5_455, quantity: 100 }]);
  assert.deepEqual(pick(legacy), { supply: 545_500, vat: 54_550, total: 600_050 });
});

test("면세 줄은 부가세 0 — 오피스디포 [면세] 과일바구니", () => {
  const amounts = calculateCartAmounts([
    { unitPrice: 98_200, quantity: 2, taxFree: true },
    { unitPrice: 6_273, quantity: 10 },
  ]);
  assert.deepEqual(pick(amounts), { supply: 196_400 + 62_730, vat: 6_273, total: 196_400 + 62_730 + 6_273 });
});

test("면세 줄은 포함가가 와도 1.1 로 나누지 않는다", () => {
  const amounts = calculateCartAmounts([{ unitPrice: 7_000, unitGrossPrice: 7_000, quantity: 3, taxFree: true }]);
  assert.deepEqual(pick(amounts), { supply: 21_000, vat: 0, total: 21_000 });
});

test("세 축이 섞여도 세모 주문 금액과 1원까지 같다", () => {
  const lines = [
    { unitPrice: 5_455, unitGrossPrice: 6_000, quantity: 100 },
    { unitPrice: 6_273, unitGrossPrice: 6_900, quantity: 7 },
    { unitPrice: 1_234, quantity: 13 },
    { unitPrice: 7_500, quantity: 4, taxFree: true },
  ];
  assert.deepEqual(pick(calculateCartAmounts(lines)), semoOrderAmounts(lines.map(toSemoLine)));
});

test("무작위 장바구니 2만 개 — 세모 주문 금액과 같고, 공급가액 + 부가세 = 합계", () => {
  let seed = 20261216;
  const rand = n => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  for (let round = 0; round < 20_000; round++) {
    const lines = Array.from({ length: 1 + rand(8) }, () => {
      const gross = 100 + rand(500_000);
      const kind = rand(3);
      if (kind === 0) return { unitPrice: supplyFromGross(gross), unitGrossPrice: gross, quantity: 1 + rand(300) };
      if (kind === 1) return { unitPrice: gross, quantity: 1 + rand(300), taxFree: rand(4) === 0 };
      return { unitPrice: supplyFromGross(gross), unitGrossPrice: null, quantity: 1 + rand(300) };
    });
    const amounts = calculateCartAmounts(lines);
    assert.deepEqual(pick(amounts), semoOrderAmounts(lines.map(toSemoLine)), JSON.stringify(lines));
    assert.equal(amounts.supply + amounts.shipping + amounts.vat, amounts.total);
  }
});

test("supplyFromGross 는 Math.round(X / 1.1) 과 같다(부동소수 오차 없이)", () => {
  for (let x = 0; x <= 200_000; x++) {
    assert.equal(supplyFromGross(x), Math.round(x / 1.1), String(x));
  }
  assert.equal(supplyFromGross(1_100), 1_000);
});

test("포함가가 0·소수·음수·문자면 공급가액으로 계산한다(0원 줄이 생기지 않게)", () => {
  for (const bad of [0, 6_000.5, -1, Number.NaN, "6000"]) {
    const amounts = calculateCartAmounts([{ unitPrice: 5_455, unitGrossPrice: bad, quantity: 100 }]);
    assert.equal(amounts.total, 600_050, String(bad));
  }
});

test("배송비는 별도 축과 함께 부가세를 낸다(과세 줄이 있으면 예전과 같다)", () => {
  const amounts = calculateCartAmounts([{ unitPrice: 10_000, quantity: 1 }], { shipping: 3_000 });
  assert.deepEqual(amounts, { supply: 10_000, shipping: 3_000, vat: 1_300, total: 14_300, shippingPayable: 3_300 });
  // 과세·면세가 섞여도 배송비 전부를 과세로(나누는 법은 대표 확인 전 — PR 본문)
  const mixed = calculateCartAmounts(
    [{ unitPrice: 10_000, quantity: 1 }, { unitPrice: 20_000, quantity: 1, taxFree: true }],
    { shipping: 3_000 },
  );
  assert.deepEqual(mixed, { supply: 30_000, shipping: 3_000, vat: 1_300, total: 34_300, shippingPayable: 3_300 });
});

test("면세 줄만 있는 주문은 배송비도 면세 — 부가세 0(부수 용역은 주된 거래를 따름, 대표 2026-12-19)", () => {
  const amounts = calculateCartAmounts([{ unitPrice: 39_500, quantity: 1, taxFree: true }], { shipping: 3_000 });
  assert.deepEqual(amounts, { supply: 39_500, shipping: 3_000, vat: 0, total: 42_500, shippingPayable: 3_000 });
  // 빈 장바구니는 «면세만» 이 아니다
  assert.deepEqual(calculateCartAmounts([], { shipping: 3_000 }), { supply: 0, shipping: 3_000, vat: 300, total: 3_300, shippingPayable: 3_300 });
});

test("배송비 1원 대조 — 무작위 2만 개: 배송비를 «주된 거래의 과세 구분을 따르는 한 줄» 로 넣은 세모 주문 금액과 1원까지 같다", () => {
  // 세모 산식(위 semoOrderAmounts)에 배송비를 별도가 한 줄로 더한다 — 면세 줄만 있으면 EXEMPT, 아니면 TAXABLE.
  // 몰 계산은 배송비를 공급가액(supply)에 넣지 않으므로 대조는 «공급가액 + 배송비 · 부가세 · 총액» 으로 한다.
  let seed = 20261219;
  const rand = n => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  let exemptOnly = 0;
  for (let round = 0; round < 20_000; round++) {
    const allExempt = rand(3) === 0;
    const lines = Array.from({ length: 1 + rand(6) }, () => {
      const gross = 100 + rand(500_000);
      if (allExempt) return { unitPrice: gross, quantity: 1 + rand(300), taxFree: true };
      const kind = rand(3);
      if (kind === 0) return { unitPrice: supplyFromGross(gross), unitGrossPrice: gross, quantity: 1 + rand(300) };
      if (kind === 1) return { unitPrice: gross, quantity: 1 + rand(300), taxFree: rand(3) === 0 };
      return { unitPrice: supplyFromGross(gross), unitGrossPrice: null, quantity: 1 + rand(300) };
    });
    const shipping = rand(2) ? 0 : 1 + rand(9_999);
    const taxFreeOnly = lines.every(line => line.taxFree === true);
    if (taxFreeOnly) exemptOnly += 1;
    const shippingLine = { quantity: 1, salePrice: shipping, priceTaxType: "EXCLUSIVE", taxCategory: taxFreeOnly ? "EXEMPT" : "TAXABLE" };
    const semo = semoOrderAmounts([...lines.map(toSemoLine), shippingLine]);
    const mall = calculateCartAmounts(lines, { shipping });
    assert.deepEqual(
      { supply: mall.supply + mall.shipping, vat: mall.vat, total: mall.total },
      semo,
      JSON.stringify({ lines, shipping }),
    );
    // 요약 칸 세 줄 합 = 총액(배송비가 면세면 «면세», 과세면 부가세 포함)
    const rows = amountRows(mall, { taxFreeOnly });
    assert.equal(rows.reduce((sum, row) => sum + row.amount, 0), mall.total);
    if (taxFreeOnly) assert.equal(mall.vat, 0);
  }
  assert.ok(exemptOnly > 5_000, `면세만 있는 장바구니 ${exemptOnly}개`);
});

test("줄 합계는 포함 줄이면 포함가 × 수량", () => {
  assert.equal(lineTotal({ unitPrice: 5_455, unitGrossPrice: 6_000, quantity: 100 }), 600_000);
  assert.equal(lineTotal({ unitPrice: 5_455, quantity: 100 }), 545_500);
  assert.equal(lineTotal({ unitPrice: 7_000, unitGrossPrice: 7_000, quantity: 2, taxFree: true }), 14_000);
});

test("줄 공급가액은 포함 줄이면 포함가 × 수량에서 역산 — 요약 공급가액과 같다", () => {
  const line = { unitPrice: 5_455, unitGrossPrice: 6_000, quantity: 100 };
  assert.equal(lineSupply(line), 545_455);
  assert.equal(lineSupply(line), calculateCartAmounts([line]).supply);
  assert.equal(lineSupply({ unitPrice: 5_455, quantity: 100 }), 545_500);
  assert.equal(lineSupply({ unitPrice: 98_200, unitGrossPrice: 98_200, quantity: 3, taxFree: true }), 294_600);
  assert.equal(lineSupply({ unitPrice: 5_455, unitGrossPrice: 0, quantity: 100 }), 545_500);
});

/* ── 요약 칸 금액 줄 — 배송비는 부가세 포함으로(대표 2026-12-19) ─────────────── */

const rowMap = rows => Object.fromEntries(rows.map(r => [r.key, r]));

test("요약 줄 — 배송비는 부가세 포함, 부가세 줄은 나머지(상품 부가세), 세 줄 합 = 총액", () => {
  const amounts = calculateCartAmounts([{ unitPrice: 10_000, quantity: 3 }], { shipping: 3_000 });
  assert.deepEqual(amounts, { supply: 30_000, shipping: 3_000, vat: 3_300, total: 36_300, shippingPayable: 3_300 });
  const rows = amountRows(amounts);
  assert.deepEqual(rows.map(r => r.key), ["supply", "vat", "shipping"]);
  const m = rowMap(rows);
  assert.equal(m.shipping.amount, 3_300);
  assert.equal(m.shipping.text, "3,300원(부가세 포함)");
  assert.equal(m.vat.amount, 3_000);
  assert.equal(rows.reduce((sum, r) => sum + r.amount, 0), amounts.total);
});

test("요약 줄 — 배송비가 없으면 «무료», 부가세 줄은 그대로", () => {
  const amounts = calculateCartAmounts([{ unitPrice: 5_455, unitGrossPrice: 6_000, quantity: 100 }]);
  const m = rowMap(amountRows(amounts));
  assert.equal(m.shipping.text, "무료");
  assert.equal(m.vat.amount, amounts.vat);
  assert.equal(m.supply.amount + m.vat.amount, amounts.total);
});

test("요약 줄 — 면세 줄만 있으면 배송비도 면세(공급가액 · 배송비 «N원(면세)» · 부가세 0)", () => {
  const lines = [{ unitPrice: 20_000, quantity: 2, taxFree: true }];
  assert.equal(onlyTaxFree(lines), true);
  const amounts = calculateCartAmounts(lines, { shipping: 3_000 });
  assert.deepEqual(amounts, { supply: 40_000, shipping: 3_000, vat: 0, total: 43_000, shippingPayable: 3_000 });
  const rows = amountRows(amounts, { taxFreeOnly: true });
  assert.deepEqual(rows.map(r => [r.key, r.text]), [
    ["supply", "40,000원"],
    ["vat", "0원"],
    ["shipping", "3,000원(면세)"],
  ]);
  // 면세 몫을 넘겨받아도 같다
  assert.deepEqual(amountRows(amounts, { shippingTaxFree: 3_000 }).map(r => r.text), ["40,000원", "0원", "3,000원(면세)"]);
  // 이 규칙 전에 낸 금액(배송비에 부가세 300)은 «면세» 라고 적지 않는다
  assert.equal(amountRows({ supply: 40_000, shipping: 3_000, vat: 300, total: 43_300 }, { taxFreeOnly: true })[2].text, "3,000원");
  assert.equal(rows.reduce((sum, r) => sum + r.amount, 0), amounts.total);
  // 과세 줄이 하나라도 있으면 포함가로
  assert.equal(onlyTaxFree([...lines, { unitPrice: 1_000, quantity: 1 }]), false);
  assert.equal(onlyTaxFree([]), false);
});

test("요약 줄 — 무작위 장바구니 2,000개에서 세 줄 합 = 총액, 부가세 줄은 0 이상", () => {
  let seed = 20261219;
  const rand = n => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % n;
  };
  for (let i = 0; i < 2_000; i++) {
    const lines = Array.from({ length: 1 + rand(6) }, () => {
      const unitPrice = 1 + rand(90_000);
      const kind = rand(3);
      return kind === 0
        ? { unitPrice, quantity: 1 + rand(40) }
        : kind === 1
          ? { unitPrice, unitGrossPrice: Math.round(unitPrice * 1.1) + rand(3) - 1, quantity: 1 + rand(40) }
          : { unitPrice, quantity: 1 + rand(40), taxFree: true };
    });
    const amounts = calculateCartAmounts(lines, { shipping: rand(2) ? 0 : 1 + rand(9_999) });
    const rows = amountRows(amounts, { taxFreeOnly: onlyTaxFree(lines) });
    assert.equal(rows.reduce((sum, r) => sum + r.amount, 0), amounts.total);
    assert.ok(rowMap(rows).vat.amount >= 0);
  }
});

test("요약 줄 — 서버 주문의 부가세가 배송비 몫보다 작으면(배송비에 부가세 없음) 떼지 않고 그대로", () => {
  const rows = amountRows({ supply: 0, shipping: 3_000, vat: 0, total: 3_000 });
  assert.deepEqual(rows.map(r => [r.key, r.text]), [
    ["supply", "0원"],
    ["shipping", "3,000원"],
    ["vat", "0원"],
  ]);
});

test("배송비 포함가 축 — 3,000원(부가세 포함)은 손님이 3,000원 그대로 내고, 상품 축과 섞지 않고 한 번 역산(대표 2026-12-19)", () => {
  // 과세 포함가 상품 22,000 + 포함가 배송비 3,000 → 배송비 공급가액 2,727 · 부가세 273, 상품은 20,000 · 2,000 그대로
  const lines = [{ unitPrice: 10_000, unitGrossPrice: 11_000, quantity: 2 }];
  const a = calculateCartAmounts(lines, { shippingParts: { exclusiveTaxable: 0, inclusiveTaxable: 3_000, taxFree: 0 } });
  assert.deepEqual(a, { supply: 20_000, shipping: 2_727, vat: 2_273, total: 25_000, shippingPayable: 3_000 });
  assert.deepEqual(amountRows(a, { shippingTaxFree: 0 }).map(r => [r.key, r.text]), [
    ["supply", "20,000원"],
    ["vat", "2,000원"],
    ["shipping", "3,000원(부가세 포함)"],
  ]);
  // 면세 몫(포함가 = 공급가액)은 그대로, 섞인 축은 각자
  const mixed = calculateCartAmounts([{ unitPrice: 10_000, quantity: 1 }, { unitPrice: 30_000, quantity: 1, taxFree: true }], {
    shippingParts: { exclusiveTaxable: 0, inclusiveTaxable: 750, taxFree: 2_250 },
  });
  assert.deepEqual(mixed, { supply: 40_000, shipping: 2_932, vat: 1_068, total: 44_000, shippingPayable: 3_000 });
});

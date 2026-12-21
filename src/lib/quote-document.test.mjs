// 견적서 보기·«이 견적으로 주문» 판단 — `npm test` (node --test, 의존성 없음).
// 장바구니를 견적서로 다시 세웠을 때 결제 화면이 그 견적번호를 그대로 쓰는가(= 견적 단가로 잠기는가)를 본다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { quoteLineAmount, quoteAmountRows, isCartQuote, cartHoldsQuote, planQuoteCart, reissueCombination } = await import("./quote-document.ts");
const { isQuoteValid, quoteMatchesLines } = await import("./quote-types.ts");
const { combine } = await import("./cart-combination.ts");
const { stubProduct } = await import("./catalog-stub.ts");

const product = id => stubProduct(id, true);
const A4 = product("st-a4-80");
const TONER = product("st-toner-d111s");
const PEN = product("st-monami-153");

/** 결제 화면이 보내는 주문 줄의 키 — `place-order.ts` `toOrderLine` 과 같은 규칙(그 파일은 TS 문법 때문에 node 로 바로 못 읽는다). */
const toOrderLine = line => ({
  itemId: line.product.id,
  quantity: line.quantity,
  offerId: line.offer.offerId.startsWith("base:") ? null : line.offer.offerId,
});

/** 장바구니 조합 결과로 견적서를 만든다 — 견적 발급 라우트(`/api/shop/quotes`)와 같은 줄 모양. */
function quoteOf(inputs, mode, extra = {}) {
  const result = combine(inputs, mode);
  return {
    quoteNo: "Q-20261218-0001",
    kind: "CART",
    validUntil: "2026-12-25T07:00:00.000Z",
    lines: result.lines.map(line => ({ itemId: line.product.id, name: line.product.name, quantity: line.quantity, offerId: line.offer.offerId })),
    ...extra,
  };
}

const offerOf = (p, supplierId) => p.offers.find(offer => offer.supplierId === supplierId).offerId;

test("줄 금액 = 보이는 단가 × 수량 — 별도·포함·면세", () => {
  // 포함가가 없는 과세 줄(스위치 전 견적서)은 세모가 적은 공급가 단가 그대로 — 몰이 ×1.1 하지 않고 «부가세 별도» 라고 적는다
  assert.deepEqual(quoteLineAmount({ quantity: 3, unitPrice: 1000 }), { unitPrice: 1000, amount: 3000, note: "부가세 별도" });
  // 포함가로 정한 줄은 포함가를 보인다(공급가 909 × 3 이 아니라 1,100 × 3)
  assert.deepEqual(quoteLineAmount({ quantity: 3, unitPrice: 1000, unitGrossPrice: 1100 }), {
    unitPrice: 1100,
    amount: 3300,
    note: "부가세 포함",
  });
  // 면세 줄은 포함가가 와도 단가 그대로(부가세가 없다)
  assert.deepEqual(quoteLineAmount({ quantity: 2, unitPrice: 500, unitGrossPrice: 550, taxFree: true }), {
    unitPrice: 500,
    amount: 1000,
    note: "면세",
  });
  // 0원·소수 포함가는 «포함가 없음» 으로 본다(cart-amounts 와 같은 규칙)
  assert.equal(quoteLineAmount({ quantity: 1, unitPrice: 700, unitGrossPrice: 0 }).unitPrice, 700);
  assert.equal(quoteLineAmount({ quantity: 1, unitPrice: 700, unitGrossPrice: 770.5 }).unitPrice, 700);
});

test("합계 줄 — 새 견적서는 배송비 부가세 포함, 스위치 전 옛 견적서(별도 줄)는 그대로(대표 2026-12-19)", () => {
  const rowsOf = quote => quoteAmountRows(quote).map(row => [row.key, row.text]);
  const totals = { supply: 30_000, shipping: 3_000, vat: 3_300, total: 36_300 };
  // 새 견적서 — 과세 줄이 모두 포함가
  const fresh = { lines: [{ quantity: 3, unitPrice: 10_000, unitGrossPrice: 11_000, taxFree: false }], ...totals };
  assert.deepEqual(rowsOf(fresh), [
    ["supply", "30,000원"],
    ["vat", "3,000원"],
    ["shipping", "3,300원(부가세 포함)"],
  ]);
  // 옛 견적서 — 포함가 없는 과세 줄(«부가세 별도»)이 있으면 손대지 않는다
  const legacy = { lines: [{ quantity: 3, unitPrice: 10_000, unitGrossPrice: null, taxFree: false }], ...totals };
  assert.deepEqual(rowsOf(legacy), [
    ["supply", "30,000원"],
    ["shipping", "3,000원"],
    ["vat", "3,300원"],
  ]);
  // 면세 줄만 — 배송비도 면세
  const exempt = { lines: [{ quantity: 1, unitPrice: 39_500, unitGrossPrice: null, taxFree: true }], supply: 39_500, shipping: 3_000, vat: 0, total: 42_500 };
  assert.deepEqual(rowsOf(exempt), [
    ["supply", "39,500원"],
    ["vat", "0원"],
    ["shipping", "3,000원(면세)"],
  ]);
  // 견적서가 면세 몫을 실었으면 그 값으로(섞인 묶음: 과세 몫 750 → 부가세 75)
  const split = { lines: [{ quantity: 1, unitPrice: 10_000, unitGrossPrice: 11_000, taxFree: false }, { quantity: 1, unitPrice: 30_000, unitGrossPrice: null, taxFree: true }], supply: 40_000, shipping: 3_000, shippingTaxFree: 2_250, vat: 1_075, total: 44_075 };
  assert.deepEqual(rowsOf(split), [
    ["supply", "40,000원"],
    ["vat", "1,000원"],
    ["shipping", "3,075원(부가세 포함)"],
  ]);
  // 세모 견적은 배송비가 없다 — «무료», 부가세는 그대로
  assert.deepEqual(rowsOf({ ...fresh, shipping: 0, vat: 3_000, total: 33_000 })[2], ["shipping", "무료"]);
  for (const quote of [fresh, legacy, exempt, split]) {
    assert.equal(quoteAmountRows(quote).reduce((sum, row) => sum + row.amount, 0), quote.total);
  }
});

test("유효기간 — 그 시각까지는 주문 가능, 1밀리초 지나면 지난 견적", () => {
  const quote = { validUntil: "2026-12-25T07:00:00.000Z" };
  assert.equal(isQuoteValid(quote, new Date("2026-12-25T07:00:00.000Z")), true);
  assert.equal(isQuoteValid(quote, new Date("2026-12-25T07:00:00.001Z")), false);
  assert.equal(isQuoteValid(quote, new Date("2026-12-18T07:00:00.000Z")), true);
});

test("구독 견적서·빈 견적서는 주문서로 잇지 않는다", () => {
  assert.equal(isCartQuote({ kind: "CART", lines: [{ itemId: "x" }] }), true);
  assert.equal(isCartQuote({ kind: "SUBSCRIPTION", lines: [] }), false);
  assert.equal(isCartQuote({ kind: "CART", lines: [] }), false);
});

test("장바구니가 견적서와 같으면 묻지 않고, 한 줄이라도 다르면 묻는다", () => {
  const quote = { lines: [{ itemId: "a", quantity: 2 }, { itemId: "b", quantity: 1 }] };
  const cart = (...rows) => rows.map(([id, quantity]) => ({ product: { id }, quantity }));
  assert.equal(cartHoldsQuote(quote, cart(["b", 1], ["a", 2])), true);
  assert.equal(cartHoldsQuote(quote, cart(["a", 2], ["b", 1], ["c", 1])), false, "더 담긴 품목");
  assert.equal(cartHoldsQuote(quote, cart(["a", 3], ["b", 1])), false, "수량 다름");
  assert.equal(cartHoldsQuote(quote, cart(["a", 2])), false, "빠진 품목");
  assert.equal(cartHoldsQuote(quote, []), false, "빈 장바구니 — 묻지 않는 쪽은 화면이 따로 가른다");
});

test("최저가 견적서 → 최저가 조합으로 다시 세우고, 결제 화면 판정을 통과한다", () => {
  const inputs = [
    { product: A4, quantity: 3, offerId: null },
    { product: TONER, quantity: 1, offerId: null },
  ];
  const quote = quoteOf(inputs, "best");
  const plan = planQuoteCart(quote, [TONER, A4], { lowestOnly: false });
  assert.equal(plan.ok, true);
  assert.equal(plan.mode, "best");
  const replay = combine(plan.lines, plan.mode).lines.map(toOrderLine);
  assert.equal(quoteMatchesLines(quote, replay, { ignoreOffers: false }), true);
});

test("업체 최소화 견적서 → «업체 최소화» 로 (최저가로 세우면 다른 업체가 나온다)", () => {
  const inputs = [
    { product: A4, quantity: 1, offerId: null },
    { product: PEN, quantity: 1, offerId: null },
  ];
  const quote = quoteOf(inputs, "single");
  // 전제: 이 두 품목은 최저가 조합과 업체 최소화 조합의 업체가 다르다(배송비 때문에)
  assert.notDeepEqual(
    combine(inputs, "best").lines.map(line => line.offer.supplierId),
    combine(inputs, "single").lines.map(line => line.offer.supplierId),
  );
  const plan = planQuoteCart(quote, [A4, PEN], { lowestOnly: false });
  assert.equal(plan.ok, true);
  assert.equal(plan.mode, "single");
});

test("발주기관이 두 방식에 없는 업체를 직접 고른 견적서 → 그 업체를 줄에 고정해 그대로 다시 세운다", () => {
  const inputs = [
    { product: A4, quantity: 2, offerId: null },
    { product: TONER, quantity: 1, offerId: null },
  ];
  const quote = quoteOf(inputs, "best");
  // 최저가 조합·업체 최소화 어느 쪽도 고르지 않는 A4 업체를 줄에 적는다(예전 화면에서 줄마다 고른 것)
  const picked = new Set(["best", "single"].map(mode => combine(inputs, mode).lines[0].offer.offerId));
  const other = A4.offers.find(offer => !picked.has(offer.offerId));
  assert.ok(other, "전제: 두 방식이 고르지 않는 A4 업체가 있다");
  quote.lines[0].offerId = other.offerId;
  const plan = planQuoteCart(quote, [A4, TONER], { lowestOnly: false });
  assert.equal(plan.ok, true);
  assert.equal(plan.mode, "best");
  assert.deepEqual(plan.lines.map(line => line.offerId), quote.lines.map(line => line.offerId));
  // 장바구니에 다시 담으면(고른 업체 고정) 견적서의 업체가 그대로 나온다
  assert.deepEqual(
    combine(plan.lines, plan.mode).lines.map(line => line.offer.offerId),
    quote.lines.map(line => line.offerId),
  );
  // 다시 발급도 고른 업체를 싣는다
  assert.deepEqual(
    reissueCombination(quote, plan).items.map(item => item.offerId),
    quote.lines.map(line => line.offerId),
  );
  // 공급기업은 업체를 고르지 않는다 — 같은 견적서여도 품목·수량만 맞추고 최저가
  const company = planQuoteCart(quote, [A4, TONER], { lowestOnly: true });
  assert.equal(company.ok, true);
  assert.ok(company.lines.every(line => line.offerId === null));
});

test("발주기관이 고른 업체가 판매를 접은 견적서 → «바뀜», 다시 발급은 최저가 조합", () => {
  const inputs = [
    { product: A4, quantity: 2, offerId: null },
    { product: TONER, quantity: 1, offerId: null },
  ];
  const quote = quoteOf(inputs, "best");
  quote.lines[0].offerId = "더-팔지-않는-오퍼";
  const plan = planQuoteCart(quote, [A4, TONER], { lowestOnly: false });
  assert.deepEqual(plan, { ok: false, reason: "CHANGED" });
  assert.equal(reissueCombination(quote, plan).mode, "best");
});

test("몰에서 내린 품목이 있으면 품명을 알려 주고 세우지 않는다", () => {
  const quote = quoteOf([{ product: A4, quantity: 1, offerId: null }, { product: PEN, quantity: 1, offerId: null }], "best");
  const plan = planQuoteCart(quote, [A4], { lowestOnly: false });
  assert.deepEqual(plan, { ok: false, reason: "MISSING", missing: [PEN.name] });
  assert.equal(reissueCombination(quote, plan), null);
});

test("견적서의 업체가 판매를 접었으면 «바뀜» — 다시 발급은 최저가 조합으로", () => {
  const quote = quoteOf([{ product: A4, quantity: 1, offerId: null }], "best");
  quote.lines[0].offerId = "st-a4-80:접은업체";
  const plan = planQuoteCart(quote, [A4], { lowestOnly: false });
  assert.deepEqual(plan, { ok: false, reason: "CHANGED" });
  assert.deepEqual(reissueCombination(quote, plan), {
    mode: "best",
    items: [{ itemId: "st-a4-80", quantity: 1, offerId: null }],
  });
});

test("다시 발급은 견적서와 같은 업체가 나오는 조합으로 — 업체 최소화 견적서는 업체 최소화로", () => {
  const inputs = [
    { product: A4, quantity: 1, offerId: null },
    { product: PEN, quantity: 1, offerId: null },
  ];
  const quote = quoteOf(inputs, "single");
  const again = reissueCombination(quote, planQuoteCart(quote, [A4, PEN], { lowestOnly: false }));
  assert.equal(again.mode, "single");
  // 방식만으로 같은 업체가 나오는 견적서는 업체를 줄에 고정하지 않는다(장바구니에 «고른 업체» 를 남기지 않게)
  assert.deepEqual(
    again.items.map(item => [item.itemId, item.quantity, item.offerId]),
    quote.lines.map(line => [line.itemId, line.quantity, null]),
  );
  // 그 방식으로 다시 세우면 견적서의 업체가 그대로 나온다
  const replay = combine(
    again.items.map(item => ({ product: item.itemId === A4.id ? A4 : PEN, quantity: item.quantity, offerId: item.offerId })),
    again.mode,
  );
  assert.deepEqual(replay.lines.map(line => line.offer.offerId), quote.lines.map(line => line.offerId));
});

test("공급기업은 업체를 고르지 않는다 — 품목·수량만 맞추고 최저가, 업체 지정은 비운다", () => {
  const quote = quoteOf([{ product: A4, quantity: 4, offerId: null }], "best");
  quote.lines[0].offerId = "익명-오퍼";
  const plan = planQuoteCart(quote, [A4], { lowestOnly: true });
  assert.equal(plan.ok, true);
  assert.equal(plan.mode, "best");
  assert.equal(plan.lines[0].offerId, null);
  assert.equal(reissueCombination(quote, plan).items[0].offerId, null);
});

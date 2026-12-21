// 기업은 씨마켓에 예치한 포인트로만 주문한다(대표 2026-12-16) — 새 기업 주문의 카드는 거절하고, 이미 카드로 결제된
// 주문의 취소·환불은 예전 그대로인지 본다. `npm test` (node --test, 의존성 없음).
//
// 돈은 움직이지 않는다 — 스텁 원장은 빈 임시 폴더에서 열고, 세모 쪽은 가짜 fetch(가짜 주소)로 몰이 보내는 요청만 본다.
import { registerHooks } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

process.chdir(mkdtempSync(path.join(tmpdir(), "company-point-deposit-test-")));
for (const key of ["SEMO_API_BASE", "SEMO_API_KEY", "STOREFRONT_SLUG"]) delete process.env[key];

const SUPPLIER = "SUPPLIER::acme";
const BUYER = "BUYER:1009:inst-1";

/** 카드로 이미 결제된 기업 주문(이 변경 전에 선 것) — 스텁 원장에 그대로 심는다. */
const legacyCardOrder = (orderNo, memberId, overrides = {}) => ({
  orderNo,
  status: "MATCHED",
  memberId,
  customerType: "COMPANY",
  dealType: "CMARKET_AGENCY",
  route: "SAFE",
  paymentMethod: "CARD",
  quoteNo: null,
  shipToName: "에이씨엠이 구매팀",
  shipToZip: "06236",
  shipToAddress: "서울 강남구 테헤란로 1, 4층",
  shipToTel: "02-000-0000",
  totalSupply: 40_000,
  totalShipping: 0,
  totalVat: 4_000,
  totalPayable: 44_000,
  supplierCount: 1,
  canceledAt: null,
  createdAt: "2026-12-15T01:00:00.000Z",
  items: [{ seq: 1, itemId: "st-nitrile-m", name: "니트릴 장갑", spec: null, unit: "BOX", quantity: 4, unitPrice: 10_000, offerId: null, supplierName: null }],
  ...overrides,
});

globalThis.__postpaidMallStub = {
  version: 1,
  orders: [
    legacyCardOrder("CP20261215-0001", SUPPLIER),
    legacyCardOrder("CP20261215-0002", SUPPLIER, { status: "CONTRACTED" }),
    legacyCardOrder("CP20261215-0003", BUYER, { customerType: "INSTITUTION", dealType: "SUPPLIER_DIRECT" }),
  ],
  orderKeys: {},
  orderSeq: 3,
};

const { allowedPaymentMethods, companyPaymentProblem, COMPANY_CARD_REFUSED_MESSAGE } = await import("./order-types.ts");
const stub = await import("./postpaid-mall-stub.ts");
const orders = await import("./orders.ts");

const shipTo = { name: "에이씨엠이 구매팀", zip: "06236", address: "서울 강남구 테헤란로 1, 4층", tel: null };
const line = (unitPrice, quantity) => ({
  itemId: "st-nitrile-m",
  name: "니트릴 장갑",
  spec: null,
  unit: "BOX",
  quantity,
  unitPrice,
  offerId: null,
  supplierName: null,
});
const order = overrides => ({
  memberId: SUPPLIER,
  payerMemberId: null,
  shipTo,
  lines: [line(10_000, 4)],
  clientOrderKey: null,
  route: "SAFE",
  paymentMethod: "POINT",
  quoteNo: null,
  payment: null,
  shipping: 0,
  ...overrides,
});
const balanceOf = memberKey => stub.stubPaymentOptions(memberKey, null).points.balance;

test("기업의 결제수단은 포인트 하나 — 새 주문의 카드는 읽을 수 있는 말로 거절한다", () => {
  assert.deepEqual(allowedPaymentMethods("COMPANY", "SAFE"), ["POINT"]);
  assert.equal(companyPaymentProblem("POINT"), null);
  assert.equal(companyPaymentProblem("CARD"), COMPANY_CARD_REFUSED_MESSAGE);
  assert.match(COMPANY_CARD_REFUSED_MESSAGE, /포인트/);
  for (const method of ["TAX_INVOICE", null]) assert.match(companyPaymentProblem(method), /포인트 선불로만/);
});

test("새 기업 카드 주문은 서지 않는다 — 공급기업·직원 모두, 카드를 골라 보내도(옛 탭) 400", () => {
  const before = stub.stubListOrders(SUPPLIER).length;
  for (const memberId of [SUPPLIER, "EMPLOYEE:1000:e-77"]) {
    assert.throws(
      () =>
        stub.stubPlaceOrder(
          order({
            memberId,
            payerMemberId: memberId === SUPPLIER ? null : "acme",
            paymentMethod: "CARD",
            payment: { cardId: 12 },
            clientOrderKey: `cart-card-${memberId}`,
          }),
        ),
      error => error.status === 400 && error.message === COMPANY_CARD_REFUSED_MESSAGE,
    );
  }
  assert.equal(stub.stubListOrders(SUPPLIER).length, before);
  assert.equal(stub.stubListOrders("EMPLOYEE:1000:e-77").length, 0);
});

test("포인트가 모자라면 402(세모와 같은 상태) — 모자란 만큼 충전하면 같은 주문이 포인트로 선다", () => {
  const start = balanceOf(SUPPLIER);
  const big = order({ lines: [line(100_000, 2)], clientOrderKey: "cart-big-0001" }); // 220,000원(부가세 포함)
  assert.throws(() => stub.stubPlaceOrder(big), error => error.status === 402);

  const shortage = 220_000 - start;
  const receipt = stub.stubChargePoints(SUPPLIER, null, { chargeKey: "chg-test-0001", amount: shortage, cardId: 12 });
  assert.deepEqual(receipt, { status: "CHARGED", amount: shortage, balance: 220_000 });
  // 결과를 몰라 같은 키로 다시 보내도 카드는 한 번만 — DUPLICATE, 잔액 그대로
  assert.deepEqual(stub.stubChargePoints(SUPPLIER, null, { chargeKey: "chg-test-0001", amount: shortage, cardId: 12 }), {
    status: "DUPLICATE",
    amount: shortage,
    balance: 220_000,
  });

  const placed = stub.stubPlaceOrder(big);
  assert.equal(placed.paymentMethod, "POINT");
  assert.equal(placed.totalPayable, 220_000);
  assert.equal(balanceOf(SUPPLIER), 0);

  // 포인트 주문을 취소하면 예시 지갑에 돌아온다
  stub.stubCancelOrder(SUPPLIER, placed.orderNo);
  assert.equal(balanceOf(SUPPLIER), 220_000);
});

test("카드 거절(402)·발주기관(403)은 충전하지 않는다", () => {
  const start = balanceOf(SUPPLIER);
  assert.throws(
    () => stub.stubChargePoints(SUPPLIER, null, { chargeKey: "chg-test-0002", amount: 5_000, cardId: 99, cardPassword: "123456" }),
    error => error.status === 402,
  );
  assert.throws(
    () => stub.stubChargePoints(BUYER, null, { chargeKey: "chg-test-0003", amount: 5_000, cardId: 12 }),
    error => error.status === 403,
  );
  assert.equal(balanceOf(SUPPLIER), start);
});

test("이미 카드로 결제된 기업 주문의 취소는 예전 그대로 — 상태만 닫고, 포인트로 돌리지 않으며, 다시 눌러도 같다", () => {
  const start = balanceOf(SUPPLIER);
  const canceled = stub.stubCancelOrder(SUPPLIER, "CP20261215-0001");
  assert.equal(canceled.status, "CANCELED");
  assert.equal(canceled.paymentMethod, "CARD");
  assert.equal(canceled.totalPayable, 44_000);
  assert.ok(canceled.canceledAt);
  // 카드 결제의 환불은 카드 승인 취소다 — 포인트 지갑에 넣지 않는다
  assert.equal(balanceOf(SUPPLIER), start);

  const again = stub.stubCancelOrder(SUPPLIER, "CP20261215-0001");
  assert.equal(again.canceledAt, canceled.canceledAt);
  assert.equal(balanceOf(SUPPLIER), start);

  // 공급사가 수락한 뒤에는 예전처럼 409, 남의 주문은 404
  assert.throws(() => stub.stubCancelOrder(SUPPLIER, "CP20261215-0002"), error => error.status === 409);
  assert.throws(() => stub.stubCancelOrder("SUPPLIER::other", "CP20261215-0001"), error => error.status === 404);

  // 발주기관의 카드 주문도 같다
  assert.equal(stub.stubCancelOrder(BUYER, "CP20261215-0003").status, "CANCELED");
});

test("세모 연동의 카드 주문 취소도 예전 그대로 — 소유 확인 GET 다음 같은 cancel POST 하나(결제수단을 보지 않는다)", async () => {
  process.env.SEMO_API_BASE = "http://semo.invalid/api/v1";
  process.env.SEMO_API_KEY = "test-partner-key";
  const semoOrder = status => ({
    orderNo: "SEMO-2026-0001",
    status,
    employeeNo: SUPPLIER,
    customerType: "COMPANY",
    dealType: "CMARKET_AGENCY",
    route: "SAFE",
    paymentMethod: "CARD",
    quoteNo: null,
    shipToName: "에이씨엠이 구매팀",
    shipToZip: "06236",
    shipToAddress: "서울 강남구 테헤란로 1, 4층",
    shipToTel: null,
    totalSupply: 40_000,
    totalVat: 4_000,
    totalPayable: 44_000,
    canceledAt: status === "CANCELED" ? "2026-12-21T13:00:00.000Z" : null,
    createdAt: "2026-12-15T01:00:00.000Z",
    items: [{ seq: 1, itemId: "st-nitrile-m", name: "니트릴 장갑", spec: null, unit: "BOX", quantity: 4, salePrice: 10_000, offeringId: "of-1" }],
  });
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? "GET", body: init.body ?? null });
    const canceled = String(url).endsWith("/cancel");
    return new Response(JSON.stringify({ success: true, data: semoOrder(canceled ? "CANCELED" : "MATCHED") }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const result = await orders.cancelOrder(SUPPLIER, "SEMO-2026-0001");
    assert.equal(result.status, "CANCELED");
    assert.equal(result.paymentMethod, "CARD");
    assert.equal(result.totalPayable, 44_000);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.SEMO_API_BASE;
    delete process.env.SEMO_API_KEY;
  }
  assert.deepEqual(calls, [
    { url: "http://semo.invalid/api/v1/external/storefronts/c-point/orders/SEMO-2026-0001", method: "GET", body: null },
    {
      url: "http://semo.invalid/api/v1/external/storefronts/c-point/orders/SEMO-2026-0001/cancel",
      method: "POST",
      body: JSON.stringify({ reason: "손님 취소(세모네모)" }),
    },
  ]);
});

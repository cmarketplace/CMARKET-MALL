// 세모 호출 창구 하나(`semo-api.ts`) — `npm test` (node --test, 의존성 없음).
//   1) 세모까지 닿지 못한 호출(시간 초과·연결 끊김)은 창구마다 화면이 아는 오류형으로 온다 — 주문·구독·견적·요청은
//      `PostpaidMallError` 504·502, 피드는 `SemoFeedError`. 예전에는 TimeoutError·TypeError 가 그대로 올라가 화면이 통째로 오류였다.
//   2) 주문 등록의 시간 초과·연결 끊김은 지금처럼 «결과 모름»(5xx 이고 503 아님 — `api/shop/orders` `isOutcomeUnknown`)이다.
//   3) 세모가 답한 실패는 예전 그대로(상태·세모 문구, 배열 문구는 이어 붙임, 봉투 아니면 502, 요청 원장 404 는 503).
// 실제 세모에는 붙지 않는다 — `globalThis.fetch` 를 가짜로 바꾼다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

process.env.SEMO_API_BASE = "https://semo.invalid/api/v1";
process.env.SEMO_API_KEY = "test-key";
delete process.env.STOREFRONT_SLUG;
delete process.env.SHOP_DEMO_CATALOG;

const { PostpaidMallError } = await import("./postpaid-mall-stub.ts");
const { SEMO_TIMEOUT_MESSAGE, SEMO_UNREACHABLE_MESSAGE, SemoUnreachableError, semoFetch } = await import("./semo-api.ts");
const { SemoFeedError, fetchStorefrontProduct } = await import("./semo-feed.ts");
const { semoCreateOrder, semoListOrders } = await import("./semo-orders.ts");
const { semoListSubscriptions } = await import("./semo-subscriptions.ts");
const { semoListQuotes } = await import("./semo-quotes.ts");
const { listMallRequests } = await import("./mall-requests.ts");
const { semoGetPaymentOptions } = await import("./semo-payment-options.ts");

const timeoutError = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
const connectionError = () => new TypeError("fetch failed", { cause: new Error("connect ECONNREFUSED") });

/** 가짜 fetch — `reply` 가 Error 면 던지고, 아니면 그 답을 준다. 받은 요청을 남긴다 */
async function withFetch(reply, work) {
  const seen = [];
  const timeouts = [];
  const original = globalThis.fetch;
  const originalError = console.error;
  const originalTimeout = AbortSignal.timeout;
  console.error = () => {};
  AbortSignal.timeout = ms => {
    timeouts.push(ms);
    return originalTimeout.call(AbortSignal, ms);
  };
  globalThis.fetch = async (input, init) => {
    seen.push({ url: String(input), init, timeoutMs: timeouts.at(-1) });
    const result = typeof reply === "function" ? reply(String(input), init) : reply;
    if (result instanceof Error) throw result;
    return result;
  };
  try {
    return { result: await work(), seen };
  } finally {
    globalThis.fetch = original;
    console.error = originalError;
    AbortSignal.timeout = originalTimeout;
  }
}

const respond = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => (typeof body === "string" ? JSON.parse(body) : body),
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
});

async function failure(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail("실패해야 했다");
}

const shipTo = { name: "가", zip: "00000", address: "주소", tel: null };
const orderInput = {
  memberId: "m-1",
  payerMemberId: null,
  shipTo,
  lines: [{ itemId: "i-1", quantity: 1, offerId: null }],
  clientOrderKey: "k-1",
  route: "DIRECT",
  paymentMethod: null,
  quoteNo: null,
  payment: null,
};

/** `api/shop/orders` `isOutcomeUnknown` 의 첫 줄과 같은 규칙(라우트 파일은 next/server 를 읽어 시험이 못 연다) */
const outcomeUnknown = error => error instanceof PostpaidMallError && error.status >= 500 && error.status !== 503;

test("semoFetch — 키 헤더·캐시 끔을 붙이고, 시간 초과는 504·연결 실패는 502 로 바꾼다(경로만 남기고 질의는 뺀다)", async () => {
  const { seen } = await withFetch(respond(200, {}), () => semoFetch("https://semo.invalid/api/v1/x?ownerKey=secret", {}, 1000));
  assert.equal(seen[0].init.headers["X-API-Key"], "test-key");
  assert.equal(seen[0].init.cache, "no-store");
  assert.ok(seen[0].init.signal instanceof AbortSignal);

  // 피드처럼 Next 캐시를 쓰는 호출에는 cache 를 싣지 않는다(둘을 같이 주면 Next 가 경고하고 하나를 버린다)
  const cached = await withFetch(respond(200, {}), () => semoFetch("https://semo.invalid/api/v1/x", { next: { revalidate: 300 } }, 1000));
  assert.equal(cached.seen[0].init.cache, undefined);
  assert.deepEqual(cached.seen[0].init.next, { revalidate: 300 });

  const late = await withFetch(timeoutError(), () => failure(semoFetch("https://semo.invalid/api/v1/x?ownerKey=secret", {}, 1000)));
  assert.ok(late.result instanceof SemoUnreachableError);
  assert.equal(late.result.status, 504);
  assert.ok(!late.result.message.includes("secret"), "손님 키가 기록에 남으면 안 된다");

  const cut = await withFetch(connectionError(), () => failure(semoFetch("https://semo.invalid/api/v1/x", {}, 1000)));
  assert.equal(cut.result.status, 502);
  assert.match(cut.result.message, /ECONNREFUSED/);
});

test("주문 목록·구독·견적서·요청·결제수단 — 시간 초과·연결 끊김이 화면이 아는 오류(PostpaidMallError)로 온다", async () => {
  for (const call of [
    () => semoListOrders("m-1"),
    () => semoListSubscriptions("m-1"),
    () => semoListQuotes("m-1"),
    () => listMallRequests("m-1"),
    () => semoGetPaymentOptions("m-1", null),
  ]) {
    const late = await withFetch(timeoutError(), () => failure(call()));
    assert.ok(late.result instanceof PostpaidMallError, String(late.result));
    assert.equal(late.result.status, 504);
    assert.equal(late.result.message, SEMO_TIMEOUT_MESSAGE);

    const cut = await withFetch(connectionError(), () => failure(call()));
    assert.ok(cut.result instanceof PostpaidMallError);
    assert.equal(cut.result.status, 502);
    assert.equal(cut.result.message, SEMO_UNREACHABLE_MESSAGE);
  }
});

test("주문 등록 — 시간 초과·연결 끊김은 지금처럼 «결과 모름»(중복 주문을 막는 판정이 바뀌지 않는다), 55초를 기다린다", async () => {
  const late = await withFetch(timeoutError(), () => failure(semoCreateOrder(orderInput)));
  assert.ok(outcomeUnknown(late.result));
  const cut = await withFetch(connectionError(), () => failure(semoCreateOrder(orderInput)));
  assert.ok(outcomeUnknown(cut.result));

  // 세모가 답한 거절(402 카드 거절)·503(연동 미설정)은 결과 모름이 아니다 — 예전 그대로
  const declined = await withFetch(respond(402, { success: false, message: "카드 거절" }), () => failure(semoCreateOrder(orderInput)));
  assert.equal(declined.result.status, 402);
  assert.equal(declined.result.message, "카드 거절");
  assert.ok(!outcomeUnknown(declined.result));
  const notReady = await withFetch(respond(503, { success: false, message: "연동 미설정" }), () => failure(semoCreateOrder(orderInput)));
  assert.ok(!outcomeUnknown(notReady.result));

  // 시간 한도는 예전 값 그대로 — 주문 등록 55초, 조회 20초
  assert.equal(late.seen[0].timeoutMs, 55_000);
  const { seen } = await withFetch(respond(200, { success: true, data: { orders: [], total: 0 } }), () => semoListOrders("m-1"));
  assert.equal(seen[0].timeoutMs, 20_000);
  assert.equal(seen[0].init.headers["Content-Type"], "application/json");
  assert.equal(seen[0].init.cache, "no-store");
});

test("세모가 답한 실패는 예전 그대로 — 배열 문구 이어 붙임, 봉투가 아니면 502, 요청 원장 경로가 없으면 503", async () => {
  const invalid = await withFetch(respond(400, { success: false, message: ["수량을", "확인"] }), () => failure(semoListQuotes("m-1")));
  assert.equal(invalid.result.status, 400);
  assert.equal(invalid.result.message, "수량을 확인");

  // 세모 오류 코드(주문 몫 누르기의 사유)는 `code` 로 — `api-errors.ts` `toPartActionErrorResponse` 가 읽는다
  const coded = await withFetch(respond(409, { success: false, message: "이미 확인", error: { code: "ALREADY_RECEIVED" } }), () =>
    failure(semoListOrders("m-1")),
  );
  assert.equal(coded.result.status, 409);
  assert.equal(coded.result.code, "ALREADY_RECEIVED");
  assert.equal(invalid.result.code, null);

  const html = await withFetch(respond(200, "<html>"), () => failure(semoListOrders("m-1")));
  assert.equal(html.result.status, 502);

  const missingRoute = await withFetch(respond(404, { message: "Cannot GET /api/v1/external/storefronts/c-point/requests" }), () =>
    failure(listMallRequests("m-1")),
  );
  assert.equal(missingRoute.result.status, 503);
  // 세모가 문구를 실은 404(없는 요청)는 그대로 404
  const notFound = await withFetch(respond(404, { success: false, message: "요청을 찾을 수 없습니다." }), () => failure(listMallRequests("m-1")));
  assert.equal(notFound.result.status, 404);
});

test("피드 — 시간 초과·연결 끊김·200 인데 JSON 이 아닌 답은 SemoFeedError(화면이 «불러오지 못했습니다» 로 접는다)", async () => {
  for (const reply of [timeoutError(), connectionError(), respond(200, "<html>오류</html>")]) {
    const { result } = await withFetch(reply, () => failure(fetchStorefrontProduct("i-1")));
    assert.ok(result instanceof SemoFeedError, String(result));
  }
  // 없는 상품(404)은 장애가 아니라 null — 예전 그대로
  const gone = await withFetch(respond(404, { message: "없음" }), () => fetchStorefrontProduct("i-1"));
  assert.equal(gone.result, null);
  // 피드는 Next 데이터 캐시(5분)를 쓴다
  assert.deepEqual(gone.seen[0].init.next, { revalidate: 300 });
});

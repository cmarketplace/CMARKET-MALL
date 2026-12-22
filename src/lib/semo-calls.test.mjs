// 세모 호출 수 세기 — `npm test` (node --test, 의존성 없음).
//
// 몰 서버가 화면 하나를 그리려고 세모를 몇 번·몇 차례 부르는지 **함수 단위로** 센다. 실제 세모에는 붙지 않는다:
// `globalThis.fetch` 를 가짜로 바꿔 세모 주소로 나가는 호출을 세고, 가짜 답을 «차례»로 풀어 준다.
//   - 호출 수   세모로 나간 요청 수
//   - 차례      앞 호출의 답을 기다려야 다음 호출이 나가는 깊이(1 = 모두 한꺼번에). 화면이 기다리는 시간은 대략 «차례 × 세모 한 번»
//   - 동시      한꺼번에 떠 있던 요청 수의 최대(세모에 한 번에 얹는 짐)
// 숫자가 바뀌면 이 시험이 먼저 알린다 — 일부러 바꾼 것이면 숫자와 까닭을 함께 고친다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

// 세모 설정 판정(`isSemoConfigured`)에 필요한 값 — 가짜다. 세모로 나가는 호출은 아래 가짜 fetch 가 받는다.
const BASE = "https://semo.invalid/api/v1";
process.env.SEMO_API_BASE = BASE;
process.env.SEMO_API_KEY = "test-key";
delete process.env.STOREFRONT_SLUG;
delete process.env.SHOP_DEMO_CATALOG;

const catalog = await import("./catalog.ts");
const semoOrders = await import("./semo-orders.ts");
const semoSubscriptions = await import("./semo-subscriptions.ts");

const PREFIX = "/api/v1/external/storefronts/c-point";

const json = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
});

/** 가짜 세모 — 경로마다 정해 둔 답을 준다 */
function answer(url) {
  const path = url.pathname.slice(PREFIX.length);
  let match;
  if ((match = path.match(/^\/items\/([^/]+)\/offers$/))) {
    const id = decodeURIComponent(match[1]);
    return json(200, { data: { offers: [{ offerId: `off-${id}`, price: 1000, priceRank: 1, supplierId: `sup-${id}`, supplierName: "업체" }] } });
  }
  if ((match = path.match(/^\/items\/([^/]+)$/))) {
    const id = decodeURIComponent(match[1]);
    if (id.startsWith("gone-")) return json(404, { message: "없음" });
    if (id.startsWith("fail-")) return json(500, { message: "피드 장애" });
    return json(200, { data: { itemId: id, name: `품목 ${id}`, price: 1000, categoryId: "cat-1" } });
  }
  if (path === "/items") {
    return json(200, { data: { items: [{ itemId: "rel-1", name: "추천", price: 500, categoryId: "cat-1" }], total: 1 } });
  }
  if (path === "/orders") return json(200, { success: true, data: { orders: ORDERS, total: ORDERS.length } });
  if (path === "/subscription-plans") return json(200, { success: true, data: { plans: [{ key: "office" }] } });
  return json(404, { message: `Cannot GET ${path}` });
}

/** 주문 30건 × 품목 3줄 = 서로 다른 품목 90개(발주기관 주문 — 판매처 이름이 비어 있어 피드로 푼다) */
const ORDERS = Array.from({ length: 30 }, (_, n) => ({
  orderNo: `SO-${n}`,
  status: "PLACED",
  employeeNo: "member-1",
  customerType: "INSTITUTION",
  route: "DIRECT",
  shipToName: "가",
  shipToZip: "00000",
  shipToAddress: "주소",
  shipToTel: null,
  totalSupply: 3000,
  totalVat: 300,
  totalPayable: 3300,
  canceledAt: null,
  createdAt: "2026-12-01T00:00:00Z",
  items: [0, 1, 2].map(k => ({
    seq: k + 1,
    itemId: `item-${n * 3 + k}`,
    name: "품목",
    spec: null,
    unit: null,
    quantity: 1,
    salePrice: 1000,
    offeringId: `off-item-${n * 3 + k}`,
  })),
}));

const settle = async () => {
  for (let i = 0; i < 20; i += 1) await new Promise(resolve => setImmediate(resolve));
};

/**
 * 가짜 fetch 를 걸고 `work` 를 돌린다. 떠 있는 호출에 «한 차례»씩 한꺼번에 답한다 — 몇 차례 만에 끝났는지가 깊이다.
 */
async function measure(work) {
  const calls = [];
  let pending = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.ok(url.href.startsWith(BASE), `세모가 아닌 곳으로 나갔다: ${url.href}`);
    calls.push(`${init?.method ?? "GET"} ${url.pathname.slice(PREFIX.length)}`);
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    return new Promise(resolve => {
      pending.push(() => {
        inFlight -= 1;
        resolve(answer(url));
      });
    });
  };
  try {
    let done = false;
    let value;
    let error;
    work().then(
      result => {
        done = true;
        value = result;
      },
      failure => {
        done = true;
        error = failure;
      },
    );
    let rounds = 0;
    await settle();
    while (!done) {
      assert.ok(pending.length > 0, "답할 호출이 없는데 일이 끝나지 않았다");
      const batch = pending;
      pending = [];
      rounds += 1;
      for (const reply of batch) reply();
      await settle();
    }
    if (error) throw error;
    return { value, calls, count: calls.length, rounds, maxInFlight };
  } finally {
    globalThis.fetch = original;
  }
}

/* ── 장바구니 200줄 새로 읽기(`/api/shop/items?ids=` → `lookupProductsByIds`) ───────────────── */

test("장바구니 200줄 새로 읽기 — 200줄을 다 읽고(예전 60), 10품목씩만 한꺼번에 부른다", async () => {
  const ids = Array.from({ length: 200 }, (_, n) => `item-${n}`);
  const result = await measure(() => catalog.lookupProductsByIds(ids));
  // main: 60줄만 읽음 — 호출 120, 차례 2, 동시 60. 61번째 줄부터는 장바구니가 «사라진 품목» 으로 지웠다
  assert.equal(result.value.items.length, 200);
  assert.deepEqual(result.value.missing, []);
  assert.equal(result.count, 400);
  // 한 품목의 상품·판매처는 함께(한 차례), 일꾼 10명이 200품목을 나눠 → 20차례. 세모에는 한 번에 20개(10품목 × 2)까지
  assert.equal(result.rounds, 20);
  assert.equal(result.maxInFlight, 20);
});

test("장바구니 새로 읽기 — 피드가 «없다» 고 답한 품목만 missing 이고, 상한(200) 밖 줄은 묻지도 지우지도 않는다", async () => {
  const ids = ["item-1", "gone-1", ...Array.from({ length: 210 }, (_, n) => `more-${n}`)];
  const result = await measure(() => catalog.lookupProductsByIds(ids));
  assert.deepEqual(result.value.missing, ["gone-1"]);
  assert.equal(result.value.items.length, 199);
  assert.ok(!result.value.items.some(item => item.id === "more-198"), "201번째부터는 묻지 않는다");
  assert.equal(result.count, 400);
});

test("장바구니 새로 읽기 — 조회가 하나라도 실패하면 통째로 실패(줄을 지우지 않게)하고, 남은 품목은 더 부르지 않는다", async () => {
  const ids = Array.from({ length: 200 }, (_, n) => (n === 5 ? "fail-5" : `item-${n}`));
  const result = await measure(() => catalog.lookupProductsByIds(ids).catch(error => error));
  assert.equal(result.value.name, "SemoFeedError");
  // 첫 차례(10품목)에서 실패를 알고 나면 새 품목을 꺼내지 않는다 — 200품목(400번)을 다 부르지 않는다
  assert.ok(result.count <= 2 * 10 * 2, `호출 ${result.count}`);
});

/* ── 주문 목록(`listOrders`) — 홈 «우리 기관 재주문» · 주문 내역 ─────────────────────────── */

test("홈 «재주문» — 판매처를 풀지 않아 주문 목록 한 번만 부른다(61 → 1)", async () => {
  const result = await measure(() => semoOrders.semoListOrders("member-1", { suppliers: false }));
  assert.equal(result.value.orders.length, 30);
  // 재주문 판이 읽는 값(품목·수량·금액·상태·날짜)은 그대로 온다
  assert.equal(result.value.orders[0].items[0].itemId, "item-0");
  assert.equal(result.value.orders[0].totalPayable, 3300);
  // main: 목록 1 + 판매처 60 = 61, 차례 2
  assert.equal(result.count, 1);
  assert.equal(result.rounds, 1);
});

test("주문 내역·엑셀(기본) — 판매처 이름을 피드에서 푸느라 품목마다 판매처를 부른다(최대 60번, 그대로)", async () => {
  const result = await measure(() => semoOrders.semoListOrders("member-1"));
  assert.equal(result.value.orders.length, 30);
  assert.equal(result.value.orders[0].items[0].supplierName, "업체");
  assert.equal(result.count, 1 + 60);
  assert.equal(result.rounds, 2);
});

/* ── 상품 상세(`app/shop/[productId]/page.tsx` → `fetchProductDetail`) ───────────────────── */

test("상세 — 상품·판매처는 함께, 추천은 상품이 오는 대로(차례 3 → 2)", async () => {
  const result = await measure(async () => {
    const detail = catalog.fetchProductDetail("item-1");
    return { product: await detail.product, related: await detail.related };
  });
  assert.equal(result.value.product.offers.length, 1);
  assert.equal(result.value.related.length, 1);
  // main: 상품 → 판매처 → 추천 차례로 — 호출 3, 차례 3
  assert.equal(result.count, 3);
  assert.equal(result.rounds, 2);
});

test("상세 — 없는 상품이면 추천을 부르지 않는다(판매처 한 번은 함께 나간다)", async () => {
  const result = await measure(async () => {
    const detail = catalog.fetchProductDetail("gone-1");
    return { product: await detail.product, related: await detail.related };
  });
  assert.equal(result.value.product, null);
  assert.deepEqual(result.value.related, []);
  assert.equal(result.count, 2);
});

test("상품 + 판매처(`fetchProductWithOffers`) — 둘을 함께 부른다(차례 2 → 1)", async () => {
  const result = await measure(() => catalog.fetchProductWithOffers("item-1"));
  assert.equal(result.count, 2);
  assert.equal(result.rounds, 1);
});

/* ── 정기구독 상품(홈 히어로) ─────────────────────────────────────────────────────── */

test("정기구독 상품 — 몰 단위 값이라 3분 동안 함께 쓴다(6번 물어도 세모는 1번 — main 은 6번)", async () => {
  const result = await measure(async () => {
    // 같은 순간에 둘이 물어도 한 번
    await Promise.all([semoSubscriptions.semoListSubscriptionPlans(), semoSubscriptions.semoListSubscriptionPlans()]);
    for (let n = 0; n < 3; n += 1) await semoSubscriptions.semoListSubscriptionPlans();
    return semoSubscriptions.semoListSubscriptionPlans();
  });
  assert.deepEqual(result.value, [{ key: "office" }]);
  // main: 부를 때마다 — 이 경우 6
  assert.equal(result.count, 1);
});

test("정기구독 상품 — 3분이 지나면 다시 묻고, 실패는 담지 않는다", async () => {
  const realNow = Date.now;
  try {
    let clock = realNow() + 10 * 60_000;
    Date.now = () => clock;
    const first = await measure(() => semoSubscriptions.semoListSubscriptionPlans());
    assert.equal(first.count, 1);
    clock += 60_000;
    assert.equal((await measure(() => semoSubscriptions.semoListSubscriptionPlans())).count, 0);
    clock += 3 * 60_000;
    assert.equal((await measure(() => semoSubscriptions.semoListSubscriptionPlans())).count, 1);

    // 실패 — 다음 요청이 다시 묻는다
    clock += 3 * 60_000;
    const original = globalThis.fetch;
    globalThis.fetch = async () => json(500, { success: false, message: "장애" });
    await assert.rejects(semoSubscriptions.semoListSubscriptionPlans());
    globalThis.fetch = original;
    assert.equal((await measure(() => semoSubscriptions.semoListSubscriptionPlans())).count, 1);
  } finally {
    Date.now = realNow;
  }
});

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

/* ── 장바구니 200줄 새로 읽기(`/api/shop/items?ids=` → `fetchProductsByIds`) ───────────────── */

test("장바구니 200줄 새로 읽기 — 지금(main)은 60줄만 읽고, 상품→판매처를 차례로 부른다", async () => {
  const ids = Array.from({ length: 200 }, (_, n) => `item-${n}`);
  const result = await measure(() => catalog.fetchProductsByIds(ids));
  // 61번째 줄부터는 아예 묻지 않는다 — 장바구니가 그 줄을 «사라진 품목» 으로 지운다(결함)
  assert.equal(result.value.length, 60);
  assert.equal(result.count, 120);
  assert.equal(result.rounds, 2);
  assert.equal(result.maxInFlight, 60);
});

/* ── 홈 «우리 기관 재주문»(`listOrders`) ───────────────────────────────────────────── */

test("주문 목록 — 판매처 이름을 피드에서 푸느라 품목마다 판매처를 부른다(최대 60번)", async () => {
  const result = await measure(() => semoOrders.semoListOrders("member-1"));
  assert.equal(result.value.orders.length, 30);
  assert.equal(result.count, 1 + 60);
  assert.equal(result.rounds, 2);
});

/* ── 상품 상세(`app/shop/[productId]/page.tsx` 의 피드 호출) ──────────────────────────────── */

test("상세 — 상품 → 판매처 → 같은 분류 추천을 차례로 부른다", async () => {
  const result = await measure(async () => {
    const product = await catalog.fetchProductWithOffers("item-1");
    const related = await catalog.fetchRelatedProducts(product.categoryId);
    return { product, related };
  });
  assert.equal(result.value.product.offers.length, 1);
  assert.equal(result.value.related.length, 1);
  assert.equal(result.count, 3);
  assert.equal(result.rounds, 3);
});

test("상품 + 판매처(`fetchProductWithOffers`) — 둘을 차례로 부른다", async () => {
  const result = await measure(() => catalog.fetchProductWithOffers("item-1"));
  assert.equal(result.count, 2);
  assert.equal(result.rounds, 2);
});

/* ── 정기구독 상품(홈 히어로) ─────────────────────────────────────────────────────── */

test("정기구독 상품 — 홈을 열 때마다 세모를 부른다(5번 열면 5번)", async () => {
  const result = await measure(async () => {
    for (let n = 0; n < 5; n += 1) await semoSubscriptions.semoListSubscriptionPlans();
  });
  assert.equal(result.count, 5);
});

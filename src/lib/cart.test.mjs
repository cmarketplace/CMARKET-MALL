// 장바구니를 사람별로 나눈다(대표 12-14 «같은 PC 를 여럿이 쓰면 앞사람 장바구니가 보인다»). `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";

// 브라우저 대신 쓰는 localStorage — 스토어는 window.localStorage 만 본다.
const memory = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
  },
  addEventListener() {},
  removeEventListener() {},
};

const { cartStoreFor, parseLines, syncPrices } = await import("./cart.ts");
const { cartPlanStoreFor } = await import("./cart-plan.ts");

const product = (id, price = 1000) => ({ id, name: `상품 ${id}`, price });
const ids = (store) => store.getSnapshot().map((line) => line.product.id);

test("사람마다 다른 키 — 앞사람이 담은 것이 다음 사람 장바구니에 뜨지 않는다", () => {
  memory.clear();
  const first = cartStoreFor("BUYER:3001:P1");
  first.subscribe(() => {});
  first.addLine(product("ethanol"), 1, "offer-a");
  first.addLine(product("wiper"));

  const next = cartStoreFor("BUYER:3001:P2");
  next.subscribe(() => {});
  assert.deepEqual(ids(next), []);
  assert.deepEqual(ids(first), ["ethanol", "wiper"]);
  assert.equal(first.getSnapshot()[0].offerId, "offer-a");
  assert.ok(memory.has("cpoint.cart:BUYER:3001:P1"));
});

test("예전 키(사람 구분 없음)는 읽지 않고 지운다 — 누가 담은 것인지 모른다", async () => {
  memory.clear();
  memory.set("cpoint.cart", JSON.stringify([{ product: product("old"), quantity: 3 }]));
  memory.set("cpoint.cartPlan", JSON.stringify({ mode: "single", deselectedIds: ["old"] }));

  // 예전 키는 페이지마다 한 번 지운다 — 모듈을 새로 읽어 «새 페이지» 를 흉내 낸다.
  const fresh = await import(`./cart.ts?page=${Date.now()}`);
  const freshPlan = await import(`./cart-plan.ts?page=${Date.now()}`);
  const store = fresh.cartStoreFor("BUYER:3001:L1");
  store.subscribe(() => {});
  const plan = freshPlan.cartPlanStoreFor("BUYER:3001:L1");
  plan.subscribe(() => {});

  assert.deepEqual(ids(store), []);
  assert.deepEqual(plan.getSnapshot(), { mode: "best", deselectedIds: [] });
  assert.equal(memory.get("cpoint.cart"), undefined);
  assert.equal(memory.get("cpoint.cartPlan"), undefined);
});

test("주인이 없으면 저장하지 않는다", () => {
  memory.clear();
  const store = cartStoreFor(null);
  store.addLine(product("x"));
  assert.equal(memory.size, 0);
  assert.deepEqual(ids(store), ["x"]);
  store.clearLines();
});

test("다 비우면 키를 지운다", () => {
  memory.clear();
  const store = cartStoreFor("BUYER:3001:E1");
  store.addLine(product("x"));
  store.clearLines();
  assert.equal(memory.size, 0);
});

test("장바구니 계획(모드 · 뺀 줄)도 사람마다 따로", () => {
  memory.clear();
  cartPlanStoreFor("BUYER:3001:Q1").setMode("single");
  cartPlanStoreFor("BUYER:3001:Q1").setDeselectedIds(["a"]);
  assert.deepEqual(cartPlanStoreFor("BUYER:3001:Q2").getSnapshot(), { mode: "best", deselectedIds: [] });
  assert.deepEqual(cartPlanStoreFor("BUYER:3001:Q1").getSnapshot(), { mode: "single", deselectedIds: ["a"] });
  assert.ok(memory.has("cpoint.cartPlan:BUYER:3001:Q1"));
});

test("저장된 글: 모양이 아닌 줄만 버린다", () => {
  assert.deepEqual(parseLines(null), []);
  assert.deepEqual(parseLines("{깨진"), []);
  const lines = parseLines(JSON.stringify([{ product: product("a"), quantity: 1 }, { product: { id: "b" }, quantity: 1 }]));
  assert.deepEqual(lines.map((line) => line.product.id), ["a"]);
});

/** /api/shop/items 흉내 — 없는 상품은 `missing` 으로 답한다. */
const feed = (catalog) => async (url) => {
  const asked = decodeURIComponent(String(url).split("ids=")[1]).split(",");
  return {
    ok: true,
    json: async () => ({
      items: asked.map((id) => catalog.get(id)).filter(Boolean),
      missing: asked.filter((id) => !catalog.has(id)),
    }),
  };
};

test("최신 값으로 맞추고, 빠진 품목은 내리고, 고른 업체는 남긴다 — 바뀐 전·후를 돌려준다", async () => {
  memory.clear();
  const store = cartStoreFor("BUYER:3001:S1");
  store.addLine(product("a", 1000), 1, "offer-a");
  store.addLine(product("gone", 500));
  const diff = await syncPrices(store, feed(new Map([["a", product("a", 1300)]])));
  assert.deepEqual(
    store.getSnapshot().map((line) => [line.product.id, line.product.price, line.offerId]),
    [["a", 1300, "offer-a"]],
  );
  assert.deepEqual(diff.before.map((line) => line.product.id), ["a", "gone"]);
  assert.deepEqual(diff.after.map((line) => line.product.id), ["a"]);
});

test("맞추는 사이에 담은 줄은 지워지지 않는다", async () => {
  memory.clear();
  const store = cartStoreFor("BUYER:3001:S2");
  store.addLine(product("a", 1000));
  const answer = feed(new Map([["a", product("a", 1300)]]));
  await syncPrices(store, async (url) => {
    store.addLine(product("late"));
    return answer(url);
  });
  assert.deepEqual(ids(store), ["a", "late"]);
});

test("피드가 실패하거나 통째로 비어 오면 그대로 둔다", async () => {
  memory.clear();
  const store = cartStoreFor("BUYER:3001:S3");
  store.addLine(product("a"));
  const before = store.getSnapshot();
  await syncPrices(store, async () => ({ ok: false, json: async () => ({}) }));
  await syncPrices(store, async () => ({ ok: true, json: async () => ({ items: [] }) }));
  await syncPrices(store, async () => {
    throw new Error("network");
  });
  assert.equal(store.getSnapshot(), before);
});

test("서버 렌더(window 없음)에서는 사람별 스토어를 모아 두지 않는다", () => {
  const saved = globalThis.window;
  delete globalThis.window;
  try {
    assert.notEqual(cartStoreFor("BUYER:3001:SSR"), cartStoreFor("BUYER:3001:SSR"));
    assert.notEqual(cartPlanStoreFor("BUYER:3001:SSR"), cartPlanStoreFor("BUYER:3001:SSR"));
  } finally {
    globalThis.window = saved;
  }
  assert.equal(cartStoreFor("BUYER:3001:CSR"), cartStoreFor("BUYER:3001:CSR"));
});

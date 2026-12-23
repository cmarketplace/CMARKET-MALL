// 찜(북마크)·가격 메모·월 예산을 사람별로 나눈다 — 같은 PC 의 다음 사람에게 앞사람 것이 보이지 않게.
// 이름·전화·주소가 아니라서 예전 공용 값은 지우지 않고 «처음 들어온 사람» 이 한 번 이어받는다. `npm test`.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const memory = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
  },
  addEventListener: () => {},
  removeEventListener: () => {},
};

const A = "BUYER:1:A";
const B = "BUYER:1:B";
const oldWatch = [{ productId: "P-1", targetPrice: 9000, createdAt: "2026-12-01T00:00:00.000Z" }];
// 예전 공용 키 — 사람 구분 없이 남아 있던 값(예산은 숫자 글자 그대로 적혀 있었다)
memory.set("cpoint.bookmarks", JSON.stringify(["P-1", "P-2"]));
memory.set("cpoint.priceWatch", JSON.stringify(oldWatch));
memory.set("cpoint.monthlyBudget", "3000000");

const { bookmarkStoreFor, toggleBookmarkId } = await import("./bookmarks.ts");
const { priceWatchStoreFor, setPriceWatch, clearPriceWatch } = await import("./price-watch.ts");
const { monthlyBudgetStoreFor } = await import("./monthly-budget.ts");

test("주인을 모르는 동안에는 예전 값을 보이지도 지우지도 않는다", () => {
  const store = bookmarkStoreFor(null);
  store.subscribe(() => {});
  assert.deepEqual(store.getSnapshot(), []);
  assert.equal(memory.has("cpoint.bookmarks"), true);
});

test("처음 들어온 사람이 예전 값을 한 번 이어받고, 예전 키는 지워진다", () => {
  const bookmarks = bookmarkStoreFor(A);
  const watches = priceWatchStoreFor(A);
  const budget = monthlyBudgetStoreFor(A);
  // 화면은 그리면서 먼저 읽고(이때는 저장소를 고치지 않는다), 붙은 뒤에 구독한다.
  assert.deepEqual(bookmarks.getSnapshot(), ["P-1", "P-2"]);
  assert.deepEqual(watches.getSnapshot(), oldWatch);
  assert.equal(budget.getSnapshot(), 3000000);
  assert.equal(memory.has("cpoint.bookmarks"), true);

  for (const store of [bookmarks, watches, budget]) store.subscribe(() => {});
  for (const name of ["cpoint.bookmarks", "cpoint.priceWatch", "cpoint.monthlyBudget"]) {
    assert.equal(memory.has(name), false);
    assert.equal(memory.has(`${name}:${A}`), true);
  }
});

test("다음 사람에게는 앞사람의 찜·가격 메모·예산이 보이지 않는다", () => {
  const bookmarks = bookmarkStoreFor(B);
  const watches = priceWatchStoreFor(B);
  const budget = monthlyBudgetStoreFor(B);
  for (const store of [bookmarks, watches, budget]) store.subscribe(() => {});
  assert.deepEqual(bookmarks.getSnapshot(), []);
  assert.deepEqual(watches.getSnapshot(), []);
  assert.equal(budget.getSnapshot(), null);
});

test("내 것만 바뀐다 — 찜을 켜고 끄고, 메모를 적고 지우고, 예산을 적고 비운다", () => {
  toggleBookmarkId(bookmarkStoreFor(B), "P-9");
  assert.deepEqual(bookmarkStoreFor(B).getSnapshot(), ["P-9"]);
  assert.deepEqual(bookmarkStoreFor(A).getSnapshot(), ["P-1", "P-2"]);
  toggleBookmarkId(bookmarkStoreFor(B), "P-9");
  assert.equal(memory.has(`cpoint.bookmarks:${B}`), false); // 다 풀면 키도 지운다

  setPriceWatch(priceWatchStoreFor(B), "P-1", 8000);
  assert.equal(priceWatchStoreFor(B).getSnapshot()[0].targetPrice, 8000);
  assert.equal(priceWatchStoreFor(A).getSnapshot()[0].targetPrice, 9000);
  setPriceWatch(priceWatchStoreFor(B), "P-1", 7000); // 같은 상품은 한 줄
  assert.equal(priceWatchStoreFor(B).getSnapshot().length, 1);
  clearPriceWatch(priceWatchStoreFor(B), "P-1");
  assert.equal(memory.has(`cpoint.priceWatch:${B}`), false);

  monthlyBudgetStoreFor(B).set(500000);
  assert.equal(memory.get(`cpoint.monthlyBudget:${B}`), "500000");
  assert.equal(monthlyBudgetStoreFor(A).getSnapshot(), 3000000);
  monthlyBudgetStoreFor(B).set(null);
  assert.equal(memory.has(`cpoint.monthlyBudget:${B}`), false);
});

test("이미 제 값이 있는 사람은 예전 값을 이어받지 않는다(예전 키만 지운다)", async () => {
  const { personStores } = await import("./person-store.ts");
  memory.set("cpoint.sample", JSON.stringify(["OLD"]));
  memory.set("cpoint.sample:" + A, JSON.stringify(["MINE"]));
  const storeFor = personStores("cpoint.sample", [], (value) => value, { legacy: "adopt" });
  const store = storeFor(A);
  assert.deepEqual(store.getSnapshot(), ["MINE"]);
  store.subscribe(() => {});
  assert.deepEqual(JSON.parse(memory.get("cpoint.sample:" + A)), ["MINE"]);
  assert.equal(memory.has("cpoint.sample"), false);
});

test("깨진 값·모양이 다른 값은 빈 값으로 본다", async () => {
  memory.set(`cpoint.bookmarks:BUYER:1:X`, "{not json");
  memory.set(`cpoint.priceWatch:BUYER:1:X`, JSON.stringify([{ productId: 1 }]));
  memory.set(`cpoint.monthlyBudget:BUYER:1:X`, JSON.stringify("많이"));
  assert.deepEqual(bookmarkStoreFor("BUYER:1:X").getSnapshot(), []);
  assert.deepEqual(priceWatchStoreFor("BUYER:1:X").getSnapshot(), []);
  assert.equal(monthlyBudgetStoreFor("BUYER:1:X").getSnapshot(), null);
});

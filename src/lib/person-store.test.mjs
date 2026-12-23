// 배송지·연락처·쓰던 견적서를 사람별로 나눈다 — 같은 PC 의 다음 사람에게 앞사람 이름·전화·주소가 보이지 않게. `npm test`.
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
const storageListeners = new Set();
globalThis.window = {
  localStorage: {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
  },
  // 다른 탭이 저장소를 바꾸면 브라우저가 부르는 리스너 — 시험이 직접 부른다.
  addEventListener: (type, listener) => type === "storage" && storageListeners.add(listener),
  removeEventListener: (type, listener) => type === "storage" && storageListeners.delete(listener),
};
const shipTo = { name: "예시 받는이", zip: "00000", address: "예시 주소", tel: "02-0000-0000" };
const contact = { name: "예시 담당", organization: "예시 기관", tel: "02-0000-0000", email: null };
// 예전 키 — 앞사람이 남긴 값
memory.set("cpoint.shipTo", JSON.stringify(shipTo));
memory.set("cpoint.requestContact", JSON.stringify(contact));
memory.set("cpoint.activeQuote", JSON.stringify({ quoteNo: "Q-OLD" }));

const { shipToStoreFor, activeQuoteStoreFor, contactStoreFor, EMPTY_SHIP_TO, EMPTY_CONTACT } = await import("./remembered.ts");

test("예전 공용 키는 읽지 않고 지운다", () => {
  for (const [storeFor, empty, key] of [
    [shipToStoreFor, EMPTY_SHIP_TO, "cpoint.shipTo"],
    [contactStoreFor, EMPTY_CONTACT, "cpoint.requestContact"],
    [activeQuoteStoreFor, null, "cpoint.activeQuote"],
  ]) {
    const store = storeFor("BUYER:1:A");
    store.subscribe(() => {});
    assert.equal(store.getSnapshot(), empty);
    assert.equal(memory.has(key), false);
  }
});

test("앞사람이 적은 배송지·연락처·견적서가 다음 사람에게 보이지 않고, 본인에게는 남는다", async () => {
  shipToStoreFor("BUYER:1:A").set(shipTo);
  contactStoreFor("BUYER:1:A").set(contact);
  activeQuoteStoreFor("BUYER:1:A").set({ quoteNo: "Q-1" });
  assert.equal(shipToStoreFor("BUYER:1:B").getSnapshot(), EMPTY_SHIP_TO);
  assert.equal(contactStoreFor("BUYER:1:B").getSnapshot(), EMPTY_CONTACT);
  assert.equal(activeQuoteStoreFor("BUYER:1:B").getSnapshot(), null);

  // 새 페이지에서 본인이 다시 열면 그대로
  const { personStores } = await import("./person-store.ts");
  const again = personStores("cpoint.shipTo", EMPTY_SHIP_TO, (value) => value);
  assert.deepEqual(again("BUYER:1:A").getSnapshot(), shipTo);
});

test("견적서를 비우면 키도 지우고, 주인을 모르면 저장하지 않는다", () => {
  activeQuoteStoreFor("BUYER:1:A").set(null);
  assert.equal(memory.has("cpoint.activeQuote:BUYER:1:A"), false);
  const before = memory.size;
  shipToStoreFor(null).set(shipTo);
  assert.equal(memory.size, before);
  assert.deepEqual(shipToStoreFor(null).getSnapshot(), shipTo);
});

test("다른 탭이 바꾼 값을 따라오고, 구독이 다 빠지면 창 리스너도 뗀다", () => {
  const store = shipToStoreFor("BUYER:1:C");
  let calls = 0;
  const before = storageListeners.size;
  const off1 = store.subscribe(() => calls++);
  const off2 = store.subscribe(() => calls++);
  assert.equal(storageListeners.size, before + 1); // 스토어마다 하나

  const moved = { ...shipTo, address: "다른 탭에서 고친 주소" };
  memory.set("cpoint.shipTo:BUYER:1:C", JSON.stringify(moved));
  for (const listener of storageListeners) listener({ key: "cpoint.shipTo:BUYER:1:C" });
  assert.deepEqual(store.getSnapshot(), moved);
  assert.equal(calls, 2);

  // 남의 키가 바뀐 것은 듣지 않는다
  for (const listener of storageListeners) listener({ key: "cpoint.shipTo:BUYER:1:A" });
  assert.equal(calls, 2);

  off1();
  off2();
  assert.equal(storageListeners.size, before);
});

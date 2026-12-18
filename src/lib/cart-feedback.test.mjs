// 장바구니 알림·되돌리기 — `node --test src/lib/cart-feedback.test.mjs`
import { test } from "node:test";
import assert from "node:assert/strict";

const {
  describeCartSync,
  cartSyncChangeText,
  removedMessage,
  addedMessage,
  quantitySetMessage,
  restoreCartLines,
  shortName,
} = await import("./cart-feedback.ts");

const product = (id, basePrice, extra = {}) => ({ id, name: `상품 ${id}`, basePrice, offers: [], ...extra });
const line = (p, quantity = 1, offerId = null) => ({ product: p, quantity, offerId });

test("맞추기: 사라진 줄·가격이 바뀐 줄을 알린다", () => {
  const before = [line(product("a", 1000)), line(product("b", 2000)), line(product("c", 3000))];
  const after = [line(product("a", 1000)), line(product("b", 2500))];
  assert.deepEqual(describeCartSync(before, after), [
    { kind: "price", id: "b", name: "상품 b", before: 2000, after: 2500 },
    { kind: "removed", id: "c", name: "상품 c" },
  ]);
});

test("맞추기: 바뀐 게 없으면 빈 목록 · 뒤에만 있는 줄(그 사이 담은 것)은 보지 않는다", () => {
  const before = [line(product("a", 1000), 3)];
  const after = [line(product("a", 1000), 3), line(product("new", 500))];
  assert.deepEqual(describeCartSync(before, after), []);
});

test("맞추기: 직접 고른 업체가 상품에서 빠지면 알린다", () => {
  const withOffer = product("a", 1000, { offers: [{ offerId: "o1" }, { offerId: "o2" }] });
  const without = product("a", 1000, { offers: [{ offerId: "o1" }] });
  assert.deepEqual(describeCartSync([line(withOffer, 1, "o2")], [line(without, 1, "o2")]), [
    { kind: "offer", id: "a", name: "상품 a" },
  ]);
  // 업체를 고르지 않은 줄(자동)은 오퍼가 바뀌어도 말하지 않는다
  assert.deepEqual(describeCartSync([line(withOffer)], [line(without)]), []);
});

test("맞추기: 가격은 화면이 넘긴 잣대로 잰다", () => {
  const before = [line(product("a", 1000, { grossPrice: 1100 }))];
  const after = [line(product("a", 1000, { grossPrice: 1210 }))];
  assert.deepEqual(describeCartSync(before, after), []);
  assert.equal(describeCartSync(before, after, p => p.grossPrice)[0].after, 1210);
});

test("변화 문구", () => {
  assert.equal(
    cartSyncChangeText({ kind: "price", id: "a", name: "x", before: 1000, after: 1200 }),
    "가격이 1,000원에서 1,200원으로 올랐습니다.",
  );
  assert.equal(
    cartSyncChangeText({ kind: "price", id: "a", name: "x", before: 1200, after: 1000 }),
    "가격이 1,200원에서 1,000원으로 내렸습니다.",
  );
  assert.match(cartSyncChangeText({ kind: "removed", id: "a", name: "x" }), /장바구니에서 뺐습니다/);
});

test("알림 문구 — 품명은 줄이고 조사를 붙이지 않는다", () => {
  assert.equal(shortName("가".repeat(30)).length, 24);
  assert.equal(removedMessage([{ product: product("a", 1) }]), "장바구니에서 뺐습니다 · 상품 a");
  assert.equal(removedMessage([{ product: product("a", 1) }, { product: product("b", 1) }]), "장바구니에서 2개 품목을 뺐습니다");
  assert.equal(addedMessage("상품 a", 2, 2), "장바구니에 담았습니다 · 상품 a 2개");
  assert.equal(addedMessage("상품 a", 2, 5), "장바구니에 2개 더 담았습니다 · 상품 a 모두 5개");
  assert.equal(quantitySetMessage("상품 a", 7), "장바구니 수량을 바꿨습니다 · 상품 a 7개");
});

test("되돌리기: 뺄 때의 수량·업체 그대로 — 그 사이 다시 담았어도 수량이 더해지지 않는다", () => {
  // cart.ts addLine/removeLine 과 같은 규칙의 가짜 장바구니
  let cart = [line(product("x", 10), 4)];
  const writer = {
    removeFromCart: id => {
      cart = cart.filter(l => l.product.id !== id);
    },
    addToCart: (p, quantity = 1, offerId = null) => {
      const hit = cart.find(l => l.product.id === p.id);
      cart = hit
        ? cart.map(l => (l.product.id === p.id ? { product: p, quantity: l.quantity + quantity, offerId: offerId ?? l.offerId } : l))
        : [...cart, { product: p, quantity, offerId }];
    },
  };
  const removed = [line(product("a", 100), 3, "o1"), line(product("b", 200), 1)];
  writer.addToCart(product("a", 100), 1); // 그 사이 같은 상품을 하나 다시 담았다
  restoreCartLines(removed, writer);
  assert.deepEqual(
    cart.map(l => [l.product.id, l.quantity, l.offerId]),
    [["x", 4, null], ["a", 3, "o1"], ["b", 1, null]],
  );
});

// 주문 재시도 키 — `npm test` (node --test, 의존성 없음).
//
// 대표 2026-12-22 «안전장치도 만들어». 주문 POST 가 시간 초과된 뒤 새로고침·화면 이동을 하면 키(useRef)가 사라져
// 다시 주문할 때 세모가 늦게 세운(결제한) 첫 주문과 두 건이 될 수 있었다. 이제 키는 장바구니 지문과 함께 탭에 남는다.
import { test } from "node:test";
import assert from "node:assert/strict";

const {
  forgetOrderKey,
  markOrderOutcome,
  markOrderPlaced,
  orderCartFingerprint,
  orderRetryNotice,
  parseOrderRetry,
  peekOrderRetry,
  settleOrderKey,
  takeOrderKey,
} = await import("./order-retry-key.ts");

/** sessionStorage 흉내. `map` 을 넘기면 같은 탭의 새로고침이다(메모리는 비고 sessionStorage 만 남는다). */
function sessionOver(map = new Map()) {
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

/** 막힌 sessionStorage(사파리 프라이빗 등) — 부르면 던진다. */
const blocked = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
};

let seq = 0;
const makeKey = () => `cart-test-${(seq += 1)}`;
const read = (store) => parseOrderRetry(peekOrderRetry(store));

const LINES = [
  { itemId: "st-nitrile-m", offerId: "of-1", quantity: 2 },
  { itemId: "st-postit-654", offerId: "base:st-postit-654", quantity: 1 },
];
const cartA = orderCartFingerprint(LINES, "DIRECT:POSTPAID");

test("시간 초과 → 새로고침 → 다시 주문: 같은 장바구니면 같은 키가 나간다", () => {
  const session = sessionOver();
  const first = takeOrderKey(cartA, makeKey, session);
  markOrderOutcome(first, "unknown", session);

  // 새로고침 — 화면의 useRef 는 사라지고 sessionStorage 만 남는다
  const reloaded = sessionOver(session.map);
  assert.deepEqual(orderRetryNotice(read(reloaded), cartA, false), { kind: "unknown", sameCart: true });
  assert.equal(takeOrderKey(cartA, makeKey, reloaded), first, "같은 키 — 세모가 이미 세운 주문으로 이어 준다");
});

test("답을 받기 전에 새로고침해도(«보내는 중» 으로 남음) 결과 모름으로 보고 같은 키를 쓴다", () => {
  const session = sessionOver();
  const first = takeOrderKey(cartA, makeKey, session);
  const reloaded = sessionOver(session.map);
  assert.equal(orderRetryNotice(read(reloaded), cartA, true), null, "이 화면이 보내는 중이면 알림이 없다");
  assert.deepEqual(orderRetryNotice(read(reloaded), cartA, false), { kind: "unknown", sameCart: true });
  assert.equal(takeOrderKey(cartA, makeKey, reloaded), first);
});

test("장바구니(품목·업체·수량·결제 방법)가 바뀌면 새 키 — 예전 키는 지운다", () => {
  const session = sessionOver();
  const first = takeOrderKey(cartA, makeKey, session);
  markOrderOutcome(first, "unknown", session);

  const otherSupplier = orderCartFingerprint(
    [{ ...LINES[0], offerId: "of-2" }, LINES[1]],
    "DIRECT:POSTPAID",
  );
  assert.notEqual(otherSupplier, cartA, "업체를 바꾸면 다르다");
  assert.deepEqual(orderRetryNotice(read(session), otherSupplier, false), { kind: "unknown", sameCart: false });

  const second = takeOrderKey(otherSupplier, makeKey, session);
  assert.notEqual(second, first);
  assert.notEqual(takeOrderKey(cartA, makeKey, session), first, "되돌려도 지운 키를 다시 쓰지 않는다");

  assert.notEqual(orderCartFingerprint([{ ...LINES[0], quantity: 3 }, LINES[1]], "DIRECT:POSTPAID"), cartA, "수량");
  assert.notEqual(orderCartFingerprint(LINES, "SAFE:CARD"), cartA, "결제 방법");
  assert.notEqual(orderCartFingerprint(LINES.slice(0, 1), "DIRECT:POSTPAID"), cartA, "품목이 빠짐");
  assert.equal(orderCartFingerprint([LINES[1], LINES[0]], "DIRECT:POSTPAID"), cartA, "줄 순서는 따지지 않는다");
});

test("주문이 서면 주문 완료 화면이 열릴 때 키를 지운다 — 그 사이에는 같은 키", () => {
  const session = sessionOver();
  const key = takeOrderKey(cartA, makeKey, session);
  markOrderPlaced(key, "CP-20261222-0001", session);

  assert.deepEqual(orderRetryNotice(read(session), cartA, false), { kind: "placed", orderNo: "CP-20261222-0001" });
  assert.equal(takeOrderKey(cartA, makeKey, session), key, "같은 주문으로 이어진다(두 번 결제되지 않는다)");
  markOrderPlaced(key, "CP-20261222-0001", session);

  settleOrderKey("CP-20261222-0000", session);
  assert.notEqual(peekOrderRetry(session), null, "다른 주문(주문 내역에서 연 것)은 건드리지 않는다");
  settleOrderKey("CP-20261222-0001", session);
  assert.equal(peekOrderRetry(session), null, "완료 화면이 연 주문의 키는 지운다");
  assert.notEqual(takeOrderKey(cartA, makeKey, session), key, "다음 주문은 같은 품목이어도 새 키");
});

test("확정된 거절(4xx)은 키를 지운다 — 세모가 접은 주문의 키는 «이미 취소된 주문 키» 로 거절되므로 새 키", () => {
  const session = sessionOver();
  const key = takeOrderKey(cartA, makeKey, session);
  forgetOrderKey("cart-someone-else", session);
  assert.equal(read(session)?.key, key, "다른 키는 지우지 않는다");
  forgetOrderKey(key, session);
  assert.equal(peekOrderRetry(session), null);
  assert.notEqual(takeOrderKey(cartA, makeKey, session), key);
});

test("세모에 가기 전 거절(로그인 끝)은 키를 그대로 두고 알림을 띄우지 않는다", () => {
  const session = sessionOver();
  const key = takeOrderKey(cartA, makeKey, session);
  markOrderOutcome(key, "rejected", session);
  assert.equal(orderRetryNotice(read(session), cartA, false), null);
  assert.equal(takeOrderKey(cartA, makeKey, session), key);
});

test("sessionStorage 를 못 써도 동작한다 — 이 페이지 메모리로 같은 키", () => {
  for (const store of [null, blocked]) {
    const key = takeOrderKey(cartA, makeKey, store);
    markOrderOutcome(key, "unknown", store);
    assert.equal(takeOrderKey(cartA, makeKey, store), key, `${store ? "막힌" : "없는"} 저장소에서도 같은 키`);
    markOrderPlaced(key, "CP-MEM-1", store);
    settleOrderKey("CP-MEM-1", store);
    assert.equal(peekOrderRetry(store), null);
  }

  // 쓰기만 막힌 저장소(용량 초과)에 옛 값이 남아 있어도 옛 값을 읽지 않는다
  const stale = sessionOver();
  stale.setItem(
    "cpoint.order-retry",
    JSON.stringify({ v: 1, key: "cart-old", cart: "DIRECT:POSTPAID:9:x", state: "unknown", orderNo: null }),
  );
  const quotaFull = { ...stale, setItem: () => blocked.setItem() };
  const key = takeOrderKey(cartA, makeKey, quotaFull);
  assert.equal(stale.map.size, 0, "옛 값은 지웠다");
  assert.equal(takeOrderKey(cartA, makeKey, quotaFull), key);
  forgetOrderKey(key, quotaFull);
  assert.equal(peekOrderRetry(quotaFull), null);
});

test("저장하는 값에 개인정보·품목 목록이 없다 — 키·지문·상태·주문번호뿐", () => {
  const session = sessionOver();
  const cart = orderCartFingerprint([{ itemId: "ITEM-홍길동-010-1234-5678", offerId: null, quantity: 1 }], "SAFE:CARD");
  const key = takeOrderKey(cart, makeKey, session);
  markOrderPlaced(key, "CP-1", session);
  const raw = session.getItem("cpoint.order-retry");
  assert.deepEqual(Object.keys(JSON.parse(raw)).sort(), ["cart", "key", "orderNo", "state", "v"]);
  assert.ok(!raw.includes("홍길동"), "품목 id 는 해시로만 남는다");
  assert.match(JSON.parse(raw).cart, /^SAFE:CARD:1:[0-9a-z]+$/);
});

test("망가진 저장 값은 없는 것으로 본다", () => {
  for (const raw of [
    "{",
    "null",
    '{"v":2,"key":"k","cart":"c","state":"unknown"}',
    '{"v":1,"key":"","cart":"c","state":"unknown"}',
    '{"v":1,"key":"k","cart":"c","state":"?"}',
  ]) {
    assert.equal(parseOrderRetry(raw), null, raw);
  }
  const session = sessionOver();
  session.setItem("cpoint.order-retry", "{");
  assert.equal(takeOrderKey(cartA, () => "cart-fresh", session), "cart-fresh");
});

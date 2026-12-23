// 손님 요청 값의 상한(점검 M11) — 정상 주문은 걸리지 않고, 말이 안 되는 값만 400 으로 돌려보낸다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const { isCount, clientOrderKeyOf, MAX_LINE_QUANTITY, MAX_UNIT_PRICE, MAX_CLIENT_ORDER_KEY } = await import(
  "./input-caps.ts"
);

test("수량 — 1 부터 상한까지의 정수만", () => {
  assert.equal(isCount(1, MAX_LINE_QUANTITY), true);
  assert.equal(isCount(MAX_LINE_QUANTITY, MAX_LINE_QUANTITY), true);
  assert.equal(isCount(MAX_LINE_QUANTITY + 1, MAX_LINE_QUANTITY), false);
  assert.equal(isCount(0, MAX_LINE_QUANTITY), false);
  assert.equal(isCount(-3, MAX_LINE_QUANTITY), false);
  assert.equal(isCount(1.5, MAX_LINE_QUANTITY), false);
  assert.equal(isCount(Number.NaN, MAX_LINE_QUANTITY), false);
  assert.equal(isCount(Number.POSITIVE_INFINITY, MAX_LINE_QUANTITY), false);
  assert.equal(isCount("3", MAX_LINE_QUANTITY), false);
});

test("값 — 안전한 정수를 넘는 값은 받지 않는다", () => {
  assert.equal(isCount(9e15, MAX_UNIT_PRICE), false);
  assert.equal(isCount(2 ** 53, MAX_UNIT_PRICE), false);
  assert.equal(isCount(35_000, MAX_UNIT_PRICE), true);
  // 상한끼리 곱해도 안전한 정수 안이다.
  assert.equal(Number.isSafeInteger(MAX_UNIT_PRICE * 100_000), true);
});

test("주문 키 — 화면이 만드는 UUID 는 그대로 통과", () => {
  const key = randomUUID();
  assert.equal(clientOrderKeyOf(key), key);
  assert.equal(clientOrderKeyOf("order_2026-12-23:abc.DEF"), "order_2026-12-23:abc.DEF");
});

test("주문 키 — 없으면 null(키 없이 주문), 이상하면 undefined(거절)", () => {
  assert.equal(clientOrderKeyOf(undefined), null);
  assert.equal(clientOrderKeyOf(null), null);
  assert.equal(clientOrderKeyOf(""), null);
  assert.equal(clientOrderKeyOf(123), undefined);
  assert.equal(clientOrderKeyOf({}), undefined);
  assert.equal(clientOrderKeyOf("a".repeat(MAX_CLIENT_ORDER_KEY)), "a".repeat(MAX_CLIENT_ORDER_KEY));
  assert.equal(clientOrderKeyOf("a".repeat(MAX_CLIENT_ORDER_KEY + 1)), undefined);
  assert.equal(clientOrderKeyOf("키"), undefined);
  assert.equal(clientOrderKeyOf("a b"), undefined);
  assert.equal(clientOrderKeyOf("a\nb"), undefined);
});

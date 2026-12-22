// 장바구니 새로 읽기 — `npm test` (node --test, 의존성 없음).
//   1) 서버가 «없다» 고 답한 줄(`missing`)만 내리고, 응답에 없는 줄(상한 밖·묻지 못함)은 담긴 값 그대로 둔다.
//      예전에는 응답에 없는 줄을 모두 내려, 서버가 60줄까지만 읽던 때 61번째 줄부터 말없이 사라졌다.
//   2) 품목 단건 조회를 몇 개씩만 동시에(`mapLimit`) — 순서 그대로, 실패하면 새 일을 더 꺼내지 않는다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { refreshedLines } = await import("./cart.ts");
const { mapLimit } = await import("./map-limit.ts");

const product = (id, price = 1000) => ({ id, name: `품목 ${id}`, basePrice: price });
const line = (id, quantity = 1, extra = {}) => ({ product: product(id), quantity, ...extra });

test("받은 상품은 새 값으로, missing 은 내리고, 둘 다 아닌 줄(묻지 못한 61번째 줄 등)은 그대로 둔다", () => {
  const current = [line("a", 2, { offerId: "off-a" }), line("gone", 1), line("far", 3)];
  const next = refreshedLines(current, [product("a", 1200)], ["gone"]);
  assert.deepEqual(next, [
    { product: product("a", 1200), quantity: 2, offerId: "off-a" },
    // 응답에도 missing 에도 없는 줄 — 담긴 값 그대로(사라진 품목으로 보지 않는다)
    line("far", 3),
  ]);
});

test("200줄 넘는 장바구니 — 서버가 앞 200줄만 읽어도 나머지 줄이 지워지지 않는다", () => {
  const current = Array.from({ length: 250 }, (_, n) => line(`item-${n}`));
  const fresh = current.slice(0, 200).map(entry => product(entry.product.id, 900));
  const next = refreshedLines(current, fresh, []);
  assert.equal(next.length, 250);
  assert.equal(next[199].product.basePrice, 900);
  assert.equal(next[249].product.basePrice, 1000);
});

test("옛 서버(missing 없음)거나 받은 상품이 하나도 없으면 아무것도 지우지 않는다", () => {
  const current = [line("a"), line("b")];
  // missing 이 없으면 응답에 빠진 줄도 그대로
  assert.deepEqual(refreshedLines(current, [product("a", 1100)], []).map(entry => entry.product.id), ["a", "b"]);
  // 빈 응답은 예전처럼 «아무것도 안 함»(null)
  assert.equal(refreshedLines(current, [], ["a", "b"]), null);
});

test("mapLimit — 결과는 입력 순서, 한꺼번에는 limit 개까지", async () => {
  let running = 0;
  let peak = 0;
  const result = await mapLimit([5, 1, 4, 2, 3, 6, 7], 3, async (value, index) => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise(resolve => setTimeout(resolve, value));
    running -= 1;
    return `${index}:${value}`;
  });
  assert.deepEqual(result, ["0:5", "1:1", "2:4", "3:2", "4:3", "5:6", "6:7"]);
  assert.equal(peak, 3);
  assert.deepEqual(await mapLimit([], 10, async value => value), []);
});

test("mapLimit — 하나가 실패하면 그 오류로 끝나고 새 일을 더 꺼내지 않는다", async () => {
  const started = [];
  await assert.rejects(
    mapLimit(Array.from({ length: 50 }, (_, n) => n), 2, async value => {
      started.push(value);
      await new Promise(resolve => setImmediate(resolve));
      if (value === 1) throw new Error("실패");
      return value;
    }),
    /실패/,
  );
  // 일꾼 둘이 0·1 을 집고, 1 이 실패한 뒤에는 0 을 끝낸 일꾼이 집은 것까지만
  assert.ok(started.length <= 3, `시작한 일 ${started.length}`);
});

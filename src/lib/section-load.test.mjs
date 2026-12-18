// 칸 하나의 바깥 호출 — `node --test src/lib/section-load.test.mjs` (의존성 없음).
// 몰 홈(app/shop/page.tsx)이 칸마다 세모 호출을 한꺼번에 시작하고, 한 칸의 장애가 다른 칸을 막지 않는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";

const { loadSection } = await import("./section-load.ts");

class KnownError extends Error {}
const known = error => error instanceof KnownError;
const wait = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms));

test("곧바로 시작한다 — 넷을 함께 기다리면 가장 느린 하나만큼만 걸린다", async () => {
  const started = Date.now();
  const sections = [80, 120, 100, 60].map(ms => loadSection(() => wait(ms, ms), null, known));
  const results = await Promise.all(sections);
  const took = Date.now() - started;
  assert.deepEqual(results, [80, 120, 100, 60]);
  // 차례로 기다리면 360ms. 함께 시작했으면 가장 느린 120ms 언저리다.
  assert.ok(took < 300, `함께 시작해야 한다(${took}ms)`);
});

test("알려진 장애는 대신값으로 끝나고, 다른 칸은 그대로 받는다", async () => {
  const absorbed = [];
  const absorb = error => {
    if (!known(error)) return false;
    absorbed.push(error.message);
    return true;
  };
  const failing = loadSection(async () => { throw new KnownError("피드 장애"); }, [], absorb);
  const healthy = loadSection(() => wait(10, ["주문"]), [], absorb);
  assert.deepEqual(await failing, []);
  assert.deepEqual(await healthy, ["주문"]);
  assert.deepEqual(absorbed, ["피드 장애"]);
});

test("모르는 오류는 숨기지 않고 그대로 던진다", async () => {
  const broken = loadSection(async () => { throw new TypeError("코드 잘못"); }, null, known);
  await assert.rejects(broken, TypeError);
});

test("받기 전에 거부되어도 «처리 안 된 거부» 가 생기지 않는다", async () => {
  const unhandled = [];
  const onUnhandled = reason => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);
  try {
    const early = loadSection(async () => { throw new TypeError("먼저 실패"); }, null, known);
    await wait(30); // 기다리는 칸이 아직 받지 않은 사이
    assert.deepEqual(unhandled, []);
    await assert.rejects(early, TypeError);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});

test("run 이 약속을 돌려주기 전에 바로 던져도 같은 길로 간다", async () => {
  const result = loadSection(() => { throw new KnownError("즉시"); }, "대신", known);
  assert.equal(await result, "대신");
});

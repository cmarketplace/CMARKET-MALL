// 데모 값(SHOP_DEMO_*)은 Vercel 운영 배포에서 켜지지 않는다 — `npm test`.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const { isDemoCatalog, isDemoMode } = await import("./demo-mode.ts");

const KEYS = ["VERCEL_ENV", "SHOP_DEMO_MEMBER", "SHOP_DEMO_CATALOG"];
const saved = Object.fromEntries(KEYS.map(key => [key, process.env[key]]));
afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

test("미리보기·로컬에서는 데모 신원·예시 카탈로그가 켜진다", () => {
  process.env.VERCEL_ENV = "preview";
  process.env.SHOP_DEMO_MEMBER = "demo-1";
  process.env.SHOP_DEMO_CATALOG = "1";
  assert.equal(isDemoMode(), true);
  assert.equal(isDemoCatalog(), true);
  delete process.env.VERCEL_ENV;
  assert.equal(isDemoMode(), true);
  assert.equal(isDemoCatalog(), true);
});

test("Vercel 운영 배포에서는 값이 있어도 둘 다 꺼진다", () => {
  process.env.VERCEL_ENV = "production";
  process.env.SHOP_DEMO_MEMBER = "demo-1";
  process.env.SHOP_DEMO_CATALOG = "1";
  assert.equal(isDemoMode(), false);
  assert.equal(isDemoCatalog(), false);
});

test("값이 없으면 꺼짐", () => {
  delete process.env.VERCEL_ENV;
  delete process.env.SHOP_DEMO_MEMBER;
  process.env.SHOP_DEMO_CATALOG = "0";
  assert.equal(isDemoMode(), false);
  assert.equal(isDemoCatalog(), false);
});

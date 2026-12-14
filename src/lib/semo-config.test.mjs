// 몰 기능 스위치 · 기본 정보의 대체 규칙 — `npm test` (node --test). 세모 `/config` 는 fetch 를 바꿔 끼워 흉내 낸다.
import { registerHooks } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { loadMallConfig, parseConfigPayload, resetMallConfigMemory, legacyFeatures, CONFIG_TIMEOUT_MS } = await import(
  "./semo-config.ts"
);
const { MALL_FEATURE_KEYS } = await import("./mall-config-types.ts");
const { ipAllowed } = await import("./ip-allowlist.ts");
const { effectiveGroupCodes, isAllowedGroup } = await import("./shop-auth.ts");

const ENV_KEYS = ["SEMO_API_BASE", "SEMO_API_KEY", "STOREFRONT_SLUG", "SHOP_REACTIONS", "SHOP_LINK_BUY"];
const savedEnv = {};
const realFetch = globalThis.fetch;
const realError = console.error;

beforeEach(() => {
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.SEMO_API_BASE = "https://semo.test/api/v1/";
  process.env.SEMO_API_KEY = "test-key";
  resetMallConfigMemory();
  console.error = () => {};
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  globalThis.fetch = realFetch;
  console.error = realError;
});

const LEGACY_TRUE = [
  "BOOKMARKS",
  "OFFER_TABLE",
  "RECOMMENDATIONS",
  "BUYER_SHELVES",
  "PRICE_WATCH",
  "QUOTE_DOCUMENT",
  "DELIVERY_SITE",
  "SUPPLIER_COMBINATION",
  "SUBSCRIPTIONS",
  "REQUEST_HUB",
  "BUDGET_TOOLS",
  "REORDER",
  "ORDER_CSV",
  "ORDER_SELF_CANCEL",
];

function allKeys(value) {
  return Object.fromEntries(MALL_FEATURE_KEYS.map(key => [key, value]));
}

const PROFILE = {
  displayName: "세모네모 테스트",
  logoUrl: "https://cdn.test/logo.png",
  notice: "12월 31일은 배송이 쉽니다.",
  contactPhone: "02-000-0000",
  contactEmail: "help@test.kr",
  orderGuide: "오후 2시 전 주문은 당일 출고",
  allowedGroupCodes: ["1022"],
  allowedIps: ["10.0.0.0/8"],
};

function okBody(overrides = {}) {
  return {
    success: true,
    message: "ok",
    data: { slug: "c-point", features: { ...allKeys(false), BOOKMARKS: true, LINK_BUY: true }, profile: PROFILE, ...overrides },
  };
}

function respond(status, body) {
  return async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
}

test("세모 키가 없으면 legacy — 오늘 켜진 기능만 켜짐, 예전 환경변수 둘을 따른다, 기본 정보는 전부 null", async () => {
  delete process.env.SEMO_API_KEY;
  process.env.SHOP_REACTIONS = "1";
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error("부르면 안 된다");
  };
  const config = await loadMallConfig();
  assert.equal(called, false);
  assert.equal(config.source, "legacy");
  for (const key of MALL_FEATURE_KEYS) {
    const expected = LEGACY_TRUE.includes(key) || key === "REACTIONS";
    assert.equal(config.features[key], expected, key);
  }
  assert.equal(config.profile.displayName, null);
  assert.equal(config.profile.allowedGroupCodes, null);
});

test("legacy 의 LINK_BUY·REACTIONS 는 환경변수가 '1' 일 때만", () => {
  process.env.SHOP_LINK_BUY = "1";
  process.env.SHOP_REACTIONS = "0";
  const features = legacyFeatures();
  assert.equal(features.LINK_BUY, true);
  assert.equal(features.REACTIONS, false);
  assert.equal(features.POINTS, false);
  assert.equal(features.MALL_AUTO_JOIN, false);
});

test("/config 가 404(세모 미배포) 면 legacy — 운영이 오늘과 같다", async () => {
  process.env.SHOP_LINK_BUY = "1";
  globalThis.fetch = respond(404, { success: false, message: "Cannot GET" });
  const config = await loadMallConfig();
  assert.equal(config.source, "legacy");
  assert.equal(config.features.BOOKMARKS, true);
  assert.equal(config.features.LINK_BUY, true);
  assert.equal(config.features.SHIPMENT_TRACKING, false);
});

test("정상 응답 — 주소·키 헤더·no-store 로 부르고 세모 값을 그대로 쓴다", async () => {
  let seen;
  globalThis.fetch = async (url, init) => {
    seen = { url: String(url), init };
    return new Response(JSON.stringify(okBody()), { status: 200 });
  };
  const config = await loadMallConfig();
  assert.equal(seen.url, "https://semo.test/api/v1/external/storefronts/c-point/config");
  assert.equal(seen.init.headers["X-API-Key"], "test-key");
  assert.equal(seen.init.cache, "no-store");
  assert.ok(seen.init.signal instanceof AbortSignal);
  assert.equal(config.source, "semo");
  assert.equal(config.features.BOOKMARKS, true);
  assert.equal(config.features.LINK_BUY, true);
  assert.equal(config.features.SUBSCRIPTIONS, false);
  assert.deepEqual(config.profile, PROFILE);
});

test("5xx 면 기능은 전부 꺼짐, 기본 정보는 마지막으로 받은 값", async () => {
  globalThis.fetch = respond(200, okBody());
  await loadMallConfig();
  globalThis.fetch = respond(503, { success: false });
  const config = await loadMallConfig();
  assert.equal(config.source, "fallback");
  assert.deepEqual(config.features, allKeys(false));
  assert.deepEqual(config.profile, PROFILE);
});

test("받은 적이 없는데 실패하면 기본 정보는 전부 null", async () => {
  globalThis.fetch = respond(500, "oops");
  const config = await loadMallConfig();
  assert.equal(config.source, "fallback");
  assert.deepEqual(config.features, allKeys(false));
  assert.equal(config.profile.displayName, null);
  assert.equal(config.profile.allowedIps, null);
});

test(`${CONFIG_TIMEOUT_MS}ms 안에 답이 없으면 끊고 전부 꺼짐`, async () => {
  globalThis.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
  const started = Date.now();
  const config = await loadMallConfig();
  const elapsed = Date.now() - started;
  assert.equal(config.source, "fallback");
  assert.deepEqual(config.features, allKeys(false));
  assert.ok(elapsed >= CONFIG_TIMEOUT_MS - 50 && elapsed < CONFIG_TIMEOUT_MS + 1000, `elapsed ${elapsed}`);
});

test("네트워크 오류도 실패(전부 꺼짐)", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  assert.equal((await loadMallConfig()).source, "fallback");
});

test("JSON 이 아닌 응답은 실패", async () => {
  globalThis.fetch = respond(200, "<html>");
  assert.equal((await loadMallConfig()).source, "fallback");
});

test("모양이 틀리면 실패 — 마지막 값은 덮어쓰지 않는다", async () => {
  globalThis.fetch = respond(200, okBody());
  await loadMallConfig();
  globalThis.fetch = respond(200, okBody({ features: { ...allKeys(true), BOOKMARKS: "yes" } }));
  const config = await loadMallConfig();
  assert.equal(config.source, "fallback");
  assert.deepEqual(config.features, allKeys(false));
  assert.deepEqual(config.profile, PROFILE);
});

test("모양 검사 — 봉투·slug·features·profile", () => {
  const ok = okBody();
  assert.ok(parseConfigPayload(ok, "c-point"));
  assert.equal(parseConfigPayload({ ...ok, success: false }, "c-point"), null, "success false");
  assert.equal(parseConfigPayload(ok.data, "c-point"), null, "봉투 없음");
  assert.equal(parseConfigPayload(ok, "kclmro"), null, "다른 몰 slug");
  assert.equal(parseConfigPayload(okBody({ features: [] }), "c-point"), null, "features 배열");
  assert.equal(parseConfigPayload(okBody({ profile: null }), "c-point"), null, "profile 없음");
  assert.equal(parseConfigPayload(okBody({ profile: { ...PROFILE, notice: 3 } }), "c-point"), null, "notice 숫자");
  assert.equal(parseConfigPayload(okBody({ profile: { ...PROFILE, allowedGroupCodes: "1022" } }), "c-point"), null);
  assert.equal(parseConfigPayload(okBody({ profile: { ...PROFILE, allowedGroupCodes: ["10a"] } }), "c-point"), null);
  assert.equal(parseConfigPayload(okBody({ profile: { ...PROFILE, allowedIps: ["not-an-ip"] } }), "c-point"), null);
  assert.equal(parseConfigPayload(okBody({ profile: { ...PROFILE, logoUrl: "javascript:alert(1)" } }), "c-point"), null);
});

test("빠진 기능 키는 꺼짐, 모르는 키는 버린다, 빈 문구는 null", () => {
  const parsed = parseConfigPayload(
    okBody({ features: { BOOKMARKS: true, FUTURE_KEY: true }, profile: { ...PROFILE, notice: "  ", contactPhone: undefined } }),
    "c-point",
  );
  assert.ok(parsed);
  assert.equal(parsed.features.BOOKMARKS, true);
  assert.equal(parsed.features.REACTIONS, false);
  assert.equal("FUTURE_KEY" in parsed.features, false);
  assert.equal(parsed.profile.notice, null);
  assert.equal(parsed.profile.contactPhone, null);
});

test("STOREFRONT_SLUG 를 따른다", async () => {
  process.env.STOREFRONT_SLUG = "kclmro";
  let url;
  globalThis.fetch = async u => {
    url = String(u);
    return new Response(JSON.stringify(okBody({ slug: "kclmro" })), { status: 200 });
  };
  const config = await loadMallConfig();
  assert.match(url, /\/storefronts\/kclmro\/config$/);
  assert.equal(config.source, "semo");
});

/* ── 입장 기관 · 접속 IP ─────────────────────────────────────────────────── */

test("입장 기관 — 세모 값이 있으면 그것, null 이면 환경변수 값(빈 목록 = 전체 허용)", () => {
  assert.deepEqual(effectiveGroupCodes(["1022", "1009"]), [1022, 1009]);
  assert.equal(isAllowedGroup(1022, effectiveGroupCodes(["1022"])), true);
  assert.equal(isAllowedGroup(1009, effectiveGroupCodes(["1022"])), false);
  assert.equal(isAllowedGroup(null, effectiveGroupCodes(["1022"])), false);
  // 테스트 프로세스에는 CMARKET_GROUP_CODES 가 없다 → 환경변수 목록은 비어 있고 전체 허용.
  assert.equal(isAllowedGroup(1009, effectiveGroupCodes(null)), true);
  assert.equal(isAllowedGroup(1009, effectiveGroupCodes([])), true);
});

test("세모가 죽어도 입장 기관은 마지막으로 받은 값", async () => {
  globalThis.fetch = respond(200, okBody());
  await loadMallConfig();
  globalThis.fetch = respond(502, "bad gateway");
  const config = await loadMallConfig();
  assert.equal(isAllowedGroup(1009, effectiveGroupCodes(config.profile.allowedGroupCodes)), false);
  assert.equal(isAllowedGroup(1022, effectiveGroupCodes(config.profile.allowedGroupCodes)), true);
});

test("접속 IP — null·빈 목록은 제한 없음, CIDR·정확 일치, 모르는 IP 는 거절", () => {
  assert.equal(ipAllowed("1.2.3.4", null), true);
  assert.equal(ipAllowed(null, null), true);
  assert.equal(ipAllowed("1.2.3.4", []), true);
  assert.equal(ipAllowed("10.20.30.40", ["10.0.0.0/8"]), true);
  assert.equal(ipAllowed("11.0.0.1", ["10.0.0.0/8"]), false);
  assert.equal(ipAllowed("192.168.1.7", ["192.168.1.7"]), true);
  assert.equal(ipAllowed("192.168.1.8", ["192.168.1.7/32"]), false);
  assert.equal(ipAllowed("::ffff:10.1.1.1", ["10.0.0.0/8"]), true);
  assert.equal(ipAllowed("2001:db8::1", ["2001:DB8::1"]), true);
  assert.equal(ipAllowed("anything", ["0.0.0.0/0"]), false);
  assert.equal(ipAllowed("8.8.8.8", ["0.0.0.0/0"]), true);
  assert.equal(ipAllowed(null, ["10.0.0.0/8"]), false);
});

// 씨마켓 로그아웃 화면 주소 — 몰에서 로그아웃하면 씨마켓 세션까지 끝내러 보낸다.
import { test } from "node:test";
import assert from "node:assert/strict";

const { cmarketLogoutUrl, shopOriginFrom } = await import("./cmarket-logout.ts");

test("authorize 와 같은 테넌트 호스트의 /sso/logout 으로 client_id·돌아올 주소를 싣는다", () => {
  const url = new URL(
    cmarketLogoutUrl({
      authorizeUrl: "https://tenant.c-market.kr/sso/authorize",
      clientId: "mall-client",
      returnTo: "https://www.mall.example.com/",
    }),
  );
  assert.equal(url.origin, "https://tenant.c-market.kr");
  assert.equal(url.pathname, "/sso/logout");
  assert.equal(url.searchParams.get("client_id"), "mall-client");
  assert.equal(url.searchParams.get("post_logout_redirect_uri"), "https://www.mall.example.com/");
});

test("SSO 키가 없거나 authorize 주소가 깨졌으면 null — 몰 세션만 지운다", () => {
  assert.equal(
    cmarketLogoutUrl({ authorizeUrl: "https://tenant.c-market.kr/sso/authorize", clientId: undefined, returnTo: "https://www.mall.example.com/" }),
    null,
  );
  assert.equal(
    cmarketLogoutUrl({ authorizeUrl: "https://tenant.c-market.kr/sso/authorize", clientId: "  ", returnTo: "https://www.mall.example.com/" }),
    null,
  );
  assert.equal(
    cmarketLogoutUrl({ authorizeUrl: "not a url", clientId: "mall-client", returnTo: "https://www.mall.example.com/" }),
    null,
  );
});

const headersOf = (values) => (name) => values[name] ?? null;

test("앞단 머리(x-forwarded-*)로 이 몰의 origin 을 만든다", () => {
  assert.equal(
    shopOriginFrom(headersOf({ "x-forwarded-host": "www.mall.example.com", "x-forwarded-proto": "https", host: "internal:3000" })),
    "https://www.mall.example.com",
  );
});

test("앞단 머리가 없으면 host 로, localhost 는 http", () => {
  assert.equal(shopOriginFrom(headersOf({ host: "localhost:3000" })), "http://localhost:3000");
  assert.equal(shopOriginFrom(headersOf({ host: "www.mall.example.com" })), "https://www.mall.example.com");
});

test("머리가 없으면 null", () => {
  assert.equal(shopOriginFrom(headersOf({})), null);
});

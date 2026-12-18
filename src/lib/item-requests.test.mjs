import { registerHooks } from "node:module";
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { itemsWaitingToBuy } = await import("./item-request-types.ts");
const { itemRequestErrors, parseItemRequest, requestUrl, titleFromShare } = await import("./item-request-validate.ts");

const draft = {
  link: "https://shop.example.com/p/1",
  title: "방진 마스크 50매",
  quantity: "",
  memo: "",
  organizationName: "",
  contactName: "김담당",
  contactPhone: "010-1234-5678",
  contactEmail: "",
};
const keys = (d) => Object.keys(itemRequestErrors({ ...draft, ...d }));

test("링크·이름·담당자와 알림 받을 곳 하나면 접수된다", () => {
  assert.deepEqual(keys({}), []);
  assert.deepEqual(keys({ contactPhone: "", contactEmail: "kim@example.com" }), []);
  assert.deepEqual(keys({ contactPhone: "02-123-4567", contactEmail: "kim@example.com" }), []);
  assert.deepEqual(keys({ link: " ", title: " ", contactName: "" }), ["link", "title", "contactName"]);
});

test("알림이 갈 곳이 없으면 막는다 — 유선 번호만으로는 문자가 가지 않는다", () => {
  assert.deepEqual(keys({ contactPhone: "" }), ["contactPhone"]);
  assert.match(itemRequestErrors({ ...draft, contactPhone: "02-1234-5678" }).contactPhone, /휴대폰/);
  assert.deepEqual(keys({ contactPhone: "+82 10-1234-5678" }), []);
  assert.deepEqual(keys({ contactEmail: "kim@" }), ["contactEmail"]);
});

test("세모가 받지 않는 주소는 보내기 전에 막는다", () => {
  assert.equal(requestUrl("[쿠팡] 마스크 https://www.coupang.com/vp/products/1?a=장"), "https://www.coupang.com/vp/products/1?a=%EC%9E%A5");
  for (const bad of ["마스크", "javascript:alert(1)", "http://localhost/a", "https://user:pw@shop.example.com/"]) {
    assert.equal(requestUrl(bad), null, bad);
  }
});

test("공유 글에서 상품 이름을 짐작한다", () => {
  assert.equal(titleFromShare("쿠팡을 추천합니다!\n3M 방진 마스크 8822 10매\nhttps://link.coupang.com/a/x"), "3M 방진 마스크 8822 10매");
  assert.equal(titleFromShare("쿠팡을 추천합니다!3M 방진 마스크 8822 10매https://link.coupang.com/a/x"), "3M 방진 마스크 8822 10매");
  assert.equal(titleFromShare("[네이버 쇼핑] 더블에이 A4 80g https://naver.me/x"), "더블에이 A4 80g");
  assert.equal(titleFromShare("https://naver.me/x"), "");
});

test("서버는 같은 규칙으로 다시 보고, 빈 칸은 보내지 않는다", () => {
  assert.deepEqual(parseItemRequest({ ...draft, quantity: " 30개 ", clientRequestKey: "item-00000001" }), {
    ok: true,
    value: {
      clientRequestKey: "item-00000001",
      url: "https://shop.example.com/p/1",
      title: "방진 마스크 50매",
      quantity: "30개",
      memo: undefined,
      organizationName: undefined,
      contactName: "김담당",
      contactPhone: "010-1234-5678",
      contactEmail: undefined,
    },
  });
  assert.equal(parseItemRequest({ ...draft }).ok, false);
  assert.equal(parseItemRequest(null).ok, false);
  assert.equal(parseItemRequest({ ...draft, title: ["x"], clientRequestKey: "item-00000001" }).ok, false);
  assert.match(parseItemRequest({ ...draft, memo: "가".repeat(1001), clientRequestKey: "item-00000001" }).message, /1,000자/);
});

const NOW = Date.parse("2026-12-20T00:00:00Z");
const done = (id, itemId, registeredAt, extra = {}) => ({
  id,
  status: "REGISTERED",
  registeredAt,
  item: itemId ? { id: itemId, name: itemId } : null,
  ...extra,
});
const order = (itemId, createdAt, status = "PLACED") => ({ status, createdAt, items: [{ itemId }] });

test("등록됐고 아직 안 산 것만, 최근 순으로 한 번씩 권한다", () => {
  const requests = [
    done("old", "a", "2026-12-05T00:00:00Z"),
    done("mask", "b", "2026-12-18T00:00:00Z"),
    done("glove", "c", "2026-12-19T00:00:00Z"),
    done("mask-again", "b", "2026-12-17T00:00:00Z"),
    done("gone", null, "2026-12-19T00:00:00Z"),
    { id: "wait", status: "IN_REVIEW", registeredAt: null, item: null },
  ];
  const ids = (orders) => itemsWaitingToBuy(requests, orders, NOW).map((r) => r.id);
  assert.deepEqual(ids([]), ["glove", "mask"]);
  assert.deepEqual(ids([order("c", "2026-12-19T05:00:00Z")]), ["mask"]);
  // 취소한 주문과 등록 전에 낸 주문은 «산 것» 이 아니다
  assert.deepEqual(ids([order("c", "2026-12-19T05:00:00Z", "CANCELED"), order("b", "2026-12-01T00:00:00Z")]), ["glove", "mask"]);
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.SEMO_API_BASE;
  delete process.env.SEMO_API_KEY;
});

function semoAnswers(status, body) {
  process.env.SEMO_API_BASE = "https://semo.example.com/api/v1";
  process.env.SEMO_API_KEY = "test-key";
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  };
  return calls;
}

test("명의는 서버가 붙이고, 세모에 기능이 없으면 목록은 비고 접수는 503 이다", async () => {
  const { cancelItemRequest, createItemRequest, listItemRequests } = await import("./item-requests.ts");
  const calls = semoAnswers(200, { success: true, data: { items: [] } });
  assert.deepEqual(await listItemRequests("SUPPLIER::corp1"), []);
  assert.match(calls[0].url, /\/external\/storefronts\/c-point\/item-requests\?ownerKey=SUPPLIER%3A%3Acorp1$/);

  const sent = semoAnswers(201, { success: true, data: { id: "r1" } });
  await createItemRequest("SUPPLIER::corp1", { clientRequestKey: "item-00000001", url: "https://a.example", title: "x", contactName: "y" });
  assert.equal(sent[0].body.ownerKey, "SUPPLIER::corp1");

  semoAnswers(404, { success: false, message: "Cannot GET /x" });
  assert.deepEqual(await listItemRequests("SUPPLIER::corp1"), []);
  semoAnswers(404, { success: false, message: "Cannot POST /x" });
  await assert.rejects(createItemRequest("SUPPLIER::corp1", {}), (e) => e.status === 503 && /준비/.test(e.message));
  // 진짜 «없는 요청» 은 세모 문구 그대로
  semoAnswers(404, { success: false, message: "요청을 찾을 수 없습니다." });
  await assert.rejects(cancelItemRequest("SUPPLIER::corp1", "r9"), (e) => e.status === 404 && /찾을 수/.test(e.message));
});

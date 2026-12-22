// 링크로 물품등록 요청 — `node --test src/lib/item-requests.test.mjs` (의존성 없음)
// 칸 규칙·세모로 보내는 본문의 모양·상태 이름을 세모 #2167(`storefront-item-requests`)과 맞춰 둔다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const {
  ITEM_REQUEST_STATUSES,
  ITEM_REQUEST_STATUS_LABEL,
  ITEM_REQUEST_STATUS_HINT,
  CANCELABLE_ITEM_REQUEST_STATUSES,
  itemRequestStatusLabel,
} = await import("./item-request-types.ts");
const { itemRequestErrors, parseItemRequest, requestUrl, semoItemRequestBody, titleFromShare, isMobile, ITEM_REQUEST_FIELDS } =
  await import("./item-request-validate.ts");

// 세모 `presentation/dto/item-request.dto.ts` CreateItemRequestDto 의 칸(ItemRequestOwnerDto 의 ownerKey 포함)
const SEMO_CREATE_FIELDS = [
  "ownerKey",
  "clientRequestKey",
  "url",
  "title",
  "quantity",
  "memo",
  "organizationName",
  "contactName",
  "contactPhone",
  "contactEmail",
];
const SEMO_REQUIRED_FIELDS = ["ownerKey", "clientRequestKey", "url", "title", "contactName"];

const EMPTY = {
  link: "",
  title: "",
  quantity: "",
  memo: "",
  organizationName: "",
  contactName: "",
  contactPhone: "",
  contactEmail: "",
};
const FILLED = {
  ...EMPTY,
  link: "[쿠팡] 3M 방진마스크 8822 10매 https://www.coupang.com/vp/products/123?itemId=9",
  title: " 3M 방진마스크 8822 10매 ",
  contactName: " 김세모 ",
  contactPhone: "010-1234-5678",
};
// 화면의 `newRequestKey("item")` 모양(접두어-시각36진-UUID)
const KEY = "item-mabc123-0b1c7a0e-5a0f-4a44-9d0e-2f3f4f2f7b10";

/* ── 상태 → 이름 ─────────────────────────────────────────────────── */

test("상태는 세모 ITEM_REQUEST_STATUSES 와 같은 다섯 개, 같은 차례", () => {
  assert.deepEqual([...ITEM_REQUEST_STATUSES], ["RECEIVED", "IN_REVIEW", "REGISTERED", "REJECTED", "CANCELED"]);
});

test("상태 → 화면 이름(세모 DTO 설명과 같은 말)", () => {
  assert.deepEqual(ITEM_REQUEST_STATUS_LABEL, {
    RECEIVED: "접수",
    IN_REVIEW: "확인 중",
    REGISTERED: "등록 완료",
    REJECTED: "등록 못 함",
    CANCELED: "취소",
  });
  for (const status of ITEM_REQUEST_STATUSES) {
    assert.equal(itemRequestStatusLabel(status), ITEM_REQUEST_STATUS_LABEL[status]);
    assert.ok(ITEM_REQUEST_STATUS_HINT[status], `${status} 안내가 없다`);
  }
});

test("세모가 모르는 상태를 보내면 지어내지 않고 «확인 중» 으로 접는다", () => {
  assert.equal(itemRequestStatusLabel("ON_HOLD"), "확인 중");
  assert.equal(itemRequestStatusLabel(""), "확인 중");
});

test("손님이 거둘 수 있는 건 접수·확인 중뿐(세모 CANCELABLE_STATUSES)", () => {
  assert.deepEqual([...CANCELABLE_ITEM_REQUEST_STATUSES], ["RECEIVED", "IN_REVIEW"]);
});

/* ── 칸 규칙 ──────────────────────────────────────────────────────── */

test("빈 칸 — 링크·물품 이름·담당자·알림 받을 곳을 묻는다", () => {
  const errors = itemRequestErrors(EMPTY);
  assert.deepEqual(Object.keys(errors).sort(), ["contactName", "contactPhone", "link", "title"]);
  assert.match(errors.contactPhone, /휴대폰 번호나 이메일/);
});

test("다 적으면 오류가 없다", () => {
  assert.deepEqual(itemRequestErrors(FILLED), {});
});

test("공유하기 글에서 주소와 물품 이름을 꺼낸다", () => {
  assert.equal(requestUrl(FILLED.link), "https://www.coupang.com/vp/products/123?itemId=9");
  assert.equal(titleFromShare(FILLED.link), "3M 방진마스크 8822 10매");
  assert.equal(titleFromShare("쿠팡을 추천합니다!\n[쿠팡] 니트릴 장갑 M 100매\nhttps://link.coupang.com/a/abc"), "니트릴 장갑 M 100매");
});

test("세모가 받지 않는 주소는 여기서 먼저 막는다(http(s)·점 있는 호스트·계정 없음·2,000자)", () => {
  assert.equal(requestUrl("주소 없음"), null);
  assert.equal(requestUrl("ftp://shop.example.com/a"), null);
  assert.equal(requestUrl("https://localhost/a"), null);
  assert.equal(requestUrl("https://user:pw@shop.example.com/a"), null);
  assert.equal(requestUrl(`https://shop.example.com/${"a".repeat(2_000)}`), null);
  assert.equal(requestUrl("http://shop.example.com/p/1"), "http://shop.example.com/p/1");
  assert.match(itemRequestErrors({ ...FILLED, link: "ftp://shop.example.com/a" }).link, /https:\/\//);
});

test("알림 받을 곳 — 휴대폰(문자) 또는 이메일 하나는 꼭. 유선 번호만으로는 안 된다", () => {
  assert.equal(isMobile("010-1234-5678"), true);
  assert.equal(isMobile("+82 10-1234-5678"), true);
  assert.equal(isMobile("02-1234-5678"), false);
  assert.match(itemRequestErrors({ ...FILLED, contactPhone: "02-1234-5678" }).contactPhone, /휴대폰 번호\(010 등\)/);
  assert.deepEqual(itemRequestErrors({ ...FILLED, contactPhone: "02-1234-5678", contactEmail: "kim@example.kr" }), {});
  assert.deepEqual(itemRequestErrors({ ...FILLED, contactPhone: "", contactEmail: "kim@example.kr" }), {});
  assert.match(itemRequestErrors({ ...FILLED, contactPhone: "010-12" }).contactPhone, /숫자와 하이픈/);
  assert.match(itemRequestErrors({ ...FILLED, contactEmail: "kim@" }).contactEmail, /이메일 주소/);
});

test("길이는 세모 DTO 와 같다 — 이름 200·수량 60·요청 내용 1,000·기관 120·담당자 60자", () => {
  assert.equal(itemRequestErrors({ ...FILLED, title: "가".repeat(200) }).title, undefined);
  assert.match(itemRequestErrors({ ...FILLED, title: "가".repeat(201) }).title, /200자/);
  assert.match(itemRequestErrors({ ...FILLED, quantity: "1".repeat(61) }).quantity, /60자/);
  assert.match(itemRequestErrors({ ...FILLED, memo: "가".repeat(1_001) }).memo, /1,000자/);
  assert.match(itemRequestErrors({ ...FILLED, organizationName: "가".repeat(121) }).organizationName, /120자/);
  assert.match(itemRequestErrors({ ...FILLED, contactName: "가".repeat(61) }).contactName, /60자/);
  assert.match(itemRequestErrors({ ...FILLED, title: "   " }).title, /물품 이름/);
});

test("서버 라우트 — 요청 키가 세모 모양이 아니면 받지 않는다", () => {
  assert.equal(parseItemRequest({ ...FILLED }).ok, false);
  assert.equal(parseItemRequest({ ...FILLED, clientRequestKey: "short" }).ok, false);
  assert.equal(parseItemRequest({ ...FILLED, clientRequestKey: "한글키는안됩니다1234" }).ok, false);
  assert.equal(parseItemRequest(null).ok, false);
});

test("서버 라우트 — 틀리면 화면 차례의 첫 문구", () => {
  const parsed = parseItemRequest({ ...EMPTY, clientRequestKey: KEY });
  assert.equal(parsed.ok, false);
  assert.equal(parsed.message, itemRequestErrors(EMPTY)[ITEM_REQUEST_FIELDS.find(field => itemRequestErrors(EMPTY)[field])]);
  assert.match(parsed.message, /상품 링크/);
});

/* ── 세모로 보내는 본문 ───────────────────────────────────────────── */

test("본문 — 세모 CreateItemRequestDto 칸만, 다듬은 값으로, 빈 선택 칸은 싣지 않는다", () => {
  const parsed = parseItemRequest({ ...FILLED, quantity: "  ", memo: "", clientRequestKey: KEY, ownerKey: "BUYER::남의키" });
  assert.equal(parsed.ok, true);
  const body = semoItemRequestBody("BUYER:G001:kim", parsed.value);
  assert.deepEqual(body, {
    ownerKey: "BUYER:G001:kim",
    clientRequestKey: KEY,
    url: "https://www.coupang.com/vp/products/123?itemId=9",
    title: "3M 방진마스크 8822 10매",
    contactName: "김세모",
    contactPhone: "010-1234-5678",
  });
  for (const key of Object.keys(body)) assert.ok(SEMO_CREATE_FIELDS.includes(key), `세모가 모르는 칸 ${key}`);
  for (const key of SEMO_REQUIRED_FIELDS) assert.equal(typeof body[key], "string", `${key} 가 빠졌다`);
  // 명의는 세션 값(첫 인자)만 — 브라우저가 보낸 ownerKey 는 버린다
  assert.equal(body.ownerKey, "BUYER:G001:kim");
  // 화면 칸 이름(link)이 아니라 세모 칸 이름(url)으로
  assert.equal("link" in body, false);
});

test("본문 — 선택 칸을 다 적으면 세모 칸 열 개가 다 실린다", () => {
  const parsed = parseItemRequest({
    ...FILLED,
    quantity: " 30개 ",
    memo: "검정 · 다음 주 화요일까지",
    organizationName: " 한국예시연구원 ",
    contactEmail: " kim@example.kr ",
    clientRequestKey: KEY,
  });
  assert.equal(parsed.ok, true);
  const body = semoItemRequestBody("BUYER:G001:kim", parsed.value);
  assert.deepEqual(Object.keys(body).sort(), [...SEMO_CREATE_FIELDS].sort());
  assert.equal(body.quantity, "30개");
  assert.equal(body.organizationName, "한국예시연구원");
  assert.equal(body.contactEmail, "kim@example.kr");
  assert.equal(JSON.parse(JSON.stringify(body)).memo, "검정 · 다음 주 화요일까지");
});

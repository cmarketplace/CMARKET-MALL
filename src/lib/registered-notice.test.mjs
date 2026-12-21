// 몰 홈 «요청하신 물품이 등록됐어요» 띠 — `node --test src/lib/registered-notice.test.mjs` (의존성 없음)
// 고르는 규칙(등록 완료·지금 파는 물품·14일·아직 안 삼)과 닫은 기록(사람마다·요청 id·새 등록은 다시 뜸).
import { test } from "node:test";
import assert from "node:assert/strict";

const {
  REGISTERED_NOTICE_DAYS,
  registeredToBuy,
  noticeToShow,
  dismissedStorageKey,
  readDismissed,
  withDismissed,
} = await import("./registered-notice.ts");

const NOW = Date.parse("2026-12-22T03:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const ago = days => new Date(NOW - days * DAY).toISOString();

const item = (id, name = `물품 ${id}`) => ({ id, name, price: 10_000, unit: "개", manufacturer: null, imageUrl: null });
const request = (id, over = {}) => ({
  id,
  requestNo: `RQ-${id}`,
  status: "REGISTERED",
  url: "https://shop.example.com/p/1",
  title: `요청 ${id}`,
  quantity: null,
  memo: null,
  replyNote: null,
  createdAt: ago(5),
  registeredAt: ago(2),
  item: item(`item-${id}`),
  ...over,
});
const order = (itemIds, over = {}) => ({ status: "PLACED", createdAt: ago(1), items: itemIds.map(itemId => ({ itemId })), ...over });

test("띠에 오르는 건 «등록 완료» 이고 지금도 파는 물품뿐", () => {
  const requests = [
    request("a"),
    request("b", { status: "RECEIVED", registeredAt: null, item: null }),
    request("c", { status: "IN_REVIEW", registeredAt: null, item: null }),
    request("d", { status: "REJECTED", registeredAt: null, item: null }),
    request("e", { status: "CANCELED", registeredAt: null, item: null }),
    request("f", { item: null }), // 등록됐지만 지금은 팔지 않음
    request("g", { registeredAt: null }), // 등록 시각이 없으면 14일을 셀 수 없다
  ];
  assert.deepEqual(registeredToBuy(requests, [], NOW).map(r => r.id), ["a"]);
});

test("14일 안에 등록된 것만 — 14일째부터는 안 뜬다", () => {
  assert.equal(REGISTERED_NOTICE_DAYS, 14);
  const requests = [
    request("fresh", { registeredAt: ago(0) }),
    request("day13", { registeredAt: ago(13.9) }),
    request("day14", { registeredAt: ago(14) }),
    request("old", { registeredAt: ago(30) }),
    request("clock", { registeredAt: new Date(NOW + 60_000).toISOString() }), // 세모 시계가 조금 앞섬
    request("broken", { registeredAt: "어제" }),
  ];
  assert.deepEqual(registeredToBuy(requests, [], NOW).map(r => r.id).sort(), ["clock", "day13", "fresh"]);
});

test("등록 뒤에 그 물품을 산 주문이 있으면 안 뜬다 — 취소한 주문·등록 전 주문·다른 물품은 산 것이 아니다", () => {
  const requests = [request("a"), request("b"), request("c"), request("d")];
  const orders = [
    order(["item-a"]), // 산 것
    order(["item-b"], { status: "CANCELED" }), // 취소 — 아직 안 산 것
    order(["item-c"], { createdAt: ago(3) }), // 등록(2일 전)보다 앞선 주문
    order(["item-x", "item-y"]),
  ];
  assert.deepEqual(registeredToBuy(requests, orders, NOW).map(r => r.id).sort(), ["b", "c", "d"]);
});

test("최근 등록 순", () => {
  const requests = [request("old", { registeredAt: ago(9) }), request("new", { registeredAt: ago(1) }), request("mid", { registeredAt: ago(4) })];
  assert.deepEqual(registeredToBuy(requests, [], NOW).map(r => r.id), ["new", "mid", "old"]);
});

test("닫은 요청은 빼고, 같은 물품은 한 번만 보인다", () => {
  const candidates = registeredToBuy(
    [request("a", { registeredAt: ago(1) }), request("a2", { registeredAt: ago(2), item: item("item-a") }), request("b", { registeredAt: ago(3) })],
    [],
    NOW,
  );
  assert.deepEqual(noticeToShow(candidates, []).map(r => r.id), ["a", "b"]);
  assert.deepEqual(noticeToShow(candidates, ["b"]).map(r => r.id), ["a"]);
  // 같은 물품의 먼저 것을 닫았어도 다른 요청이 남아 있으면 그 줄로 보인다
  assert.deepEqual(noticeToShow(candidates, ["a"]).map(r => r.id), ["a2", "b"]);
});

test("닫기 — 그때 띠에 있던 요청은 다시 안 뜨고, 새로 등록된 요청은 다시 뜬다", () => {
  const first = registeredToBuy([request("a"), request("b")], [], NOW);
  const stored = withDismissed(null, first);
  assert.deepEqual(readDismissed(stored).sort(), ["a", "b"]);
  assert.deepEqual(noticeToShow(first, readDismissed(stored)), []);

  // 다음 날 새 요청이 등록됨
  const later = registeredToBuy([request("c", { registeredAt: ago(0) }), request("a"), request("b")], [], NOW);
  assert.deepEqual(noticeToShow(later, readDismissed(stored)).map(r => r.id), ["c"]);

  // 그것도 닫으면 셋 다 닫힘 — 앞 기록에 더한다
  const stored2 = withDismissed(stored, later);
  assert.deepEqual(readDismissed(stored2).sort(), ["a", "b", "c"]);
  assert.deepEqual(noticeToShow(later, readDismissed(stored2)), []);
});

test("닫기 — 같은 물품으로 이어진 요청은 함께 닫힌다(줄에 안 보이던 것도)", () => {
  const candidates = registeredToBuy([request("a"), request("a2", { item: item("item-a") })], [], NOW);
  assert.equal(noticeToShow(candidates, []).length, 1);
  assert.deepEqual(noticeToShow(candidates, readDismissed(withDismissed(null, candidates))), []);
});

test("닫은 기록은 사람마다 따로 적는다", () => {
  assert.notEqual(dismissedStorageKey("BUYER:G001:kim"), dismissedStorageKey("SUPPLIER::acme"));
  assert.match(dismissedStorageKey("BUYER:G001:kim"), /^cpoint\.registeredNotice\.dismissed:/);
});

test("저장된 값이 깨졌거나 모양이 아니면 아무것도 안 닫은 것으로 본다", () => {
  assert.deepEqual(readDismissed(null), []);
  assert.deepEqual(readDismissed(""), []);
  assert.deepEqual(readDismissed("{깨짐"), []);
  assert.deepEqual(readDismissed('{"a":1}'), []);
  assert.deepEqual(readDismissed('["a", 3, null, "b"]'), ["a", "b"]);
  assert.deepEqual(readDismissed(withDismissed("{깨짐", [request("z")])), ["z"]);
});

test("닫은 기록은 200개까지만 — 오래된 것부터 버린다", () => {
  let stored = null;
  for (let i = 0; i < 250; i += 1) stored = withDismissed(stored, [request(`r${i}`)]);
  const ids = readDismissed(stored);
  assert.equal(ids.length, 200);
  assert.equal(ids[0], "r50");
  assert.equal(ids.at(-1), "r249");
});

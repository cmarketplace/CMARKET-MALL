// 대체 제안에 답하기(세모 #2250) — `npm test`. 세모로 보내는 요청·기업 주문의 업체 이름 가리기·키 없는 데모 스텁의 합계를 본다.
// 실제 세모에는 붙지 않는다(가짜 fetch). 스텁 원장 파일은 임시 폴더에 쓴다.
import { mkdtempSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});
process.chdir(mkdtempSync(path.join(tmpdir(), "unit-change-")));
process.env.SEMO_API_BASE = "https://semo.invalid/api/v1";
process.env.SEMO_API_KEY = "test-key";

const { semoAnswerChange, semoGetOrder, semoRequestPartCancel } = await import("./semo-orders.ts");
const { ensureDemoOrders, stubAnswerChange, stubRequestPartCancel } = await import("./order-parts-stub.ts");
const { canRequestCancel, isLivePart, isReplacedPart, partActionMessage, partListNote, partStatusText } = await import("./order-parts.ts");

const ME = "SUPPLIER::me";
const payload = (over = {}) => ({
  orderNo: "CPM1",
  status: "MATCHED",
  employeeNo: ME,
  customerType: "INSTITUTION",
  dealType: "SUPPLIER_DIRECT",
  route: "DIRECT",
  shipToName: "본관",
  shipToZip: "00000",
  shipToAddress: "주소",
  shipToTel: null,
  totalSupply: 10_000,
  totalVat: 1_000,
  totalPayable: 11_000,
  canceledAt: null,
  createdAt: "2026-12-22T00:00:00.000Z",
  items: [{ seq: 1, itemId: "i1", name: "장갑", spec: null, unit: "박스", quantity: 1, salePrice: 10_000 }],
  supplierParts: [
    {
      unitId: "u1",
      unitNo: 1,
      supplierOrderNo: "CPM1",
      supplierName: "원래업체",
      status: "PENDING",
      itemSeqs: [1],
      amount: 11_000,
      change: {
        changeId: "c 1",
        kind: "SUPPLIER",
        toSupplierName: "새업체",
        lines: [{ name: "장갑", spec: null, unit: "박스", quantity: 1, salePrice: 11_000 }],
        amountBefore: 11_000,
        amountAfter: 12_100,
        reason: "재고 없음",
        respondDueAt: null,
        proposedAt: "2026-12-22T01:00:00.000Z",
      },
    },
  ],
  ...over,
});

async function withSemo(order, work) {
  const seen = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), init });
    const data = init?.method === "POST" ? { order } : order;
    const body = JSON.stringify({ success: true, data });
    return new Response(body, { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    return { result: await work(), seen };
  } finally {
    globalThis.fetch = original;
  }
}

test("답은 그 제안 번호로만, 누구인지는 employeeNo 로 — 먼저 내 주문인지 본다", async () => {
  const { seen } = await withSemo(payload(), () => semoAnswerChange(ME, "CPM1", "c 1", "accept"));
  const post = seen.find(call => call.init?.method === "POST");
  assert.match(post.url, /\/orders\/CPM1\/changes\/c%201\/accept$/);
  assert.deepEqual(JSON.parse(post.init.body), { employeeNo: ME });

  const calls = [];
  await assert.rejects(
    withSemo(payload({ employeeNo: "SUPPLIER::other" }), async () => {
      const inner = globalThis.fetch;
      globalThis.fetch = (url, init) => (calls.push(init?.method ?? "GET"), inner(url, init));
      return semoAnswerChange(ME, "CPM1", "c 1", "accept");
    }),
    error => error.status === 404,
  );
  assert.equal(calls.includes("POST"), false);
});

test("기업(구매대행) 주문은 바뀔 업체 이름도 가린다", async () => {
  const institution = (await withSemo(payload(), () => semoGetOrder(ME, "CPM1"))).result;
  assert.equal(institution.supplierParts[0].change.toSupplierName, "새업체");
  const company = (await withSemo(payload({ customerType: "COMPANY", dealType: "CMARKET_AGENCY" }), () => semoGetOrder(ME, "CPM1"))).result;
  assert.equal(company.supplierParts[0].change.toSupplierName, null);
  assert.doesNotMatch(JSON.stringify(company), /새업체|원래업체/);
});

const balanced = order => {
  const live = order.supplierParts.filter(isLivePart);
  assert.equal(order.totalPayable, live.reduce((sum, part) => sum + part.amount, 0));
  assert.equal(order.totalSupply + order.totalVat + order.totalShipping, order.totalPayable);
};

test("데모 스텁 — 동의하면 제안 금액으로, 거절하면 그 몫만 빠지고, 두 번 답할 수 없다", () => {
  const key = "BUYER::stub-change";
  const no = "CPM202612220009";
  ensureDemoOrders(key);
  const accepted = stubAnswerChange(key, no, `demo-${no}-2-c1`, "accept");
  assert.deepEqual(accepted.supplierParts.map(part => part.status), ["ACCEPTED", "CANCELED", "PENDING", "ACCEPTED"]);
  assert.equal(accepted.supplierParts[3].supplierName, "서울MRO");
  assert.equal(accepted.supplierParts[3].amount, 100_900);
  assert.equal(accepted.supplierParts[1].replacedBy.unitId, accepted.supplierParts[3].unitId);
  assert.equal(accepted.supplierParts[3].replacedBy ?? null, null);
  balanced(accepted);
  assert.throws(() => stubAnswerChange(key, no, `demo-${no}-2-c1`, "accept"), error => error.code === "UNIT_CHANGE_NOT_OPEN");
  assert.throws(() => stubAnswerChange("BUYER::other", no, `demo-${no}-3-c1`, "reject"), error => error.status === 404);
  const rejected = stubAnswerChange(key, no, `demo-${no}-3-c1`, "reject");
  assert.equal(rejected.supplierParts[2].status, "CANCELED");
  assert.equal(rejected.status, "MATCHED");
  balanced(rejected);
});

test("다른 업체로 바뀐 옛 몫(세모 #2260) — 취소와 다르게 말하고, 칸이 없으면 지금처럼 취소, 기업에는 이름을 가린다", async () => {
  const base = payload().supplierParts[0];
  const part = over => ({ ...base, change: null, itemSeqs: [], amount: 0, status: "CANCELED", ...over });
  const replacedBy = { unitId: "u3", supplierOrderNo: "CPM1_3", supplierName: "새업체" };
  const read = async (over, order = {}) =>
    (await withSemo(payload({ ...order, supplierParts: [part(over)] }), () => semoGetOrder(ME, "CPM1"))).result;

  const moved = (await read({ replacedBy })).supplierParts[0];
  assert.deepEqual(moved.replacedBy, replacedBy);
  assert.equal(isReplacedPart(moved), true);
  assert.equal(partStatusText(moved), "다른 업체로 바뀜");
  assert.deepEqual(partListNote({ part: moved, shipments: null }), { text: "다른 업체로 바뀜", todo: false });

  for (const over of [{ replacedBy: null }, {}]) {
    const canceled = (await read(over)).supplierParts[0];
    assert.equal(isReplacedPart(canceled), false);
    assert.equal(partStatusText(canceled), "취소");
  }
  assert.equal((await read({ status: "ACCEPTED", replacedBy })).supplierParts[0].replacedBy, null);

  const company = await read({ replacedBy }, { customerType: "COMPANY", dealType: "CMARKET_AGENCY" });
  assert.equal(company.supplierParts[0].replacedBy.supplierName, null);
  assert.equal(company.supplierParts[0].replacedBy.supplierOrderNo, "CPM1_3");
  assert.doesNotMatch(JSON.stringify(company), /새업체|원래업체/);
});

test("취소 요청을 받을 수 있는 몫 — 출고 전·계약 전만, 세모가 칸을 싣지 않으면 단추 없음(세모 #2253)", () => {
  const safe = { status: "CONTRACTED", route: "SAFE" };
  const open = { status: "ACCEPTED", shippedAt: null, deliveredAt: null, contract: null, cancelRequest: null };
  assert.equal(canRequestCancel(safe, open), true);
  assert.equal(canRequestCancel(safe, { ...open, cancelRequest: { status: "REFUSED" } }), true);
  assert.equal(canRequestCancel(safe, { ...open, cancelRequest: undefined }), false);
  assert.equal(canRequestCancel(safe, { ...open, cancelRequest: { status: "REQUESTED" } }), false);
  assert.equal(canRequestCancel(safe, { ...open, shippedAt: "2026-12-22T00:00:00Z" }), false);
  assert.equal(canRequestCancel(safe, { ...open, status: "CANCELED" }), false);
  assert.equal(canRequestCancel(safe, { ...open, declineRequest: {} }), false);
  assert.equal(canRequestCancel(safe, { ...open, change: {} }), false);
  assert.equal(canRequestCancel({ ...safe, status: "DELIVERED" }, open), false);
  assert.equal(canRequestCancel({ ...safe, route: "DIRECT" }, { ...open, contract: { id: "c" } }), false);
  assert.equal(canRequestCancel({ ...safe, route: "DIRECT" }, open), true);
  assert.match(partActionMessage("cancel-request", 409, "UNIT_CHANGE_SHIPPED"), /반품/);
  assert.match(partActionMessage("cancel-request", 409, "UNIT_CHANGE_REQUEST_EXISTS"), /이미 취소를 요청/);
  assert.match(partActionMessage("cancel-request", 502, null), /확인하지 못했어요/);
});

test("취소 요청 — 사유와 employeeNo 만 보내고, 두 번 내면 409, 요청만으로 금액은 그대로", async () => {
  const { seen } = await withSemo(payload(), () => semoRequestPartCancel(ME, "CPM1", "u1", "필요 없어요"));
  const post = seen.find(call => call.init?.method === "POST");
  assert.match(post.url, /\/orders\/CPM1\/units\/u1\/cancel-request$/);
  assert.deepEqual(JSON.parse(post.init.body), { employeeNo: ME, reason: "필요 없어요" });

  const key = "BUYER::stub-cancel";
  ensureDemoOrders(key);
  const no = "CPM202612180001";
  const asked = stubRequestPartCancel(key, no, `demo-${no}-2`, "필요 없어요");
  assert.equal(asked.supplierParts[1].cancelRequest.status, "REQUESTED");
  assert.equal(asked.supplierParts[1].status, "PENDING");
  balanced(asked);
  assert.throws(() => stubRequestPartCancel(key, no, `demo-${no}-2`, "또"), error => error.code === "UNIT_CHANGE_REQUEST_EXISTS");
  assert.throws(() => stubRequestPartCancel(key, no, `demo-${no}-1`, "보낸 몫"), error => error.status === 409);
});

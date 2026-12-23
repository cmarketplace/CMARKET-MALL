// 주문을 업체마다(세모 data-47) — `npm test` (node --test, 의존성 없음).
// 몫 묶기(itemSeqs·송장 unitId)·구매확정 단추·대금 단계 글자·«거래 완료»·계약 링크·옛 세모(몫 없음) 대체 화면을 본다.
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
  asListRow,
  canConfirmPart,
  changeDelta,
  confirmView,
  contractUrl,
  courierLabel,
  declineDueDay,
  directPurchasePaid,
  groupSupplierParts,
  hasSupplierParts,
  isChangePending,
  isDeclinePending,
  isLivePart,
  orderDisplay,
  partActionMessage,
  partListNote,
  partStage,
  partStatusLabel,
  partStatusText,
  partSupplierLabel,
  paymentAmount,
  paymentView,
  refundLabel,
  routeMissingCode,
  withoutAccounts,
} = await import("./order-parts.ts");
const { paymentRule, paymentSentRequest, paymentUndoRequest, semoOrderPath } = await import("./part-payment.ts");
const { demoOrdersFor } = await import("./demo-orders.ts");

/* ── 시험 재료 ──────────────────────────────────────────────────────── */

const item = (seq, name = `품목${seq}`) => ({
  seq,
  itemId: `i${seq}`,
  name,
  spec: null,
  unit: "개",
  quantity: 1,
  unitPrice: 1000,
  offerId: null,
  supplierName: null,
});

const part = (unitNo, over = {}) => ({
  unitId: `u${unitNo}`,
  unitNo,
  supplierOrderNo: `CPM1_${unitNo}`,
  supplierName: `업체${unitNo}`,
  status: "ACCEPTED",
  itemSeqs: [],
  amount: 11_000,
  deliveredAt: null,
  confirmedAt: null,
  contract: null,
  payment: null,
  ...over,
});

const shipment = (id, unitId, over = {}) => ({
  id,
  unitId,
  courierCode: "CJ",
  courierName: "CJ대한통운",
  trackingNo: `T${id}`,
  status: "SHIPPED",
  shippedAt: "2026-12-20T00:00:00.000Z",
  deliveredAt: null,
  ...over,
});

const order = (over = {}) => ({
  orderNo: "CPM1",
  status: "SHIPPING",
  memberId: "BUYER::gov1",
  customerType: "INSTITUTION",
  dealType: "SUPPLIER_DIRECT",
  route: "DIRECT",
  paymentMethod: "TAX_INVOICE",
  quoteNo: null,
  shipToName: "본관",
  shipToZip: "00000",
  shipToAddress: "주소",
  shipToTel: null,
  totalSupply: 0,
  totalShipping: 0,
  totalVat: 0,
  totalPayable: 0,
  supplierCount: 2,
  canceledAt: null,
  createdAt: "2026-12-18T00:00:00.000Z",
  items: [item(1), item(2), item(3)],
  ...over,
});

const pay = (state, over = {}) => ({ state, sentAt: null, payerName: null, receivedAt: null, ...over });

/* ── 묶기 ───────────────────────────────────────────────────────────── */

test("몫마다 itemSeqs 의 품목을 모은다 — 어느 몫에도 없는 품목은 따로 남겨 사라지지 않게", () => {
  const view = groupSupplierParts(
    order({
      items: [item(1), item(2), item(3), item(4)],
      supplierParts: [part(1, { itemSeqs: [1, 3] }), part(2, { itemSeqs: [2, 99] })],
    }),
  );
  assert.deepEqual(view.parts.map(g => g.items.map(i => i.seq)), [[1, 3], [2]]);
  assert.deepEqual(view.unassignedItems.map(i => i.seq), [4]);
});

test("송장은 unitId 로 몫에 붙는다 — 한 몫에 여러 줄, 무른 송장은 빼고, 모르는 unitId 는 따로", () => {
  const view = groupSupplierParts(
    order({
      supplierParts: [part(1, { itemSeqs: [1] }), part(2, { itemSeqs: [2, 3] })],
      shipments: [
        shipment("a", "u1"),
        shipment("b", "u2"),
        shipment("c", "u1", { courierName: "한진택배" }),
        shipment("d", "u1", { status: "CANCELED" }),
        shipment("e", "u-unknown"),
        shipment("f", null),
      ],
    }),
  );
  assert.deepEqual(view.parts[0].shipments.map(s => s.id), ["a", "c"]);
  assert.deepEqual(view.parts[1].shipments.map(s => s.id), ["b"]);
  // 몫이 둘 이상이면 unitId 없는 송장은 어느 몫인지 모른다
  assert.deepEqual(view.unassignedShipments.map(s => s.id), ["e", "f"]);
});

test("unitId 없는 송장 — 몫이 하나뿐인 주문은 그 몫의 것", () => {
  const view = groupSupplierParts(
    order({
      supplierParts: [part(1, { supplierOrderNo: "CPM1", itemSeqs: [1, 2, 3] })],
      shipments: [shipment("a", null), shipment("b", "u1")],
    }),
  );
  assert.deepEqual(view.parts[0].shipments.map(s => s.id), ["a", "b"]);
  assert.deepEqual(view.unassignedShipments, []);
});

test("송장이 없는 응답(목록)은 «모름»(null) — «출고 전» 이라고 말하지 않는다", () => {
  const listView = groupSupplierParts(order({ supplierParts: [part(1, { itemSeqs: [1] })] }));
  assert.equal(listView.parts[0].shipments, null);
  assert.equal(partStage(listView.parts[0]), "업체 수락");

  const detail = groupSupplierParts(order({ supplierParts: [part(1, { itemSeqs: [1] })], shipments: [] }));
  assert.deepEqual(detail.parts[0].shipments, []);
  assert.equal(partStage(detail.parts[0]), "출고 준비 중");
});

test("거절된 몫은 declinedParts 의 사유·환불·품목을 같은 업체 주문번호로 붙인다", () => {
  const declined = {
    supplierOrderNo: "CPM1_2",
    reason: "재고 없음",
    declinedAt: "2026-12-18T05:00:00.000Z",
    amount: 92_400,
    refundStatus: "NOT_CHARGED",
    items: [{ name: "장갑", spec: null, unit: "박스", quantity: 10 }],
  };
  const stray = { ...declined, supplierOrderNo: "CPM1_9" };
  const view = groupSupplierParts(
    order({
      supplierParts: [part(1, { itemSeqs: [1] }), part(2, { status: "DECLINED", itemSeqs: [7] })],
      declinedParts: [declined, stray],
    }),
  );
  assert.equal(view.parts[0].declined, null);
  assert.equal(view.parts[1].declined.reason, "재고 없음");
  assert.deepEqual(view.parts[1].items, []); // 거절된 품목은 items 에 이미 없다
  assert.deepEqual(view.parts[1].declinedItems.map(i => i.name), ["장갑"]);
  assert.deepEqual(view.unmatchedDeclined.map(d => d.supplierOrderNo), ["CPM1_9"]);
  assert.equal(refundLabel("NOT_CHARGED"), "받은 돈이 없어 돌려드릴 것도 없어요");
  assert.equal(refundLabel("REFUNDED"), "돌려드렸어요");
  assert.equal(refundLabel("NEW_STATE"), "NEW_STATE");
});

test("몫 상태 글자 — 대기·수락·거절·취소, 모르는 값은 원문", () => {
  assert.deepEqual(["PENDING", "ACCEPTED", "DECLINED", "CANCELED", "ON_HOLD"].map(partStatusLabel), [
    "대기",
    "수락",
    "거절",
    "취소",
    "ON_HOLD",
  ]);
});

test("기업 주문은 업체 이름이 비어 오고 «씨마켓 구매대행» 으로 말한다", () => {
  const company = { customerType: "COMPANY", dealType: "CMARKET_AGENCY" };
  assert.equal(partSupplierLabel(company, { supplierName: null }), "씨마켓 구매대행");
  assert.equal(partSupplierLabel({ customerType: "INSTITUTION", dealType: "SUPPLIER_DIRECT" }, { supplierName: "시험상사" }), "시험상사");
  assert.equal(partSupplierLabel({ customerType: "INSTITUTION", dealType: null }, { supplierName: null }), "공급사");
});

test("택배사 이름 — 없으면 코드, 직접 배송은 «업체 직접 배송»", () => {
  assert.equal(courierLabel({ courierName: "롯데택배", courierCode: "LOTTE" }), "롯데택배");
  assert.equal(courierLabel({ courierName: null, courierCode: "DIRECT" }), "업체 직접 배송");
  assert.equal(courierLabel({ courierName: null, courierCode: "KGB" }), "KGB");
});

/* ── 구매확정 단추 ──────────────────────────────────────────────────── */

test("구매확정은 수락 + 도착(deliveredAt) + 아직 확정 전일 때만 누를 수 있다", () => {
  const delivered = "2026-12-20T00:00:00.000Z";
  assert.equal(canConfirmPart({ status: "ACCEPTED", deliveredAt: delivered, confirmedAt: null }), true);
  assert.equal(canConfirmPart({ status: "ACCEPTED", deliveredAt: null, confirmedAt: null }), false);
  assert.equal(canConfirmPart({ status: "ACCEPTED", deliveredAt: delivered, confirmedAt: delivered }), false);
  assert.equal(canConfirmPart({ status: "PENDING", deliveredAt: delivered, confirmedAt: null }), false);
  assert.equal(canConfirmPart({ status: "DECLINED", deliveredAt: delivered, confirmedAt: null }), false);
  assert.equal(canConfirmPart({ status: "ACCEPTED", deliveredAt: delivered, confirmedAt: null }, "CANCELED"), false);
});

test("확정 판단은 confirmed 로 — 확정 시각이 없어도 확정이면 단추 없음, 칸이 없는 옛 응답만 시각으로", () => {
  const delivered = "2026-12-20T00:00:00.000Z";
  // 시각이 남지 않은 옛 주문: confirmed true · confirmedAt null → 확정(날짜 없이)
  assert.equal(canConfirmPart({ status: "ACCEPTED", deliveredAt: delivered, confirmed: true, confirmedAt: null }), false);
  assert.deepEqual(confirmView({ status: "ACCEPTED", deliveredAt: delivered, confirmed: true, confirmedAt: null }), {
    kind: "done",
    date: null,
  });
  // confirmed 가 이긴다 — false 면 시각이 실려 있어도 아직 확정 전
  assert.equal(canConfirmPart({ status: "ACCEPTED", deliveredAt: delivered, confirmed: false, confirmedAt: delivered }), true);
  // confirmed 칸이 없는 응답은 confirmedAt 으로 본다
  assert.equal(canConfirmPart({ status: "ACCEPTED", deliveredAt: delivered, confirmedAt: delivered }), false);
  assert.equal(partStage({ part: part(1, { deliveredAt: delivered, confirmed: true }), shipments: [] }), "구매확정");
});

test("구매확정 칸 — 단추(열림·잠김) / 확정일 / 없음", () => {
  assert.deepEqual(confirmView({ status: "PENDING", deliveredAt: null, confirmedAt: null }), { kind: "none" });
  assert.deepEqual(confirmView({ status: "DECLINED", deliveredAt: null, confirmedAt: null }), { kind: "none" });
  const locked = confirmView({ status: "ACCEPTED", deliveredAt: null, confirmedAt: null });
  assert.equal(locked.kind, "button");
  assert.equal(locked.enabled, false);
  const open = confirmView({ status: "ACCEPTED", deliveredAt: "2026-12-20T00:00:00.000Z", confirmedAt: null });
  assert.equal(open.enabled, true);
  // 단추 옆 두 줄(대표 12-21) — 잠긴 단추는 그 앞에 까닭 한 줄
  assert.deepEqual(open.notes, ["배송완료 후 7일 뒤 자동 구매확정됩니다", "덜 받았거나 문제가 있으면 누르지 말고 문의해 주세요"]);
  assert.deepEqual(locked.notes.slice(1), open.notes);
  assert.equal(locked.notes[0], "물건이 도착하면 누를 수 있어요");
  // 확정일은 KST 날짜 — 12-20 15:30Z 는 한국 12-21
  assert.deepEqual(confirmView({ status: "ACCEPTED", deliveredAt: "x", confirmedAt: "2026-12-20T15:30:00.000Z" }), {
    kind: "done",
    date: "2026.12.21",
  });
});

/* ── 대금 단계 ──────────────────────────────────────────────────────── */

test("대금 단계 → 글자·단추 — payment.state 만 본다", () => {
  const notDue = paymentView(pay("NOT_DUE"));
  assert.equal(notDue.title, "구매확정 뒤에 보내 주세요");
  assert.equal(notDue.canSend || notDue.canUndo || notDue.showAccount, false);

  const due = paymentView(pay("DUE", { account: { bankName: "기업은행", accountNumber: "1", holder: "시험상사" } }));
  assert.equal(due.title, "보낼 차례");
  assert.equal(due.canSend, true);
  assert.equal(due.canUndo, false);
  assert.equal(due.showAccount, true);
  assert.equal(due.accountMissing, false);

  const sent = paymentView(pay("SENT", { sentAt: "2026-12-21T01:00:00.000Z", payerName: "재무팀" }));
  assert.equal(sent.title, "보냈다고 알렸어요 (2026.12.21)");
  assert.match(sent.detail, /재무팀/);
  assert.equal(sent.canUndo, true);
  assert.equal(sent.canSend, false);

  const received = paymentView(pay("RECEIVED", { sentAt: "2026-12-21T01:00:00.000Z", receivedAt: "2026-12-22T01:00:00.000Z" }));
  assert.equal(received.title, "업체가 입금을 확인했어요");
  assert.equal(received.canUndo, false); // 업체가 확인한 뒤에는 되돌리지 못한다

  // 날짜로 따로 판단하지 않는다 — 받은 날이 실려 있어도 상태가 SENT 면 SENT
  const sentWithDate = paymentView(pay("SENT", { receivedAt: "2026-12-22T01:00:00.000Z" }));
  assert.equal(sentWithDate.canUndo, true);
  assert.equal(sentWithDate.title, "보냈다고 알렸어요");
});

test("계좌: null = 업체 미등록(지어내지 않는다) · undefined = 목록이라 모름", () => {
  assert.equal(paymentView(pay("DUE", { account: null })).accountMissing, true);
  assert.equal(paymentView(pay("DUE")).accountMissing, false);
  // 계좌가 없어도 «보낼 차례» 이고 «보냈어요» 는 누를 수 있다(계산서의 계좌로 보냈을 수 있다)
  assert.equal(paymentView(pay("DUE", { account: null })).canSend, true);
});

test("보낼 금액은 payment.amount(반품 뺀 값) — 칸이 없는 옛 응답만 몫 금액", () => {
  assert.equal(paymentAmount(part(1, { amount: 154_000, payment: pay("DUE", { amount: 138_600 }) })), 138_600);
  assert.equal(paymentAmount(part(1, { amount: 154_000, payment: pay("DUE") })), 154_000);
  assert.equal(paymentAmount(part(1, { amount: 154_000, payment: null })), 154_000);
});

test("다시 «보냈어요» 는 처음 값 그대로 — 이름을 고치려면 되돌린 뒤 다시(글자가 그렇게 말한다)", () => {
  const sent = paymentView(pay("SENT", { payerName: "재무팀" }));
  assert.equal(sent.canSend, false); // SENT 에서는 이름 칸·«보냈어요» 가 없다(고쳐 쓰기 없음)
  assert.match(sent.detail, /되돌린 뒤 다시/);
});

test("목록 모양 — 송장과 계좌를 뺀다(세모 목록의 계좌 null 을 «업체 미등록» 으로 읽지 않게)", () => {
  const detail = order({
    supplierParts: [part(1, { itemSeqs: [1], payment: pay("DUE", { account: null }) })],
    shipments: [shipment("a", "u1")],
  });
  const row = asListRow(detail);
  assert.equal("shipments" in row, false);
  assert.equal("account" in row.supplierParts[0].payment, false);
  assert.equal(paymentView(row.supplierParts[0].payment).accountMissing, false);
  // 원본은 그대로(상세 화면이 쓴다)
  assert.equal(detail.supplierParts[0].payment.account, null);
  const old = order();
  assert.equal(asListRow(old), old);
});

test("모르는 대금 단계는 원문 그대로, 단추 없음", () => {
  const unknown = paymentView(pay("REFUNDING"));
  assert.equal(unknown.title, "REFUNDING");
  assert.equal(unknown.canSend || unknown.canUndo || unknown.showAccount, false);
});

test("목록 한 줄 — 할 일(보낼 차례·구매확정 차례)을 먼저 말한다", () => {
  const delivered = "2026-12-20T00:00:00.000Z";
  assert.deepEqual(partListNote({ part: part(1, { payment: pay("DUE") }), shipments: null }), { text: "대금 보낼 차례", todo: true });
  assert.deepEqual(partListNote({ part: part(1, { deliveredAt: delivered, payment: pay("NOT_DUE") }), shipments: null }), {
    text: "도착 · 구매확정 차례",
    todo: true,
  });
  assert.deepEqual(partListNote({ part: part(1, { payment: pay("SENT") }), shipments: null }), { text: "업체 입금 확인 대기", todo: false });
  assert.deepEqual(partListNote({ part: part(1, { status: "DECLINED", payment: pay("NOT_DUE") }), shipments: null }), {
    text: "거절됨",
    todo: false,
  });
  assert.deepEqual(partListNote({ part: part(1, { status: "PENDING" }), shipments: null }), { text: "업체 수락 대기", todo: false });
});

/* ── «거래 완료» ────────────────────────────────────────────────────── */

test("직접 구매는 살아 있는 몫 모두 RECEIVED 일 때만 «거래 완료» — 거절된 몫은 세지 않는다", () => {
  const paid = order({
    status: "SETTLED",
    supplierParts: [
      part(1, { payment: pay("RECEIVED") }),
      part(2, { payment: pay("RECEIVED") }),
      part(3, { status: "DECLINED", payment: pay("NOT_DUE") }),
    ],
  });
  assert.equal(directPurchasePaid(paid), true);
  assert.equal(orderDisplay(paid).label, "거래 완료");
  assert.equal(orderDisplay(paid).tone, "done");

  const half = order({
    status: "SETTLED",
    supplierParts: [part(1, { payment: pay("RECEIVED") }), part(2, { payment: pay("SENT") })],
  });
  assert.equal(orderDisplay(half).label, "계산서·대금 남음");
  assert.equal(orderDisplay(half).tone, "todo");

  // 세모가 INSPECTED 로 둬도 같은 규칙
  const inspected = order({ status: "INSPECTED", supplierParts: [part(1, { payment: pay("DUE") })] });
  assert.equal(orderDisplay(inspected).label, "계산서·대금 남음");

  // 전부 반품돼 대금이 없는(null) 몫은 기다리지 않는다
  const returned = order({
    status: "SETTLED",
    supplierParts: [part(1, { payment: pay("RECEIVED") }), part(2, { payment: null })],
  });
  assert.equal(orderDisplay(returned).label, "거래 완료");
  assert.equal(directPurchasePaid(order({ status: "SETTLED", supplierParts: [part(1, { payment: null })] })), false);

  // 살아 있는 몫이 없으면 «거래 완료» 가 아니다
  assert.equal(directPurchasePaid(order({ status: "SETTLED", supplierParts: [part(1, { status: "DECLINED", payment: pay("RECEIVED") })] })), false);
});

test("기업·안전결제 주문은 지금 글자 그대로 — SETTLED 는 «거래 완료»", () => {
  const company = order({
    status: "SETTLED",
    customerType: "COMPANY",
    dealType: "CMARKET_AGENCY",
    route: "SAFE",
    paymentMethod: "POINT",
    supplierParts: [part(1, { supplierName: null })],
  });
  assert.equal(orderDisplay(company).label, "거래 완료");
  const safe = order({ status: "SETTLED", route: "SAFE", paymentMethod: "TAX_INVOICE" });
  assert.equal(orderDisplay(safe).label, "거래 완료");
  assert.equal(orderDisplay(order({ status: "INSPECTED", route: "SAFE" })).label, "구매확정");
});

test("도착한 주문 — 몫이 있으면 업체마다 «구매확정» 을 누르라고(7일 자동 확정 안내는 남긴다)", () => {
  const withParts = orderDisplay(order({ status: "DELIVERED", supplierParts: [part(1)] }));
  assert.equal(withParts.label, "배송완료");
  assert.match(withParts.hint, /구매확정/);
  assert.match(withParts.hint, /7일/);
  const old = orderDisplay(order({ status: "DELIVERED" }));
  assert.equal(old.hint, "모두 도착했습니다. 물건을 확인해 주세요. 7일이 지나면 자동으로 구매확정됩니다.");
});

test("취소된 주문은 «취소됨»", () => {
  assert.deepEqual(orderDisplay(order({ status: "CANCELED", supplierParts: [part(1)] })), {
    label: "취소됨",
    hint: undefined,
    tone: "canceled",
  });
});

/* ── 옛 세모(몫 없음) ───────────────────────────────────────────────── */

test("몫이 없으면(옛 세모) 묶지 않는다 — 오늘의 한 주문 화면", () => {
  for (const supplierParts of [undefined, null, []]) {
    const old = order({ supplierParts });
    assert.equal(hasSupplierParts(old), false);
    assert.equal(groupSupplierParts(old), null);
  }
  // 직접 구매 SETTLED 인데 대금을 모른다 — «거래 완료» 라고 하지 않고 «구매확정»
  const directOld = order({ status: "SETTLED" });
  assert.equal(directPurchasePaid(directOld), false);
  assert.equal(orderDisplay(directOld).label, "구매확정");
  // 그 밖의 상태는 예전 글자·안내 그대로
  assert.equal(orderDisplay(order({ status: "MATCHED" })).label, "공급사 수락 대기");
  assert.equal(orderDisplay(order({ status: "WEIRD" })).label, "WEIRD");
});

/* ── 계약 링크 ─────────────────────────────────────────────────────── */

test("계약 링크는 한 곳에서 — 견적요청번호·계약 id 를 인코딩해 씨마켓 «나의 계약 관리» 로", () => {
  assert.equal(
    contractUrl({ id: "c-1", contractNumber: "SEAA0001_1", quoteRequestNumber: "SEAA0001" }),
    "https://www.c-market.net/buyer/estimate/SEAA0001?contractId=c-1",
  );
  assert.equal(
    contractUrl({ id: "a b&c", contractNumber: "x", quoteRequestNumber: "Q/1?x" }),
    "https://www.c-market.net/buyer/estimate/Q%2F1%3Fx?contractId=a%20b%26c",
  );
  // 수락 직후 계약이 아직 없으면 아무것도 그리지 않는다
  assert.equal(contractUrl(null), null);
  assert.equal(contractUrl(undefined), null);
  assert.equal(contractUrl({ id: "", contractNumber: "x", quoteRequestNumber: "Q" }), null);
  assert.equal(contractUrl({ id: "c", contractNumber: "x", quoteRequestNumber: " " }), null);
});

/* ── 누르기 실패 문구 ───────────────────────────────────────────────── */

test("구매확정 오류 코드마다 다른 말 — 409 둘·404·422·503, 아직 배포 전(Not Found)", () => {
  assert.match(partActionMessage("confirm", 409, "CUSTOMER_CONFIRM_NOT_DELIVERED"), /도착/);
  assert.match(partActionMessage("confirm", 409, "CUSTOMER_CONFIRM_UNIT_NOT_OPEN"), /수락 전이거나/);
  assert.match(partActionMessage("confirm", 409, "CUSTOMER_CONFIRM_RETURN_OPEN"), /반품이 끝난 뒤 확정할 수 있어요/);
  assert.match(partActionMessage("confirm", 404, "CUSTOMER_CONFIRM_UNIT_NOT_FOUND"), /찾을 수 없어요/);
  assert.match(partActionMessage("confirm", 404, "CUSTOMER_CONFIRM_ORDER_NOT_FOUND"), /찾을 수 없어요/);
  assert.match(partActionMessage("confirm", 404, null), /찾을 수 없어요/); // 몰 서버의 소유 확인(남의 주문)
  assert.match(partActionMessage("confirm", 422, "CUSTOMER_CONFIRM_NOT_SUPPORTED"), /받지 않아요/);
  assert.match(partActionMessage("confirm", 503, "CUSTOMER_CONFIRM_UNAVAILABLE"), /잠시 뒤/);
  assert.match(partActionMessage("confirm", 502, null), /잠시 뒤/);
});

test("세모에 통로가 아직 없으면(404 «Cannot POST …») «아직 열리지 않았어요» — 세모의 진짜 404 와 가른다", () => {
  const missing = routeMissingCode(404, "Cannot POST /api/v1/external/storefronts/c-point/orders/X/units/u/confirm", "Not Found");
  assert.match(partActionMessage("confirm", 404, missing), /아직 열리지 않았어요/);
  // 세모 NotFoundException 도 코드가 «Not Found» — 문구가 다르면 «찾을 수 없어요»
  const real = routeMissingCode(404, "주문을 찾을 수 없습니다: X", "Not Found");
  assert.equal(real, "Not Found");
  assert.match(partActionMessage("payment-sent", 404, real), /찾을 수 없어요/);
  assert.equal(routeMissingCode(409, "Cannot POST /x", "CONFLICT_ERROR"), "CONFLICT_ERROR");
});

test("«보냈어요»·되돌리기 실패 — 상태 코드로", () => {
  assert.match(partActionMessage("payment-sent", 409, null), /구매확정 전이거나/);
  assert.match(partActionMessage("payment-undo", 409, null), /되돌릴 수 없어요/);
  assert.match(partActionMessage("payment-sent", 422, null), /직접 대금/);
  assert.match(partActionMessage("payment-sent", 400, null), /60자/);
  assert.match(partActionMessage("payment-undo", 401, null), /로그인/);
});

/* ── 업체 거절 · 확정 대기(세모 #2247, 대표 12-22) ────────────────────── */

test("거절 · 확정 대기 — PENDING + declineRequest 만, 살아 있는 몫으로 세고 손님 할 일로 말한다", () => {
  const request = { reason: "재고 없음", requestedAt: "2026-12-22T01:30:00.000Z", dueAt: "2026-12-23T15:00:00.000Z" };
  const waiting = part(2, { status: "PENDING", declineRequest: request });
  assert.equal(isDeclinePending(waiting), true);
  assert.equal(isLivePart(waiting), true);
  assert.equal(partStatusText(waiting), "거절 · 확정 대기");
  assert.equal(partStage({ part: waiting, shipments: [] }), "업체가 거절했어요 · 확정 대기");
  assert.deepEqual(partListNote({ part: waiting, shipments: null }), { text: "업체 거절 · 취소 확정 차례", todo: true });

  // 옛 세모(칸 없음)·거절 없음·이미 거절된 몫은 아니다
  for (const other of [part(1, { status: "PENDING" }), part(1, { status: "PENDING", declineRequest: null }), part(1, { status: "DECLINED", declineRequest: request })]) {
    assert.equal(isDeclinePending(other), false);
  }
  assert.equal(partStatusText(part(1, { status: "PENDING" })), "대기");

  const display = orderDisplay(order({ status: "MATCHED", supplierParts: [part(1), waiting] }));
  assert.equal(display.label, "업체 거절 확인");
  assert.equal(display.tone, "todo");
  assert.match(display.hint, /«취소 확정»/);
  // 주문이 이미 취소됐으면 취소가 먼저다
  assert.equal(orderDisplay(order({ status: "CANCELED", supplierParts: [waiting] })).tone, "canceled");
});

test("자동 확정 기한의 날 — 그날 밤 12시라 하루 앞 KST 날짜(판매자 센터와 같은 글자)", () => {
  // 12-22(화) 거절 → 기한 12-24 0시 KST = 23일(수) 밤 12시
  assert.equal(declineDueDay("2026-12-23T15:00:00.000Z"), "12월 23일(수)");
  // 12-24(목) 거절 → 성탄절·주말을 건너 28일(월) 밤 12시
  assert.equal(declineDueDay("2026-12-28T15:00:00.000Z"), "12월 28일(월)");
  assert.equal(declineDueDay(null), null);
  assert.equal(declineDueDay("not-a-date"), null);
});

test("«취소 확정» 실패 문구 — 업체가 회수했으면 그렇게 말하고, 구매확정 문구와 섞이지 않는다", () => {
  assert.match(partActionMessage("confirm-decline", 409, "CUSTOMER_DECLINE_NOT_REQUESTED"), /회수했거나 이미 취소된/);
  assert.match(partActionMessage("confirm-decline", 404, "CUSTOMER_CONFIRM_UNIT_NOT_FOUND"), /찾을 수 없어요/);
  assert.match(partActionMessage("confirm-decline", 409, null), /취소 확정을 할 수 없는/);
  assert.match(partActionMessage("confirm-decline", 500, null), /취소 확정을 하지 못했어요/);
  assert.match(partActionMessage("confirm-decline", 404, "MALL_ROUTE_NOT_FOUND"), /아직 열리지 않았어요/);
  assert.doesNotMatch(partActionMessage("confirm-decline", 409, null), /구매확정/);
  // 대금 코드는 «보냈어요» 에만
  assert.doesNotMatch(partActionMessage("confirm-decline", 409, "MALL_PAYMENT_NOT_CONFIRMED"), /«보냈어요»/);
});

/* ── 대체 제안(세모 #2250, 대표 12-22) ───────────────────────────────── */

const proposal = (over = {}) => ({
  changeId: "c1",
  kind: "SUPPLIER",
  toSupplierName: "업체9",
  lines: [{ name: "장갑", spec: null, unit: "박스", quantity: 10 }],
  amountBefore: 11_000,
  amountAfter: 12_100,
  reason: "재고 없음",
  respondDueAt: "2026-12-23T15:00:00.000Z",
  ...over,
});

test("변경 제안 — 살아 있는 몫만, 업체 거절과 함께 있으면 제안이 먼저다", () => {
  const request = { reason: "재고 없음", requestedAt: "2026-12-22T01:30:00.000Z", dueAt: null };
  const both = part(2, { status: "PENDING", declineRequest: request, change: proposal() });
  assert.equal(isChangePending(both), true);
  assert.equal(partStatusText(both), "변경 제안 · 답 대기");
  assert.deepEqual(partListNote({ part: both, shipments: null }), { text: "변경 제안 · 동의/거절 차례", todo: true });
  assert.equal(orderDisplay(order({ status: "MATCHED", supplierParts: [part(1), both] })).label, "변경 제안 확인");
  assert.equal(changeDelta(proposal()), 1_100);
  for (const other of [part(1), part(1, { change: null }), part(1, { status: "CANCELED", change: proposal() })]) {
    assert.equal(isChangePending(other), false);
  }
  assert.equal(orderDisplay(order({ status: "CANCELED", supplierParts: [both] })).tone, "canceled");
});

test("제안 답 실패 문구 — 끝난 제안·포인트 부족·시간 초과를 가른다", () => {
  assert.match(partActionMessage("change-accept", 409, "UNIT_CHANGE_NOT_OPEN"), /이미 처리됐거나 거두어진/);
  assert.match(partActionMessage("change-accept", 409, "UNIT_CHANGE_POINT_SHORTAGE"), /충전/);
  assert.match(partActionMessage("change-reject", 404, "UNIT_CHANGE_NOT_FOUND"), /찾을 수 없어요/);
  assert.match(partActionMessage("change-accept", 404, "MALL_ROUTE_NOT_FOUND"), /아직 열리지 않았어요/);
  // 세모에서는 끝났을 수 있다 — «못 했다» 고 단정하지 않는다
  assert.match(partActionMessage("change-accept", 502, null), /확인하지 못했어요/);
});

/* ── 데모 예시 주문 ─────────────────────────────────────────────────── */

test("데모 예시 주문은 계약 모양 그대로 — 합계 = 살아 있는 몫 금액 합, 품목·송장이 몫에 다 붙는다", () => {
  for (const [key, type] of [["BUYER::demo-buyer", "INSTITUTION"], ["SUPPLIER::demo-buyer-supplier", "COMPANY"]]) {
    for (const demo of demoOrdersFor(key, type)) {
      const live = demo.supplierParts.filter(p => p.status !== "DECLINED" && p.status !== "CANCELED");
      assert.equal(demo.totalPayable, live.reduce((sum, p) => sum + p.amount, 0), demo.orderNo);
      // 요약 세 줄(공급가액·부가세·배송비) 합 = 총액
      assert.equal(demo.totalSupply + demo.totalVat + demo.totalShipping, demo.totalPayable, demo.orderNo);
      const view = groupSupplierParts(demo);
      assert.deepEqual(view.unassignedItems, [], demo.orderNo);
      assert.deepEqual(view.unassignedShipments, [], demo.orderNo);
      // 업체가 하나면 업체 주문번호 = 주문번호, 여럿이면 «_순번»
      for (const p of demo.supplierParts) {
        assert.equal(p.supplierOrderNo, demo.supplierParts.length === 1 ? demo.orderNo : `${demo.orderNo}_${p.unitNo}`);
      }
      if (type === "COMPANY") {
        assert.ok(demo.supplierParts.every(p => p.supplierName === null && p.payment === null && p.contract === null));
      }
      // 대금 규칙: NOT_DUE →(구매확정)→ DUE → SENT → RECEIVED. 거절된 몫은 대금이 없다(null)
      for (const p of demo.supplierParts) {
        if (p.status === "DECLINED") assert.equal(p.payment, null, p.supplierOrderNo);
        else if (p.payment) assert.equal(p.payment.state === "NOT_DUE", !p.confirmed, p.supplierOrderNo);
      }
    }
  }
  // 발주기관 예시는 화면 단계를 모두 담는다
  const labels = demoOrdersFor("BUYER::demo-buyer", "INSTITUTION").map(o => orderDisplay(o).label);
  assert.deepEqual(labels, ["변경 제안 확인", "업체 거절 확인", "배송중", "배송완료", "계산서·대금 남음", "거래 완료"]);
});

/* ── 주문 일시(12-21 밤 고침) ─────────────────────────────────────────── */

test("주문 일시는 한국어 오전·오후 — 서버 ICU 와 상관없이(«AM 11:05» 가 나오지 않게)", async () => {
  const { formatKOrderedAt } = await import("./kdate.ts");
  assert.equal(formatKOrderedAt("2026-12-12T02:05:00.000Z"), "2026년 12월 12일 오전 11:05");
  assert.equal(formatKOrderedAt("2026-12-18T06:44:00.000Z", "medium"), "2026. 12. 18. 오후 3:44");
  // 자정·정오 — KST 0시는 «오전 12:00», 12시는 «오후 12:00», 날짜는 KST 로 넘어간다
  assert.equal(formatKOrderedAt("2026-12-20T15:00:00.000Z"), "2026년 12월 21일 오전 12:00");
  assert.equal(formatKOrderedAt("2026-12-21T03:00:00.000Z"), "2026년 12월 21일 오후 12:00");
  assert.equal(formatKOrderedAt("not-a-date"), "not-a-date");
});

/* ── «보냈어요» 주문자 확인·오류 코드(세모 #2236) ─────────────────────── */

test("세모 통로에 주문자 sub(employeeNo)를 싣는다 — 한 건 조회·보냈어요(본문)·되돌리기(조회값)", () => {
  const sub = "BUYER::gov 1";
  assert.equal(semoOrderPath("CPM 1", sub), "/orders/CPM%201?employeeNo=BUYER%3A%3Agov%201");
  const sent = paymentSentRequest("CPM1", "u-1", sub, "재무팀");
  assert.equal(sent.path, "/orders/CPM1/units/u-1/payment-sent");
  assert.deepEqual(JSON.parse(sent.init.body), { employeeNo: sub, payerName: "재무팀" });
  assert.equal(sent.init.method, "POST");
  // 이름이 비면 싣지 않는다
  assert.deepEqual(JSON.parse(paymentSentRequest("CPM1", "u-1", sub, null).init.body), { employeeNo: sub });
  const undo = paymentUndoRequest("CPM1", "u-1", sub);
  assert.equal(undo.path, "/orders/CPM1/units/u-1/payment-sent?employeeNo=BUYER%3A%3Agov%201");
  assert.equal(undo.init.method, "DELETE");
});

test("계좌는 employeeNo 를 실은 한 건 조회에서만 — 그 null 만 «업체 미등록», 목록·누르기 응답의 null 은 «모름»", () => {
  const registered = { bankName: "기업은행", accountNumber: "1", holder: null };
  const detail = order({
    supplierParts: [
      part(1, { payment: pay("DUE", { account: null }) }), // 보냈는데 null = 업체 미등록
      part(2, { payment: pay("DUE", { account: registered }) }),
      part(3, { payment: null }),
    ],
  });
  // employeeNo 를 실은 한 건 조회 그대로 — 미등록 안내는 첫 몫에만
  assert.deepEqual(detail.supplierParts.map(p => p.payment && paymentView(p.payment).accountMissing), [true, false, null]);
  // 목록·누르기 응답(employeeNo 없이 온 계좌) — 칸째 빼서 «모름», 미등록이라고 말하지 않는다
  const unknown = withoutAccounts(detail);
  assert.deepEqual(unknown.supplierParts.map(p => p.payment && "account" in p.payment), [false, false, null]);
  assert.equal(paymentView(unknown.supplierParts[0].payment).accountMissing, false);
  assert.equal(detail.supplierParts[1].payment.account, registered); // 원본은 그대로
  const old = order();
  assert.equal(withoutAccounts(old), old);
});

test("«보냈어요»·되돌리기 판정(스텁 = 세모 #2236) — 남의 주문 404, 단계마다 409 코드, 이미 한 것은 200", () => {
  const sub = "BUYER::gov1";
  const make = (payment, over = {}) => order({ memberId: sub, supplierParts: [part(1, { payment })], ...over });
  const code = r => (r.kind === "error" ? `${r.status} ${r.code}` : r.kind);

  assert.equal(code(paymentRule(make(pay("DUE")), "u1", null, "send")), "400 VALIDATION_ERROR");
  assert.equal(code(paymentRule(undefined, "u1", sub, "send")), "404 MALL_PAYMENT_ORDER_NOT_FOUND");
  assert.equal(code(paymentRule(make(pay("DUE")), "u1", "BUYER::someone", "send")), "404 MALL_PAYMENT_ORDER_NOT_FOUND");
  assert.equal(code(paymentRule(make(pay("DUE")), "u-none", sub, "send")), "404 MALL_PAYMENT_ORDER_NOT_FOUND");
  assert.equal(code(paymentRule(make(pay("NOT_DUE")), "u1", sub, "send")), "409 MALL_PAYMENT_NOT_CONFIRMED");
  assert.equal(code(paymentRule(make(null), "u1", sub, "send")), "409 MALL_PAYMENT_NOTHING_DUE");
  assert.equal(code(paymentRule(make(null, { route: "SAFE" }), "u1", sub, "send")), "409 MALL_PAYMENT_NOT_DIRECT");
  assert.equal(code(paymentRule(make(pay("DUE")), "u1", sub, "send")), "apply");
  // 이미 알렸거나 업체가 이미 확인했으면 그대로 200 — 돌려받은 주문의 단계로 화면이 바뀐다
  assert.equal(code(paymentRule(make(pay("SENT")), "u1", sub, "send")), "same");
  assert.equal(code(paymentRule(make(pay("RECEIVED")), "u1", sub, "send")), "same");
  assert.equal(code(paymentRule(make(pay("SENT")), "u1", sub, "undo")), "apply");
  assert.equal(code(paymentRule(make(pay("DUE")), "u1", sub, "undo")), "same");
  assert.equal(code(paymentRule(make(pay("RECEIVED")), "u1", sub, "undo")), "409 MALL_PAYMENT_ALREADY_RECEIVED");
});

test("«보냈어요» 오류 코드마다 다른 말", () => {
  assert.match(partActionMessage("payment-sent", 404, "MALL_PAYMENT_ORDER_NOT_FOUND"), /찾을 수 없어요/);
  assert.match(partActionMessage("payment-sent", 409, "MALL_PAYMENT_NOT_CONFIRMED"), /아직 구매확정 전이에요/);
  assert.match(partActionMessage("payment-sent", 409, "MALL_PAYMENT_NOTHING_DUE"), /보낼 대금이 없어요/);
  assert.match(partActionMessage("payment-sent", 409, "MALL_PAYMENT_NOT_DIRECT"), /바로 보내는 주문이 아니에요/);
  assert.match(partActionMessage("payment-undo", 409, "MALL_PAYMENT_ALREADY_RECEIVED"), /되돌릴 수 없어요/);
  // 구매확정 코드와 섞이지 않는다
  assert.doesNotMatch(partActionMessage("confirm", 409, "MALL_PAYMENT_NOT_CONFIRMED"), /«보냈어요»/);
});

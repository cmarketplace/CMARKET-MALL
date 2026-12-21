// 기업 포인트 충전 — 부족분 셈, 충전 키(409·503 은 같은 키), 세모로 가는 본문 모양. `npm test` (node --test, 의존성 없음).
//
// 세모는 부르지 않는다 — 세모 클라이언트 시험은 가짜 fetch 로 몰이 보내는 본문·받은 상태만 본다(주소도 가짜).
import { registerHooks } from "node:module";
import { mkdtempSync } from "node:fs";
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

// 스텁 원장은 불러올 때 작업 폴더 밑 var/ 를 정한다 — 시험이 저장소의 var/ 를 건드리지 않게 빈 임시 폴더에서 연다.
process.chdir(mkdtempSync(path.join(tmpdir(), "point-charge-test-")));

const {
  CHARGE_KEY_PATTERN,
  POINT_CHARGE_MAX,
  cardRegisterUrlFrom,
  chargeAmountFor,
  chargePlan,
  checkoutChargeLabel,
  checkoutChargeNote,
  dialogChargeLabel,
  minimumChargeNote,
  keepsChargeKey,
  newChargeKey,
  parsePointCharge,
  pointShortage,
  semoPointChargeBody,
  sendUntilKnown,
} = await import("./point-charge.ts");

/** 세모 `ChargeStorefrontPointsDto`(SEMO_MVP #2161 storefront-payment.dto.ts)의 칸 — 이 밖의 칸을 보내지 않는다. */
const DTO_FIELDS = ["amount", "cardId", "cardPassword", "chargeKey", "ownerKey", "payerMemberId"];

test("부족분 — 총 결제 금액(부가세·배송비 포함)에서 잔액을 뺀 만큼, 모자라지 않으면 0", () => {
  assert.equal(pointShortage(123_500, 80_000), 43_500);
  assert.equal(pointShortage(80_000, 80_000), 0);
  assert.equal(pointShortage(50_000, 80_000), 0);
  // 1P = 1원 — 원 단위 미만이 와도 올려서 모자라지 않게
  assert.equal(pointShortage(10_000.4, 0), 10_001);
});

test("충전 금액은 부족분 그대로 — 씨마켓 1회 한도(1,000원~1,000만 원) 안에서", () => {
  assert.equal(chargeAmountFor(43_500), 43_500);
  assert.equal(chargeAmountFor(pointShortage(123_500, 80_000)), 43_500);
  assert.equal(chargeAmountFor(1), 1_000);
  assert.equal(chargeAmountFor(0), 1_000);
  assert.equal(chargeAmountFor(999.2), 1_000);
  assert.equal(chargeAmountFor(25_000_000), POINT_CHARGE_MAX);
});

test("350P 모자라면 최소 충전 금액 1,000원으로 올리고, 결제 화면·충전 창이 그 금액과 사정을 말한다(대표 12-21)", () => {
  const plan = chargePlan(144_980, 144_630);
  assert.deepEqual(plan, { shortage: 350, amount: 1_000, raisedToMinimum: true, capped: false });
  assert.equal(checkoutChargeLabel(plan), "1,000원 충전하고 주문 확정");
  assert.equal(dialogChargeLabel(plan), "1,000원 충전하고 주문 완료");
  assert.equal(minimumChargeNote(plan), "모자란 포인트 350P · 최소 충전 금액 1,000원을 충전합니다");
  assert.match(checkoutChargeNote(plan), /모자란 포인트 350P · 최소 충전 금액 1,000원을 충전합니다\.$/);
  // 단추가 모자란 금액(350원)을 말하지 않는다
  assert.doesNotMatch(checkoutChargeLabel(plan), /350/);
});

test("모자란 만큼이 1,000원 이상이면 그대로 — 최소 금액 안내는 없다", () => {
  const plan = chargePlan(144_980, 105_000);
  assert.deepEqual(plan, { shortage: 39_980, amount: 39_980, raisedToMinimum: false, capped: false });
  assert.equal(checkoutChargeLabel(plan), "39,980원 충전하고 주문 확정");
  assert.equal(dialogChargeLabel(plan), "39,980원 충전하고 주문 완료");
  assert.equal(minimumChargeNote(plan), null);
  assert.equal(checkoutChargeNote(plan), "주문을 확정하면 모자란 39,980원을 저장 카드로 충전하는 창이 이 화면 위에 열립니다.");
  // 딱 1,000원 모자라면 올리지 않는다
  assert.equal(chargePlan(11_000, 10_000).raisedToMinimum, false);
  assert.equal(minimumChargeNote(chargePlan(10_999, 10_000)), "모자란 포인트 999P · 최소 충전 금액 1,000원을 충전합니다");
});

test("1회 한도(1,000만 원)를 넘게 모자라면 먼저 한도만큼 — 단추는 «먼저 충전»", () => {
  const plan = chargePlan(25_000_000, 0);
  assert.deepEqual(plan, { shortage: 25_000_000, amount: POINT_CHARGE_MAX, raisedToMinimum: false, capped: true });
  assert.equal(dialogChargeLabel(plan), "10,000,000원 먼저 충전");
  assert.equal(checkoutChargeLabel(plan), "10,000,000원 충전하고 주문 확정");
  assert.match(checkoutChargeNote(plan), /한 번에 10,000,000원까지/);
});

test("결과를 모르는 실패(409·5xx·연결 끊김)만 같은 키를 들고 있는다 — 새 키로 보내면 카드가 두 번 승인될 수 있다", () => {
  for (const status of [0, 409, 500, 502, 503, 504]) assert.equal(keepsChargeKey(status), true, String(status));
  for (const status of [400, 401, 402, 403, 404]) assert.equal(keepsChargeKey(status), false, String(status));
});

test("409·503 은 같은 요청(같은 충전 키)으로 저절로 다시 묻고, 답이 나오면 그 답을 쓴다", async () => {
  const sent = [];
  const answers = [409, 503, 200];
  const waits = [];
  const receipt = await sendUntilKnown(
    async () => {
      const status = answers[sent.length];
      sent.push({ chargeKey: "chg-test-0001", status });
      if (status !== 200) throw Object.assign(new Error("결과 모름"), { status });
      return { status: "CHARGED", amount: 43_500, balance: 123_500 };
    },
    { waitsMs: [10, 20], wait: async ms => void waits.push(ms) },
  );
  assert.equal(receipt.balance, 123_500);
  assert.deepEqual(sent.map(row => row.status), [409, 503, 200]);
  assert.equal(new Set(sent.map(row => row.chargeKey)).size, 1);
  assert.deepEqual(waits, [10, 20]);
});

test("기다림을 다 써도 모르면 마지막 상태로 던진다 — 부른 쪽이 그 키를 들고 있다(keepsChargeKey)", async () => {
  let calls = 0;
  await assert.rejects(
    sendUntilKnown(
      async () => {
        calls += 1;
        throw Object.assign(new Error("진행 중"), { status: 409 });
      },
      { waitsMs: [1, 1], wait: async () => {} },
    ),
    error => error.status === 409 && keepsChargeKey(error.status),
  );
  assert.equal(calls, 3);
});

test("확정된 거절(402 카드 거절)·연결 끊김은 저절로 다시 보내지 않는다", async () => {
  for (const status of [402, 400, 0, 504]) {
    let calls = 0;
    await assert.rejects(
      sendUntilKnown(
        async () => {
          calls += 1;
          throw Object.assign(new Error("거절"), { status });
        },
        { waitsMs: [1, 1], wait: async () => {} },
      ),
      error => error.status === status,
    );
    assert.equal(calls, 1, String(status));
  }
});

test("결제 화면의 충전 키 — 409·503 뒤에도 같은 키, 402 뒤에는 새 키, 충전 뒤에는 비운다", () => {
  // `PointChargeDialog` 와 같은 순서: 키가 없으면 만들고, 실패하면 keepsChargeKey 로 남길지 정하고, 성공하면 비운다.
  const holder = { current: null };
  const attempt = status => {
    holder.current ??= newChargeKey();
    const used = holder.current;
    if (status === 200) holder.current = null;
    else if (!keepsChargeKey(status)) holder.current = null;
    return used;
  };
  const first = attempt(409);
  assert.match(first, CHARGE_KEY_PATTERN);
  assert.equal(attempt(503), first);
  assert.equal(attempt(504), first);
  assert.equal(attempt(0), first);
  assert.equal(attempt(402), first); // 거절된 그 시도도 같은 키였다
  const afterDecline = attempt(200);
  assert.notEqual(afterDecline, first);
  assert.notEqual(attempt(200), afterDecline);
});

test("세모로 가는 본문은 ChargeStorefrontPointsDto 칸만 — 소유자는 세션, 직원만 payerMemberId", () => {
  const input = { chargeKey: "chg-mj3k2-0001", amount: 43_500, cardId: 12 };
  const supplier = semoPointChargeBody("SUPPLIER::acme", null, input);
  assert.deepEqual(supplier, { ownerKey: "SUPPLIER::acme", chargeKey: "chg-mj3k2-0001", amount: 43_500, cardId: 12 });

  const employee = semoPointChargeBody("EMPLOYEE:1000:e-77", "acme", { ...input, cardPassword: "123456" });
  assert.deepEqual(Object.keys(employee).sort(), DTO_FIELDS);
  assert.equal(employee.payerMemberId, "acme");

  // 본문에 다른 칸이 섞여 와도(남의 ownerKey 등) 세모로는 DTO 칸만 간다
  const parsed = parsePointCharge({ ...input, ownerKey: "SUPPLIER::other", memberId: "other" });
  const body = semoPointChargeBody("SUPPLIER::acme", null, parsed);
  assert.equal(body.ownerKey, "SUPPLIER::acme");
  for (const key of Object.keys(body)) assert.ok(DTO_FIELDS.includes(key), key);
});

test("충전 본문 — 세모 DTO 와 같은 검사로 미리 거른다", () => {
  const ok = { chargeKey: "chg-mj3k2-0001", amount: 45_000, cardId: 12 };
  assert.deepEqual(parsePointCharge(ok), ok);
  assert.deepEqual(parsePointCharge({ ...ok, cardPassword: " 123456 " }), { ...ok, cardPassword: "123456" });
  for (const bad of [
    null,
    { ...ok, chargeKey: "short" },
    { ...ok, chargeKey: "has space 0001" },
    { ...ok, chargeKey: "x".repeat(61) },
    { ...ok, amount: 999 },
    { ...ok, amount: 10_000_001 },
    { ...ok, amount: 1_000.5 },
    { ...ok, cardId: 0 },
    { ...ok, cardPassword: "12345" },
  ]) {
    assert.equal(typeof parsePointCharge(bad), "string", JSON.stringify(bad));
  }
});

test("충전 키 모양 — 몰이 만든 키는 세모 @Matches(/^[A-Za-z0-9_-]{8,60}$/) 를 지난다", () => {
  for (let i = 0; i < 20; i += 1) assert.match(newChargeKey(), CHARGE_KEY_PATTERN);
});

test("카드 등록 창은 로그인과 같은 씨마켓 호스트 — 주소가 없으면 null(안내를 보인다)", () => {
  assert.equal(
    cardRegisterUrlFrom("https://test.c-market.net/sso/authorize"),
    "https://test.c-market.net/supplier/cards/register-popup",
  );
  assert.equal(cardRegisterUrlFrom(""), null);
  assert.equal(cardRegisterUrlFrom("   "), null);
  assert.equal(cardRegisterUrlFrom(undefined), null);
  assert.equal(cardRegisterUrlFrom("not a url"), null);
});

test("세모 충전 클라이언트 — 파트너 키는 서버 헤더로만, 409·503·402 상태를 그대로 올린다", async () => {
  process.env.SEMO_API_BASE = "http://semo.invalid/api/v1";
  process.env.SEMO_API_KEY = "test-partner-key";
  delete process.env.STOREFRONT_SLUG;
  const { semoChargePoints } = await import("./semo-point-charges.ts");
  const calls = [];
  const replies = [
    { status: 409, body: { success: false, message: "같은 충전이 진행 중입니다." } },
    { status: 503, body: { success: false, message: "카드 충전 결과를 확인하지 못했습니다." } },
    { status: 402, body: { success: false, message: "결제가 거절됐어요" } },
    { status: 200, body: { success: true, data: { status: "DUPLICATE", amount: 43_500, balance: 123_500 } } },
  ];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const reply = replies[calls.length - 1];
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });
  };
  try {
    const input = { chargeKey: "chg-mj3k2-0001", amount: 43_500, cardId: 12 };
    for (const status of [409, 503, 402]) {
      await assert.rejects(semoChargePoints("SUPPLIER::acme", null, input), error => error.status === status);
    }
    assert.deepEqual(await semoChargePoints("SUPPLIER::acme", null, input), {
      status: "DUPLICATE",
      amount: 43_500,
      balance: 123_500,
    });
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.SEMO_API_BASE;
    delete process.env.SEMO_API_KEY;
  }
  assert.equal(calls.length, 4);
  for (const call of calls) {
    assert.equal(call.url, "http://semo.invalid/api/v1/external/storefronts/c-point/point-charges");
    assert.equal(call.init.method, "POST");
    assert.equal(call.init.headers["X-API-Key"], "test-partner-key");
    const body = JSON.parse(call.init.body);
    assert.deepEqual(body, { ownerKey: "SUPPLIER::acme", chargeKey: "chg-mj3k2-0001", amount: 43_500, cardId: 12 });
  }
});

// 배송지 확인 — 주문 API(shipToProblem)와 결제 화면(칸마다 문구)이 같은 규칙을 쓰는지. `npm test` (node --test, 의존성 없음).
import { test } from "node:test";
import assert from "node:assert/strict";

const { SHIP_TO_FIELDS, shipToFieldProblems, shipToProblem } = await import("./ship-to.ts");

const ok = { name: "세모연구소 구매팀 홍길동", zip: "06236", address: "서울 강남구 테헤란로 1, 4층", tel: "02-000-0000" };

test("바르게 채운 배송지는 화면·서버 모두 통과", () => {
  assert.deepEqual(shipToFieldProblems(ok, { requireTel: true }), {});
  assert.equal(shipToProblem(ok), null);
});

test("빈 배송지 — 화면은 네 칸 모두, 서버는 첫 칸(받는 곳)만 말한다", () => {
  const empty = { name: "", zip: "", address: "", tel: null };
  assert.deepEqual(Object.keys(shipToFieldProblems(empty, { requireTel: true })).sort(), ["address", "name", "tel", "zip"]);
  assert.match(shipToProblem(empty), /받는 곳/);
});

test("연락처 — 화면은 꼭 받고, 서버(세모 DTO 와 같이)는 선택 칸이다", () => {
  const noTel = { ...ok, tel: null };
  assert.match(shipToFieldProblems(noTel, { requireTel: true }).tel, /연락처를 적어/);
  assert.equal(shipToFieldProblems(noTel).tel, undefined);
  assert.equal(shipToProblem(noTel), null);
  assert.equal(shipToProblem({ ...ok, tel: "   " }), null);
});

test("연락처 형식은 화면·서버가 같다", () => {
  for (const tel of ["abc", "123", "010-1234-5678-9999-00"]) {
    assert.match(shipToFieldProblems({ ...ok, tel }, { requireTel: true }).tel, /연락처/, tel);
    assert.match(shipToProblem({ ...ok, tel }), /연락처/, tel);
  }
  for (const tel of ["010-1234-5678", "02 000 0000", "+82 10 1234 5678", "(02)000-0000"]) {
    assert.equal(shipToFieldProblems({ ...ok, tel }, { requireTel: true }).tel, undefined, tel);
  }
});

test("우편번호는 숫자 5자리", () => {
  for (const zip of ["", "0623", "062366", "06-23", "abcde"]) {
    assert.match(shipToFieldProblems({ ...ok, zip }).zip, /우편번호/, zip);
    assert.match(shipToProblem({ ...ok, zip }), /우편번호/, zip);
  }
  assert.equal(shipToFieldProblems({ ...ok, zip: " 06236 " }).zip, undefined);
});

test("받는 곳은 1~60자, 주소는 5~200자 — 앞뒤 빈칸은 세지 않는다", () => {
  assert.match(shipToProblem({ ...ok, name: "   " }), /받는 곳/);
  assert.match(shipToProblem({ ...ok, name: "가".repeat(61) }), /60자/);
  assert.equal(shipToProblem({ ...ok, name: "가".repeat(60) }), null);
  assert.match(shipToProblem({ ...ok, address: "서울  " }), /주소/);
  assert.match(shipToProblem({ ...ok, address: "가".repeat(201) }), /200자/);
  assert.equal(shipToProblem({ ...ok, address: "가".repeat(5) }), null);
});

test("서버는 받는 곳 → 우편번호 → 주소 → 연락처 차례로 첫 문제를 말한다", () => {
  assert.match(shipToProblem({ name: "", zip: "1", address: "", tel: "x" }), /받는 곳/);
  assert.match(shipToProblem({ ...ok, zip: "1", address: "", tel: "x" }), /우편번호/);
  assert.match(shipToProblem({ ...ok, address: "", tel: "x" }), /주소/);
  assert.match(shipToProblem({ ...ok, tel: "x" }), /연락처/);
});

test("화면의 칸 차례(초점을 줄 첫 칸) — 받는 곳 → 연락처 → 우편번호 → 주소", () => {
  assert.deepEqual([...SHIP_TO_FIELDS], ["name", "tel", "zip", "address"]);
  const problems = shipToFieldProblems({ ...ok, tel: null, address: "" }, { requireTel: true });
  assert.equal(SHIP_TO_FIELDS.find(field => problems[field]), "tel");
});

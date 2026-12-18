// 요청 폼 연락처 기본값 — `node --test src/lib/request-contact.test.mjs` (의존성 없음)
// 세션에 이미 있는 값만 채우고(전화번호는 지어내지 않음), 이 브라우저에서 적어 둔 값이 이긴다.
import { test } from "node:test";
import assert from "node:assert/strict";

const { contactFromSession, mergeContact, sessionFilledLabels } = await import("./request-contact.ts");

const EMPTY = { name: "", organization: "", tel: "", email: null };

test("회원 계정(발주기관·공급기업)의 name 은 상호 — 기관·회사명 칸으로", () => {
  for (const role of ["BUYER", "SUPPLIER"]) {
    assert.deepEqual(contactFromSession({ role, name: " 한국예시연구원 ", email: "buy@example.kr" }), {
      name: "",
      organization: "한국예시연구원",
      tel: "",
      email: "buy@example.kr",
    });
  }
});

test("직원 계정의 name 은 본인 이름 — 담당자 이름 칸으로, 기관은 비워 둔다", () => {
  assert.deepEqual(contactFromSession({ role: "EMPLOYEE", name: "김예시", email: "kim@example.kr" }), {
    name: "김예시",
    organization: "",
    tel: "",
    email: "kim@example.kr",
  });
});

test("세션이 없거나 역할을 모르면 아무것도 채우지 않는다", () => {
  assert.deepEqual(contactFromSession(null), EMPTY);
  assert.deepEqual(contactFromSession(undefined), EMPTY);
  assert.deepEqual(contactFromSession({ role: "ADMIN", name: "누구", email: "a@b.co" }), EMPTY);
  assert.deepEqual(contactFromSession({ name: "누구" }), EMPTY);
});

test("빈 값·이상한 이메일은 채우지 않고, 길이는 서버 검사와 같게 자른다", () => {
  assert.deepEqual(contactFromSession({ role: "BUYER", name: null, email: "not-an-email" }), EMPTY);
  const long = "가".repeat(100);
  assert.equal(contactFromSession({ role: "BUYER", name: long }).organization.length, 80);
  assert.equal(contactFromSession({ role: "EMPLOYEE", name: long }).name.length, 40);
});

test("이 브라우저에서 적어 둔 값이 먼저, 빈 칸만 계정 값으로", () => {
  const fromSession = { name: "", organization: "한국예시연구원", tel: "", email: "buy@example.kr" };
  assert.deepEqual(mergeContact(EMPTY, fromSession), fromSession);
  assert.deepEqual(
    mergeContact({ name: "박담당", organization: "예시연구원 총무팀", tel: "02-000-0000", email: null }, fromSession),
    { name: "박담당", organization: "예시연구원 총무팀", tel: "02-000-0000", email: "buy@example.kr" },
  );
});

test("계정 값과 같은 칸만 «계정 정보로 채운 칸» 이다", () => {
  const fromSession = { name: "", organization: "한국예시연구원", tel: "", email: "buy@example.kr" };
  assert.deepEqual(sessionFilledLabels(fromSession, fromSession), ["기관·회사명", "이메일"]);
  assert.deepEqual(sessionFilledLabels({ ...fromSession, organization: "고친 이름" }, fromSession), ["이메일"]);
  assert.deepEqual(sessionFilledLabels(EMPTY, EMPTY), []);
});

// 로그인 안내 화면 가독성(대표 12-22 «여기 페이지도 가독성 높여야 할듯») — 글씨·흐름이 다시 작아지거나 바뀌지 않게.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
const page = read("page.tsx");
const button = read("SignInButton.tsx");
const notice = read("LoginErrorNotice.tsx");

test("본문은 16px 이상 — 작은 글씨(text-xs·text-sm)를 쓰지 않는다(휴대폰도 같은 크기)", () => {
  for (const [name, src] of [["page.tsx", page], ["SignInButton.tsx", button], ["LoginErrorNotice.tsx", notice]]) {
    assert.doesNotMatch(src, /\btext-(xs|sm)\b/, name);
  }
  // 공용 연락처 줄(14px)도 이 화면에서는 16px 로 덮는다
  assert.match(notice, /\[&_p\]:text-base/);
  // 옅은 회색(text-muted, 4.6:1) 대신 진한 회색(text-muted-strong, 11.9:1)
  assert.doesNotMatch(page, /\btext-muted\b(?!-)/);
});

test("설명은 짧은 문장으로 나뉜다 — 회원만 이용 · 발주기관 · 기업 회원 · 씨마켓 아이디 그대로", () => {
  assert.match(page, /세모네모는 씨마켓 회원만 이용할 수 있습니다\./);
  assert.match(page, />발주기관</);
  assert.match(page, /공급사별 단가를 비교해 업체와 직접 계약합니다\./);
  assert.match(page, />기업 회원</);
  assert.match(page, /씨마켓 포인트로 결제합니다\./);
  assert.match(page, /씨마켓에서 쓰는 아이디 그대로 로그인합니다\. 이 몰에 따로 가입하지 않습니다\./);
});

test("로그인 흐름은 그대로 — 씨마켓 SSO 서버 액션 · next 주소 · 회원가입 새 창", () => {
  assert.match(page, /<form action=\{signInWithCmarket\}/);
  assert.match(page, /name="redirectTo" value=\{safeNextPath\(next\)\}/);
  assert.match(page, /label=\{error \? '다시 시도' : '씨마켓 계정으로 로그인'\}/);
  assert.match(page, /href=\{TENANT\.signupUrl\}\s+target="_blank"/);
  assert.match(button, /씨마켓으로 이동 중…/);
});

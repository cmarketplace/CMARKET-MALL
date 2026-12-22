// 로그인 세션 절대 8시간 — 대표 2026-12-22 «ㅇㅇ 세모네모도 8시간으로 해». 쓰는 중이어도 로그인 뒤 8시간이면 다시 로그인.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { SESSION_MAX_AGE_SECONDS, applyLoginAge } = await import("./session-age.ts");

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const LOGIN = Date.UTC(2026, 11, 22, 0, 0, 0);
const token = (extra = {}) => ({ memberId: "A00001", groupCode: 1, ...extra });

test("로그인 뒤 7시간 59분은 그대로 — loginAt 도 바뀌지 않는다", () => {
  const t = token({ loginAt: LOGIN });
  const out = applyLoginAge(t, { signedIn: false, now: LOGIN + 7 * HOUR + 59 * MIN });
  assert.deepEqual(out, t);
});

test("로그인 뒤 8시간 1분이면 null — 세션을 끝낸다", () => {
  assert.equal(applyLoginAge(token({ loginAt: LOGIN }), { signedIn: false, now: LOGIN + 8 * HOUR + MIN }), null);
});

test("loginAt 이 없는 옛 쿠키는 처음 본 시각을 로그인 시각으로 적는다 — 배포 직후 한꺼번에 튕기지 않는다", () => {
  const seen = LOGIN + 3 * HOUR;
  const out = applyLoginAge(token(), { signedIn: false, now: seen });
  assert.equal(out.loginAt, seen);
  assert.equal(out.memberId, "A00001");
  // 그 뒤로는 처음 본 시각부터 8시간
  assert.ok(applyLoginAge(out, { signedIn: false, now: seen + 8 * HOUR - MIN }));
  assert.equal(applyLoginAge(out, { signedIn: false, now: seen + 8 * HOUR + MIN }), null);
});

test("계속 쓰는 중이어도(10분마다 요청) 로그인 뒤 8시간에 끊긴다 — 쓸 때마다 늘어나지 않는다", () => {
  let t = applyLoginAge(token(), { signedIn: true, now: LOGIN });
  let endedAt = null;
  for (let now = LOGIN + 10 * MIN; now <= LOGIN + 9 * HOUR; now += 10 * MIN) {
    const next = applyLoginAge(t, { signedIn: false, now });
    if (next === null) { endedAt = now; break; }
    assert.equal(next.loginAt, LOGIN, "쓰는 동안 loginAt 이 밀리면 안 된다");
    t = next;
  }
  assert.equal(endedAt, LOGIN + 8 * HOUR + 10 * MIN);
});

test("다시 로그인하면 loginAt 을 새로 적는다", () => {
  const out = applyLoginAge(token({ loginAt: LOGIN }), { signedIn: true, now: LOGIN + 9 * HOUR });
  assert.equal(out.loginAt, LOGIN + 9 * HOUR);
});

test("auth.ts 는 session.maxAge 8시간이고 jwt 콜백이 applyLoginAge 를 거친다", () => {
  assert.equal(SESSION_MAX_AGE_SECONDS, 8 * 60 * 60);
  const src = readFileSync(new URL("../auth.ts", import.meta.url), "utf8");
  assert.match(src, /maxAge: SESSION_MAX_AGE_SECONDS/);
  assert.match(src, /return applyLoginAge\(token, \{ signedIn: Boolean\(user\), now: Date\.now\(\) \}\)/);
  assert.doesNotMatch(src, /maxAge: 60 \* 60\b/);
});

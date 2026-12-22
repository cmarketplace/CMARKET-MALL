// 로그인 절대 8시간 — 대표 2026-12-22 «ㅇㅇ 세모네모도 8시간으로 해». 쓰는 중이어도 로그인 뒤 8시간이면 다시 로그인(KCL-MRO #99 와 같은 방식).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { LOGIN_MAX_AGE_SECONDS, enforceLoginMaxAge } = await import("./login-age.ts");

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const LOGIN = Date.UTC(2026, 11, 22, 0, 0, 0);
const token = (extra = {}) => ({ memberId: "A00001", ...extra });

test("로그인 뒤 7시간 59분은 그대로 — loginAt 도 바뀌지 않는다", () => {
  const t = token({ loginAt: LOGIN });
  assert.equal(enforceLoginMaxAge(t, LOGIN + 7 * HOUR + 59 * MIN), t);
  assert.equal(t.loginAt, LOGIN);
});

test("로그인 뒤 8시간 1분이면 null — 세션을 끝낸다", () => {
  assert.equal(enforceLoginMaxAge(token({ loginAt: LOGIN }), LOGIN + 8 * HOUR + MIN), null);
});

test("loginAt 이 없는 옛 쿠키는 유지하고, 처음 본 그때부터 8시간 — 배포 직후 한꺼번에 튕기지 않는다", () => {
  const seen = LOGIN + 3 * HOUR;
  const t = enforceLoginMaxAge(token(), seen);
  assert.ok(t);
  assert.equal(t.loginAt, seen);
  assert.ok(enforceLoginMaxAge(t, seen + 8 * HOUR - MIN));
  assert.equal(enforceLoginMaxAge(t, seen + 8 * HOUR + MIN), null);
});

test("5분마다 새로고침해도 로그인 뒤 8시간에 끊긴다 — 쓸 때마다 늘어나지 않는다", () => {
  let t = token({ loginAt: LOGIN });
  let endedAt = null;
  for (let now = LOGIN + 5 * MIN; now <= LOGIN + 9 * HOUR; now += 5 * MIN) {
    const next = enforceLoginMaxAge(t, now);
    if (next === null) { endedAt = now; break; }
    assert.equal(next.loginAt, LOGIN, "쓰는 동안 loginAt 이 밀리면 안 된다");
    t = next;
  }
  assert.equal(endedAt, LOGIN + 8 * HOUR + 5 * MIN);
});

test("상수는 8시간이고, auth.ts 는 maxAge 를 그 값으로 두고 로그인 때 loginAt 을 적은 뒤 jwt 콜백 끝에서 거른다", () => {
  assert.equal(LOGIN_MAX_AGE_SECONDS, 8 * 60 * 60);
  const src = readFileSync(new URL("../auth.ts", import.meta.url), "utf8");
  assert.match(src, /maxAge: LOGIN_MAX_AGE_SECONDS/);
  assert.match(src, /token\.loginAt = Date\.now\(\)/);
  assert.match(src, /return enforceLoginMaxAge\(token\)/);
  assert.doesNotMatch(src, /maxAge: 60 \* 60\b/);
});

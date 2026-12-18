// 몰 알림 — `node --test src/lib/shop-toast.test.mjs`
import { test } from "node:test";
import assert from "node:assert/strict";

const { showToast, hideToast, getToastSnapshot, subscribeToast } = await import("./shop-toast.ts");

test("새 알림이 앞 알림을 덮고, 늦게 온 닫기는 새 알림을 닫지 않는다", () => {
  let calls = 0;
  const off = subscribeToast(() => calls++);
  const first = showToast("하나");
  const second = showToast("둘", { label: "되돌리기", onClick: () => {} });
  assert.equal(getToastSnapshot()?.message, "둘");
  hideToast(first);
  assert.equal(getToastSnapshot()?.id, second);
  hideToast(second);
  assert.equal(getToastSnapshot(), null);
  assert.equal(calls, 3);
  off();
});

// 주문 진행 단계 — `node --test src/lib/order-progress.test.mjs`
import { test } from "node:test";
import assert from "node:assert/strict";

const { ORDER_PROGRESS_STEPS, orderProgressStep } = await import("./order-progress.ts");

test("세모 상태 → 다섯 칸", () => {
  assert.equal(ORDER_PROGRESS_STEPS.length, 5);
  assert.equal(orderProgressStep("PLACED"), 0);
  assert.equal(orderProgressStep("MATCHED"), 0); // 공급사 수락 대기는 아직 «접수»
  assert.equal(orderProgressStep("CONTRACTED"), 1);
  assert.equal(orderProgressStep("SHIPPING"), 2);
  assert.equal(orderProgressStep("DELIVERED"), 3);
  assert.equal(orderProgressStep("INSPECTED"), 4);
  assert.equal(orderProgressStep("INVOICED"), 4);
  assert.equal(orderProgressStep("SETTLED"), 4);
});

test("취소·모르는 상태는 단계를 그리지 않는다", () => {
  assert.equal(orderProgressStep("CANCELED"), null);
  assert.equal(orderProgressStep("RETURNED"), null);
  assert.equal(orderProgressStep(""), null);
});

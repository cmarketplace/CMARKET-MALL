// 고객 안내(세모 오퍼 buyerNotice, 예: 업체별도배송) — 세모는 부르지 않고 응답을 흉내 낸다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) return next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context);
    return next(specifier, context);
  },
});

const { fetchItemOffers } = await import("./semo-feed.ts");

test("안내 글이 있으면 다듬어 싣고, 없거나 비었거나 글자가 아니면 null", async () => {
  process.env.SEMO_API_BASE = "https://semo.test/api/v1";
  process.env.SEMO_API_KEY = "test-key";
  const real = globalThis.fetch;
  const offer = (offerId, extra) => ({ offerId, price: 1000, priceRank: 1, ...extra });
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        data: {
          offers: [
            offer("a", { buyerNotice: " 업체별도배송 " }),
            offer("b", {}),
            offer("c", { buyerNotice: "  " }),
            offer("d", { buyerNotice: 1 }),
          ],
        },
      }),
      { status: 200 },
    );
  try {
    const offers = await fetchItemOffers("item");
    assert.deepEqual(offers.map(o => o.buyerNotice), ["업체별도배송", null, null, null]);
  } finally {
    globalThis.fetch = real;
  }
});

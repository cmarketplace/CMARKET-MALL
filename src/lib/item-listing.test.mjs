// 물품 등록 정보(세모 #2265 — 추가 사진·상세 이미지·상세 설명·유의사항) — `npm test` (node --test, 의존성 없음).
//   1) 세모가 칸을 안 보내거나 비우면 등록 정보가 없다(화면이 지금 그대로).
//   2) 사진 주소는 화면에 쓸 수 있는 것만(허용 호스트·https), 겹치면 한 번만, 세모 한도까지만.
//   3) 업체 유의사항은 실명을 가리는 손님(공급사 계정)에게 가지 않는다.
//   4) 장바구니에는 등록 정보를 넣지 않는다.
// 실제 세모에는 붙지 않는다 — `globalThis.fetch` 를 가짜로 바꾼다.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

process.env.SEMO_API_BASE = "https://semo.invalid/api/v1";
process.env.SEMO_API_KEY = "test-key";
delete process.env.SHOP_DEMO_CATALOG;

const { MAX_DETAIL_IMAGES, MAX_EXTRA_IMAGES, listingImages, listingText, supplierNoticeOf, toListing } =
  await import("./item-listing.ts");
const { fetchItemOffers, fetchStorefrontProduct } = await import("./semo-feed.ts");
const { maskForViewer } = await import("./viewer-mask.ts");
const { refreshedLines, withoutListing } = await import("./cart.ts");
const { stubPage, stubProduct } = await import("./catalog-stub.ts");

const BUCKET = "https://iznoxdtmpthtdjrzglsp.supabase.co/storage/v1/object/public/items";
const photo = name => `${BUCKET}/${name}.jpg`;

/** 세모가 `data` 를 이 값으로 답한다 */
async function withSemo(data, work) {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ success: true, data }), { status: 200 });
  try {
    return await work();
  } finally {
    globalThis.fetch = original;
  }
}

const item = (over = {}) => ({ itemId: "i1", name: "포장 박스", price: 1000, imageUrl: photo("main"), ...over });

test("칸이 없거나 비면 등록 정보가 없다 — 옛 세모와 붙어도 화면이 지금 그대로", async () => {
  for (const over of [{}, { extraImageUrls: [], detailImageUrls: null, description: "  ", notice: null }]) {
    const product = await withSemo(item(over), () => fetchStorefrontProduct("i1"));
    assert.equal("listing" in product, false);
  }
  assert.equal(toListing({}), null);
  assert.equal(toListing({ extraImageUrls: "x", description: 3 }), null);
});

test("세모가 준 등록 정보를 그대로 옮긴다 — 글은 앞뒤 빈칸만 떼고 줄바꿈을 살린다", async () => {
  const product = await withSemo(
    item({
      extraImageUrls: [photo("a"), photo("b")],
      detailImageUrls: [photo("d1")],
      description: "  첫 줄\r\n둘째 줄\n\n셋째 줄  ",
      notice: "주문 제작이라 반품이 안 됩니다",
    }),
    () => fetchStorefrontProduct("i1"),
  );
  assert.deepEqual(product.listing, {
    extraImages: [photo("a"), photo("b")],
    detailImages: [photo("d1")],
    description: "첫 줄\n둘째 줄\n\n셋째 줄",
    notice: "주문 제작이라 반품이 안 됩니다",
  });
  assert.equal(listingText("<b>굵게</b>"), "<b>굵게</b>"); // 글 그대로 — 화면이 HTML 로 그리지 않는다
});

test("사진 주소 — 쓸 수 있는 것만, 겹치면 한 번, 대표 사진과 같은 것은 빼고, 세모 한도까지만", () => {
  const mixed = [
    photo("a"),
    "http://iznoxdtmpthtdjrzglsp.supabase.co/storage/v1/object/public/items/plain.jpg", // https 아님
    "https://evil.example/x.jpg", // 허용 밖 호스트
    "javascript:alert(1)",
    "",
    null,
    42,
    photo("a"), // 겹침
    photo("b"),
  ];
  assert.deepEqual(listingImages(mixed, 9), [photo("a"), photo("b")]);
  assert.deepEqual(listingImages(mixed, 9, [photo("a")]), [photo("b")]);
  assert.deepEqual(toListing({ extraImageUrls: [photo("main"), photo("a")] }, photo("main")).extraImages, [photo("a")]);

  const many = Array.from({ length: 30 }, (_, i) => photo(`n${i}`));
  assert.equal(toListing({ extraImageUrls: many }).extraImages.length, MAX_EXTRA_IMAGES);
  assert.equal(toListing({ detailImageUrls: many }).detailImages.length, MAX_DETAIL_IMAGES);
  assert.deepEqual(toListing({ detailImageUrls: many }).detailImages.slice(0, 2), [photo("n0"), photo("n1")]);
});

test("업체 유의사항 — 오퍼에 실려 오고, 실명을 가리는 손님(공급사 계정)에게는 가지 않는다", async () => {
  const offers = await withSemo(
    {
      offers: [
        { offerId: "o1", price: 1000, priceRank: 1, supplierId: "s1", supplierName: "가나상사", supplierNotice: " 가나상사 02-000-0000 로 문의 " },
        { offerId: "o2", price: 1200, priceRank: 2, supplierId: "s2", supplierName: "다라유통", supplierNotice: "  " },
        { offerId: "o3", price: 1300, priceRank: 3, supplierId: "s3", supplierName: "마바물산" },
      ],
    },
    () => fetchItemOffers("i1"),
  );
  assert.deepEqual(offers.map(offer => offer.supplierNotice), ["가나상사 02-000-0000 로 문의", null, null]);
  assert.equal(supplierNoticeOf(undefined), null);

  const product = { id: "i1", name: "포장 박스", offers, offerCount: 3, listing: { extraImages: [], detailImages: [], description: "", notice: "공통 유의사항" } };
  const full = maskForViewer(product, "FULL");
  assert.equal(full.offers[0].supplierNotice, "가나상사 02-000-0000 로 문의");

  const restricted = maskForViewer(product, "RESTRICTED");
  assert.equal(restricted.offers.length, 1);
  assert.equal("supplierNotice" in restricted.offers[0], false);
  assert.doesNotMatch(JSON.stringify(restricted), /가나상사|02-000-0000/);
  // 공통 유의사항은 업체와 상관없는 글이라 그대로 간다
  assert.equal(restricted.listing.notice, "공통 유의사항");
});

test("장바구니에는 등록 정보를 넣지 않는다 — 담을 때도, 값을 새로 받을 때도", () => {
  const listing = { extraImages: [photo("a")], detailImages: [photo("d")], description: "긴 설명", notice: "유의" };
  const detail = { id: "i1", name: "포장 박스", basePrice: 1000, listing };
  assert.deepEqual(withoutListing(detail), { id: "i1", name: "포장 박스", basePrice: 1000 });
  assert.equal(detail.listing, listing); // 화면이 쓰는 원본은 그대로
  const bare = { id: "i2", name: "볼펜" };
  assert.equal(withoutListing(bare), bare);

  const lines = [{ product: { id: "i1", name: "포장 박스", basePrice: 900 }, quantity: 2, offerId: null }];
  const next = refreshedLines(lines, [detail], []);
  assert.equal("listing" in next[0].product, false);
  assert.equal(next[0].product.basePrice, 1000);
});

test("예시 카탈로그 — 세모처럼 상품 하나를 볼 때만 등록 정보가 붙는다", () => {
  const one = stubProduct("st-pack-box-50", true);
  assert.ok(one.listing.description.includes("\n"));
  assert.ok(one.listing.extraImages.length > 0 && one.listing.detailImages.length > 0);
  assert.ok(one.offers.some(offer => offer.supplierNotice));
  assert.equal(stubProduct("st-a4-80", true).listing, undefined);
  for (const product of stubPage({}).items) assert.equal("listing" in product, false);
});

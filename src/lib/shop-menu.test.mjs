// 몰 메뉴 — `node --test src/lib/shop-menu.test.mjs` (의존성 없음).
import { test } from "node:test";
import assert from "node:assert/strict";

const { SHOP_MENU, visibleShopMenu, activeShopMenuItem } = await import("./shop-menu.ts");

const allItems = SHOP_MENU.flatMap(group => group.items);
const hrefs = allItems.map(item => item.href);

test("묶음은 3~4개", () => {
  assert.ok(SHOP_MENU.length >= 3 && SHOP_MENU.length <= 4, `묶음 ${SHOP_MENU.length}개`);
  for (const group of SHOP_MENU) assert.ok(group.items.length > 0, `${group.label} 이 비었다`);
});

test("예전 13칸으로 갈 수 있던 곳은 모두 남는다(홈은 몰 이름·로고가 맡는다)", () => {
  // 2026-12-18 이전 ShopNav 의 SHOP_LINKS 에서 «홈»(/shop) 을 뺀 12칸
  const before = [
    "/shop/products",
    "/shop/products?program=any",
    "/shop#subscribe",
    "/shop/services",
    "/shop/group-buy",
    "/shop/annual",
    "/shop/request",
    "/shop#season",
    "/shop/savings",
    "/shop/orders",
    "/shop/subscriptions",
    "/shop/requests",
  ];
  // 같은 화면에 첫 탭만 정해 여는 것(예: PR #32 의 /shop/request?type=link)도 그 화면으로 친다
  const reaches = href => hrefs.some(h => h === href || h.startsWith(`${href}?`));
  for (const href of before) assert.ok(reaches(href), `${href} 가 메뉴에서 빠졌다`);
});

test("들어가는 길이 없던 예산 채우기, 몰 이름이 가던 첫 화면(담당자 도구)이 메뉴에 있다", () => {
  assert.ok(hrefs.includes("/shop/budget"));
  assert.ok(hrefs.some(href => href.startsWith("/#")));
});

test("한 곳은 한 칸 — 주문 내역도 메뉴 안에서는 한 번", () => {
  assert.equal(new Set(hrefs).size, hrefs.length);
  assert.equal(allItems.filter(item => item.label === "주문 내역").length, 1);
  const keys = allItems.map(item => item.key);
  assert.equal(new Set(keys).size, keys.length);
});

test("이름은 «의무구매» 하나 — «법적 구매» 는 없다", () => {
  for (const item of allItems) assert.doesNotMatch(item.label, /법적/);
  assert.ok(allItems.some(item => item.label.includes("의무구매")));
});

test("조건으로 칸을 빼면 그 칸만 빠지고, 빈 묶음은 접는다", () => {
  const hidden = new Set(["group-buy", "annual"]);
  const menu = visibleShopMenu(SHOP_MENU, item => !hidden.has(item.key));
  const left = menu.flatMap(group => group.items.map(item => item.key));
  assert.ok(!left.includes("group-buy") && !left.includes("annual"));
  assert.equal(left.length, allItems.length - 2);

  const onlyOrders = visibleShopMenu(SHOP_MENU, item => item.key === "orders");
  assert.equal(onlyOrders.length, 1);
  assert.equal(onlyOrders[0].key, "mine");

  // 아무 조건도 없으면 그대로(표를 고치지 않는다)
  assert.deepEqual(
    visibleShopMenu().map(group => group.items.length),
    SHOP_MENU.map(group => group.items.length),
  );
});

test("지금 화면의 칸", () => {
  assert.equal(activeShopMenuItem(SHOP_MENU, "/shop/orders")?.key, "orders");
  assert.equal(activeShopMenuItem(SHOP_MENU, "/shop/products")?.key, "products");
  assert.equal(activeShopMenuItem(SHOP_MENU, "/shop/budget")?.key, "budget");
  assert.equal(activeShopMenuItem(SHOP_MENU, "/shop/request")?.key, "request");
  // «내 요청»(/shop/requests) 은 «구해드림»(/shop/request) 과 갈린다
  assert.equal(activeShopMenuItem(SHOP_MENU, "/shop/requests")?.key, "requests");
  // 몰 홈·상품 상세·장바구니는 메뉴 칸이 아니다
  assert.equal(activeShopMenuItem(SHOP_MENU, "/shop"), null);
  assert.equal(activeShopMenuItem(SHOP_MENU, "/shop/st-a4-80"), null);
  assert.equal(activeShopMenuItem(SHOP_MENU, "/shop/cart"), null);
  // 앞글자만 같은 다른 주소는 아니다
  assert.equal(activeShopMenuItem(SHOP_MENU, "/shop/orders-old"), null);
});

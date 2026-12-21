// 분류 칩 아이콘 · 예시 카탈로그 분류 이름 — `npm test` (node --test, 의존성 없음).
//
// 대표 2026-12-22: 칩 아이콘도 낱말 찾기를 걷고 상품 그림과 같은 «이름이 통째로 같을 때만» 규칙으로.
// 소스가 `@/…` 별칭과 확장자 없는 import 를 쓰므로 resolve 훅 하나만 건다(다른 시험과 같다).
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const SRC = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      return next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context);
    }
    return next(specifier, context);
  },
});

const { iconForCategory, MANDATORY_TAB, NEUTRAL_ICON } = await import("./category-icon.ts");
const { MANDATORY_LABELS } = await import("./mandatory.ts");
const { NO_IMAGE, productImage } = await import("./product-image.ts");
const { stubCategories, stubPage } = await import("./catalog-stub.ts");

test("«전체» 는 격자, 세모 대분류는 예전 표 그대로(이름 그대로)", () => {
  assert.equal(iconForCategory("전체"), "grid");
  assert.equal(iconForCategory("실험/연구실"), "lab");
  assert.equal(iconForCategory("필기구"), "pen");
  assert.equal(iconForCategory("산업/MRO자재"), "shield");
  assert.equal(iconForCategory("생활·주방"), "scissors");
  assert.equal(iconForCategory("선장품"), "box");
});

test("세분류는 상품 그림 표(목업)로 — 이름이 통째로 같을 때만", () => {
  assert.equal(iconForCategory("형광펜"), "pen");
  assert.equal(iconForCategory("연필"), "pencil");
  assert.equal(iconForCategory("자석"), "magnet");
  assert.equal(iconForCategory("칼/가위"), "scissors");
  assert.equal(iconForCategory("봉투/서식/장부"), "mail");
  assert.equal(iconForCategory("시약/물질"), "lab");
  assert.equal(iconForCategory("피펫"), "lab");
  assert.equal(iconForCategory("안전용품"), "shield");
  assert.equal(iconForCategory("수정용품/지우개"), "eraser");
  assert.equal(iconForCategory("제도용품"), "ruler");
});

test("글자만 겹치는 이름은 고르지 않는다 — 예전 낱말 찾기가 틀리던 칩", () => {
  // «산» 으로 실험실, «장갑» 으로 방패(패션/뷰티 > 장갑)가 붙던 세모 세분류들
  assert.equal(iconForCategory("장우산/골프우산"), NEUTRAL_ICON);
  assert.equal(iconForCategory("양산(우양산)"), NEUTRAL_ICON);
  assert.equal(iconForCategory("장갑"), NEUTRAL_ICON);
  // «용지» 로 꼬리표가 붙던 전산용지는 종이 그림을 따라 편지 아이콘
  assert.equal(iconForCategory("전산용지"), "mail");
  assert.equal(iconForCategory("형광"), NEUTRAL_ICON);
  assert.equal(iconForCategory("시약"), NEUTRAL_ICON);
  assert.equal(iconForCategory("처음 보는 이름"), NEUTRAL_ICON);
  assert.equal(iconForCategory(""), NEUTRAL_ICON);
});

test("의무구매 — 탭 이름과 제도 이름은 방패, 탭 아래 칩은 이름과 상관없이 방패", () => {
  assert.equal(iconForCategory(MANDATORY_TAB), "shield");
  for (const label of Object.values(MANDATORY_LABELS)) assert.equal(iconForCategory(label), "shield", label);
  assert.equal(iconForCategory("세모가 새로 붙인 제도", MANDATORY_TAB), "shield");
  assert.equal(iconForCategory("전체", MANDATORY_TAB), "grid");
});

test("칩 아이콘 코드에 낱말 찾기(정규식)가 남아 있지 않다", () => {
  for (const file of ["../components/Shop/ShopCategoryFilter.tsx", "../components/Shop/categoryIcons.tsx", "./category-icon.ts"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /\/[^/\n]*\|[^/\n]*\/\.test\(/, file);
  }
});

test("예시 카탈로그는 세모 분류 이름을 쓰고, 상품마다 «사진 준비 중» 이 아닌 그림을 받는다(대표 12-22)", () => {
  const SEMO_ROOTS = new Set([
    "금고/사무용가구", "기타", "도장/상패", "디자인문구/학용품", "디지털/가전", "모바일쿠폰", "미술/화방용품",
    "복사용지&지류용품", "사무기기", "사무용품", "산업/MRO자재", "생활/주방", "식품/건강", "실험/연구실",
    "잉크/토너/드럼", "취미/레저/계절", "패션/뷰티", "필기구", "화일/바인더", "선장품",
  ]);
  for (const group of stubCategories()) assert.ok(SEMO_ROOTS.has(group.rootCategoryName), group.rootCategoryName);

  const items = stubPage({ limit: 1000 }).items;
  assert.ok(items.length >= 14);
  for (const item of items) {
    assert.notEqual(item.img, NO_IMAGE, item.name);
    assert.equal(item.img, productImage({ categoryName: item.tag, rootCategoryName: item.categoryGroup }), item.name);
  }
  const byId = Object.fromEntries(items.map((item) => [item.id, item.img]));
  assert.equal(byId["st-beaker-500"], "/images/mockup/flask.svg");
  assert.equal(byId["st-ethanol-95"], "/images/mockup/reagent.svg");
  assert.equal(byId["st-a4-80"], "/images/mockup/paper.svg");
  assert.equal(byId["st-kleenex-180"], "/images/mockup/tissue.svg");
});

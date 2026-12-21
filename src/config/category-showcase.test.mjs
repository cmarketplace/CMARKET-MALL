// 랜딩 첫 화면 분류 카드 그림 — `npm test` (node --test, 의존성 없음).
//
// 대표 2026-12-22 «분류 그림도 상표 없는 그림으로». 예전 PNG 사진에는 과자 포장·시약병 라벨·토너의 상표와
// 제품 글자가 찍혀 있었다. 지금은 scripts/build-mockups.mjs 가 직접 그린 SVG 이고, 판 크기는 예전 PNG 와 같다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { SHOWCASE_CATEGORIES } = await import("./category-showcase.ts");

const ROOT = new URL("../../", import.meta.url).pathname;
const PUBLIC = join(ROOT, "public");
const DIR = join(PUBLIC, "images/categories");

/** 예전 PNG 의 판 크기 — 같아야 카드 안(object-contain) 크기·자리가 그대로다 */
const SIZE = { post: "1374 1145", office: "1536 1024", snack: "1374 1145", reagent: "1374 1145", supplies: "1536 1024" };

/** 예전 사진에 보이던 상표·회사 이름과, 흔한 사무용품·시약 상표 */
const BRANDS =
  /samsung|lotte|orion|crown|haitai|coca|cola|sprite|chilsung|pepsi|sigma|aldrich|merck|daejung|samchun|duksan|junsei|\btci\b|\b3m\b|monami|epson|canon|\bhp\b|롯데|오리온|크라운|해태|코카|칠성|삼성|대정|삼전|덕산|준세이|모나미|빙그레/i;

test("분류 카드 다섯 장은 모두 /images/categories/<id>.svg 이고, 판 크기는 예전 PNG 와 같다", () => {
  assert.deepEqual(SHOWCASE_CATEGORIES.map((c) => c.id).sort(), Object.keys(SIZE).sort());
  for (const { id, image } of SHOWCASE_CATEGORIES) {
    assert.equal(image, `/images/categories/${id}.svg`, id);
    const svg = readFileSync(join(PUBLIC, image), "utf8");
    assert.match(svg, new RegExp(`viewBox="0 0 ${SIZE[id]}"`), id);
  }
});

test("분류 카드 그림은 scripts/build-mockups.mjs 가 만든 것과 한 글자도 다르지 않다", () => {
  const out = mkdtempSync(join(tmpdir(), "categories-"));
  try {
    execFileSync(process.execPath, [join(ROOT, "scripts/build-mockups.mjs"), out]);
    assert.deepEqual(readdirSync(join(out, "categories")).sort(), readdirSync(DIR).sort());
    for (const file of readdirSync(DIR)) {
      assert.equal(readFileSync(join(out, "categories", file), "utf8"), readFileSync(join(DIR, file), "utf8"), file);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("분류 카드 그림에는 글자·남의 그림·외부 자원·상표 낱말이 없다", () => {
  for (const file of readdirSync(DIR)) {
    const svg = readFileSync(join(DIR, file), "utf8");
    assert.doesNotMatch(svg, /<text|<image|<use|data:|@import|url\(http|xlink:href|<foreignObject/i, `${file}: 글자·래스터·외부 자원 금지`);
    assert.doesNotMatch(svg, BRANDS, `${file}: 상표 낱말 금지`);
  }
});

test("상표가 찍혀 있던 예전 PNG 다섯 장은 지웠고, 폴더에는 SVG 만 있다", () => {
  for (const id of Object.keys(SIZE)) assert.ok(!existsSync(join(DIR, `${id}.png`)), `${id}.png`);
  assert.deepEqual(readdirSync(DIR).filter((f) => !f.endsWith(".svg")), []);
});

// 상품 이미지 고르기 순서 고정 — `npm test` (node --test, 의존성 없음).
//
// 대표 2026-12-21 «남의 사진·관계없는 사진 금지» — 실제 사진 → 선장품 선물상자 → 세분류 목업 → 대분류 목업(상자)
// → «사진 준비 중». 분류 이름이 통째로 같을 때만 고르고, 품명 글자는 보지 않는다(FITI-MRO #21 과 같다).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { NO_IMAGE, SEONJANG_GIFT, mockupForCategory, normalizeCategory, productImage } = await import("./product-image.ts");

const ROOT = new URL("../../", import.meta.url).pathname;
const PUBLIC = join(ROOT, "public");
const MOCKUP_DIR = join(PUBLIC, "images/mockup");
const mock = (name) => `/images/mockup/${name}.svg`;
const of = (categoryName, rootCategoryName, name = "무지 제품 A-100") =>
  productImage({ imageUrl: null, categoryName, rootCategoryName, name });

/** 세모 대분류(items_v2_categories 최상위) 20개 — 모두 그림이 있어야 한다 */
const ROOTS = [
  "금고/사무용가구", "기타", "도장/상패", "디자인문구/학용품", "디지털/가전", "모바일쿠폰", "미술/화방용품",
  "복사용지&지류용품", "사무기기", "사무용품", "산업/MRO자재", "생활/주방", "식품/건강", "실험/연구실",
  "잉크/토너/드럼", "취미/레저/계절", "패션/뷰티", "필기구", "화일/바인더", "선장품",
];

test("실제 사진이 있으면 언제나 그 사진이다", () => {
  for (const real of [
    "https://image.officedepot.co.kr/goods/123.jpg",
    // 우체국 B2B몰 사진(선장품·생활/주방)과 세모 저장소(공급사 승인 사진)도 실제 사진이다
    "https://image.epost.go.kr/btob/img/upload/goods/202402/202402201919523240",
    "https://iznoxdtmpthtdjrzglsp.supabase.co/storage/v1/object/public/assets/items/proposals/a.jpg",
  ]) {
    assert.equal(productImage({ imageUrl: real, categoryName: "자석", rootCategoryName: "사무용품" }), real);
    assert.equal(productImage({ imageUrl: real, rootCategoryName: "선장품" }), real);
    assert.equal(productImage({ imageUrl: ` ${real} ` }), real);
  }
});

test("못 믿을 주소의 사진은 버리고 분류 그림으로 — 허용 호스트라도 경로가 다르면(next/image 400) 버린다", () => {
  for (const bad of [
    "", "  ", null, undefined, "http://image.officedepot.co.kr/a.jpg", "https://evil.example/a.jpg", "/a.jpg", "x",
    "https://image.epost.go.kr/other/a.jpg",
    "https://iznoxdtmpthtdjrzglsp.supabase.co/storage/v1/object/sign/assets/a.jpg",
  ]) {
    assert.equal(productImage({ imageUrl: bad, categoryName: "자석", rootCategoryName: "사무용품" }), mock("magnet"), String(bad));
  }
});

test("세분류 목업이 먼저, 모르는 세분류면 대분류 목업, 섞인 대분류는 상자", () => {
  assert.equal(of("풀/접착제/테이프/컷터기", "사무용품"), mock("tape"));
  assert.equal(of("형광펜", "필기구"), mock("highlighter"));
  assert.equal(of("안전용품", "산업/MRO자재"), mock("firstaid"));
  assert.equal(of("처음 보는 세분류", "필기구"), mock("pen"));
  assert.equal(of("까렌다쉬", "필기구"), mock("pen"));
  assert.equal(of("슬리퍼/양말", "생활/주방"), mock("box"));
  assert.equal(of("이어폰/헤드폰/헤드셋", "디지털/가전"), mock("box"));
  // 대분류를 못 받아도 세분류만으로 고른다
  assert.equal(of("복사용지", null), mock("paper"));
});

test("«종이컵» — 품명에 «컵» 이 있어도 비커·그릇 사진이 아니다", () => {
  const name = "종이컵 6.5oz 1,000개";
  // 운영 세모 분류: 생활/주방 > 일회용품/용기 → 종이컵·일회용 용기 그림(12-22)
  assert.equal(of("일회용품/용기", "생활/주방", name), mock("disposable"));
  // 예시 카탈로그 분류(세모 이름이 아님) → 모르는 분류라 «사진 준비 중»
  assert.equal(of("일회용품", "위생·청소", name), NO_IMAGE);
  // 분류 없이 품명만 오는 줄(링크 상품)
  assert.equal(productImage({ imageUrl: null, name }), NO_IMAGE);
});

test("품명 글자로는 고르지 않는다 — 예전 낱말(시약·비커·세제·장갑·냄비·장비)이 품명에 있어도", () => {
  for (const name of ["에탄올 95% 시약급 4L", "파이렉스 비커 500mL", "주방 세제 1L", "니트릴 장갑 M", "스텐 냄비 24cm", "측정 장비"]) {
    assert.equal(productImage({ imageUrl: null, name }), NO_IMAGE, name);
    assert.equal(of(null, "생활/주방", name), mock("box"), name);
  }
});

test("분류 이름은 통째로 같을 때만 — 일부 글자만 같으면 고르지 않는다", () => {
  // «보관» 글자로 비커 사진이 붙던 분류는 CD 그림이다
  assert.equal(of("CD/DVD/케이스/보관함", "디지털/가전"), mock("disc"));
  assert.equal(of("보관함", "디지털/가전"), mock("box"));
  assert.equal(of("형광", "필기구"), mock("pen"));
  assert.equal(of("시약", "실험/연구실"), mock("box"));
  assert.equal(of("초자", null), NO_IMAGE);
});

test("실험/연구실(세모네모만) — 시약·초자류는 그 그림, 나머지는 상자", () => {
  assert.equal(of("시약/물질", "실험/연구실"), mock("reagent"));
  assert.equal(of("초자류", "실험/연구실"), mock("flask"));
  assert.equal(of("바이알", "실험/연구실"), mock("vial"));
  assert.equal(of("실린더", "실험/연구실"), mock("cylinder"));
  assert.equal(of("피펫", "실험/연구실"), mock("pipette"));
  assert.equal(of("주사기", "실험/연구실"), mock("syringe"));
  assert.equal(of("실린지", "실험/연구실"), mock("syringe"));
  for (const leaf of ["시험기기", "시편", "실험동물"]) assert.equal(of(leaf, "실험/연구실"), mock("box"), leaf);
});

test("생활/주방 세분류 12가지(대표 12-22) — 이름 그대로 그 그림", () => {
  const cases = {
    "냄비/솥": "pot",
    "후라이팬/궁중팬/그릴팬": "pan",
    "밀폐/보관용기": "container",
    "위생백/롤백/위생장갑": "gloves",
    고무장갑: "gloves",
    "식기/접시": "dishes",
    수저: "dishes",
    "마스크/방역용품": "mask",
    주방세제: "detergent",
    기프트세트: "gift",
    "캐릭터/선물세트": "gift",
    구강위생용품: "toothbrush",
    바디케어: "pump",
    헤어케어: "pump",
    샴푸: "pump",
    "핸드/풋케어": "pump",
    "일반/호텔타올": "towel",
    "이불/담요": "towel",
    "베개/쿠션/베개커버": "towel",
    "일회용품/용기": "disposable",
    위생용품: "tissue",
    밴드: "firstaid",
    "파티용품/포장용품": "box",
  };
  for (const [leaf, mockup] of Object.entries(cases)) {
    assert.equal(of(leaf, "생활/주방"), mock(mockup), leaf);
    assert.ok(existsSync(join(MOCKUP_DIR, `${mockup}.svg`)), mockup);
  }
  // 이름이 조금만 달라도 대분류 상자 — «장갑»(산업/MRO자재·패션/뷰티)은 고무장갑 그림이 아니다
  assert.equal(of("장갑", "패션/뷰티"), mock("box"));
  assert.equal(of("마스크", "생활/주방"), mock("box"));
  // 선장품 아래 같은 이름은 여전히 선물상자 하나
  assert.equal(of("냄비/솥", "선장품"), SEONJANG_GIFT);
});

test("선장품은 세분류가 무엇이든 선물상자 하나", () => {
  assert.equal(of(null, "선장품"), SEONJANG_GIFT);
  assert.equal(of("화장지", "선장품", "치약 120g"), SEONJANG_GIFT);
  assert.equal(of("선장품", null), SEONJANG_GIFT);
  assert.match(readFileSync(join(PUBLIC, SEONJANG_GIFT), "utf8"), /대표 이미지/);
});

test("대분류 20개마다 그림이 있고, 그림 파일이 실제로 있다", () => {
  for (const root of ROOTS) {
    const src = of(null, root);
    assert.notEqual(src, NO_IMAGE, root);
    assert.ok(existsSync(join(PUBLIC, src)), src);
  }
});

test("목업 폴더의 그림은 모두 표에서 쓰이고, 모두 «대표 이미지» 라고 적힌 직접 그린 SVG 다", () => {
  const source = readFileSync(new URL("./product-image.ts", import.meta.url), "utf8");
  const used = new Set([...source.matchAll(/^ {2}(\w+): \[/gm), ...source.matchAll(/: "(\w+)",$/gm)].map((m) => m[1]));
  const files = readdirSync(MOCKUP_DIR).map((file) => file.replace(/\.svg$/, ""));
  assert.equal(files.length, 68);
  assert.deepEqual([...used].sort(), [...files].sort());
  for (const file of readdirSync(MOCKUP_DIR)) {
    const svg = readFileSync(join(MOCKUP_DIR, file), "utf8");
    assert.match(svg, />대표 이미지<\/text>/, file);
    assert.doesNotMatch(svg, /<image|data:|@import|url\(http|xlink:href/, `${file}: 래스터·외부 자원 금지`);
  }
});

test("목업·선장품 선물상자·토너 그림은 scripts/build-mockups.mjs 가 만든 것과 한 글자도 다르지 않다", () => {
  const out = mkdtempSync(join(tmpdir(), "mockup-"));
  try {
    execFileSync(process.execPath, [join(ROOT, "scripts/build-mockups.mjs"), out]);
    for (const file of readdirSync(MOCKUP_DIR)) {
      assert.equal(readFileSync(join(out, "mockup", file), "utf8"), readFileSync(join(MOCKUP_DIR, file), "utf8"), file);
    }
    assert.equal(readdirSync(join(out, "mockup")).length, readdirSync(MOCKUP_DIR).length);
    for (const file of ["seonjang-gift.svg", "landing/toner-set-generic.svg"]) {
      assert.equal(readFileSync(join(out, file), "utf8"), readFileSync(join(PUBLIC, "images", file), "utf8"), file);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("선장품 선물상자는 우체국 무늬 없는 보통 상자, 토너 그림에는 글자·상표가 없다(대표 12-22)", () => {
  const gift = readFileSync(join(PUBLIC, SEONJANG_GIFT), "utf8");
  assert.match(gift, /viewBox="0 0 800 800"/);
  assert.doesNotMatch(gift, /제비|상징|<image|data:/);
  const toner = readFileSync(join(PUBLIC, "images/landing/toner-set-generic.svg"), "utf8");
  assert.doesNotMatch(toner, /<text|<image|data:|\b(samsung|hp|canon|xerox|brother)\b/i);
});

test("아무도 안 쓰는 그림은 지웠다 — 예전 대분류 그림 19장, 랜딩 견적서 사진, 상표가 보이던 토너 사진", () => {
  assert.ok(!existsSync(join(PUBLIC, "images/category")));
  assert.ok(!existsSync(join(PUBLIC, "images/landing/quote-comparison.webp")));
  assert.ok(!existsSync(join(PUBLIC, "images/landing/toner-set.webp")));
});

test("랜딩 가격 비교는 상표 없는 토너 그림을 쓴다(대표 12-22)", () => {
  const landing = readFileSync(join(ROOT, "src/components/Landing/PriceCompare.tsx"), "utf8");
  assert.match(landing, /\/images\/landing\/toner-set-generic\.svg/);
  assert.doesNotMatch(landing, /toner-set\.webp/);
});

test("mockupForCategory — 세분류 이름이 통째로 같을 때만 목업 키", () => {
  assert.equal(mockupForCategory("형광펜"), "highlighter");
  assert.equal(mockupForCategory(" 형광펜 "), "highlighter");
  assert.equal(mockupForCategory("형광"), null);
  assert.equal(mockupForCategory(null), null);
  assert.equal(mockupForCategory(""), null);
});

test("분류를 모르면 «사진 준비 중» 판이다", () => {
  assert.equal(productImage({}), NO_IMAGE);
  assert.equal(of(null, null), NO_IMAGE);
  assert.equal(of("", ""), NO_IMAGE);
  assert.equal(of("x", "공고 자동등록(미분류) 5"), NO_IMAGE);
  assert.equal(of("선물세트", "명절·선물"), NO_IMAGE);
  assert.match(readFileSync(join(PUBLIC, NO_IMAGE), "utf8"), /사진 준비 중/);
});

test("남의 사진 일곱 장(출처 없음·cc-nc)은 지워졌고 다시 들어오지 않는다", () => {
  for (const gone of ["glass.jpg", "reagent.jpg", "special.jpg", "products/beaker_0.jpg", "products/mask_0.jpg", "products/petri_0.jpg", "products/solvent_0.jpg"]) {
    assert.ok(!existsSync(join(PUBLIC, "images", gone)), gone);
  }
});

test("분류 이름은 가운뎃점·빗금·빈칸·영문 대소문자가 달라도 같다", () => {
  assert.equal(normalizeCategory("생활·주방"), normalizeCategory("생활 / 주방"));
  assert.equal(normalizeCategory("복사용지 & 지류용품"), normalizeCategory("복사용지&지류용품"));
  assert.equal(normalizeCategory(null), "");
  assert.equal(of(null, "산업/mro자재"), mock("box"));
  assert.equal(of("PC주변기기", "디지털/가전"), mock("keyboard"));
  assert.equal(of(null, "잉크·토너·드럼"), mock("toner"));
});

test("유성펜(모나미 153 같은 유성 볼펜)은 볼펜 그림 — 마커는 네임펜·유성마카·보드마카만", () => {
  assert.equal(productImage({ imageUrl: null, categoryName: "유성펜", rootCategoryName: "필기구" }), mock("pen"));
  for (const leaf of ["네임펜", "유성마카", "보드마카"]) {
    assert.equal(productImage({ imageUrl: null, categoryName: leaf, rootCategoryName: "필기구" }), mock("marker"), leaf);
  }
});

// 사진 없는 상품의 그림이 예전 규칙(낱말 찾기)과 새 규칙(분류 이름 통째로 같을 때만)에서 어떻게 달라지는지 센다.
//
//   node scripts/count-fallback-images.mjs <상품목록.json> [--samples=10]
//
// 입력: 세모 `GET external/storefronts/:slug/items` 가 주는 상품 줄의 JSON 배열
//   (itemId·name·categoryName·rootCategoryName·imageUrl). `{ data: { items } }`·`{ items }` 봉투째도 받고,
//   DB 뷰(storefront_catalog)를 그대로 내보낸 snake_case(item_id·category_name·root_category_name·image_url)도 받는다.
//   운영 숫자는 파트너 키나 읽기 권한이 있는 사람이 운영 목록을 받아 이 스크립트에 넣어야 나온다.
//
// 새 규칙은 `src/lib/product-image.ts` 를 그대로 불러 쓴다. 예전 규칙은 지운 코드를 아래에 그대로 옮겨 둔 것이다
// (main 17a7670 의 `pickImage` — 대분류 그림 → 품명·분류 낱말 사진 → «사진 준비 중»).
import { readFileSync } from "node:fs";

import { NO_IMAGE, SEONJANG_GIFT, productImage, remoteImage } from "../src/lib/product-image.ts";

const [file, ...flags] = process.argv.slice(2);
if (!file) {
  console.error("쓰는 법: node scripts/count-fallback-images.mjs <상품목록.json> [--samples=10]");
  process.exit(2);
}
const SAMPLES = Number(flags.find((flag) => flag.startsWith("--samples="))?.split("=")[1] ?? 10);

/* ── 예전 규칙(지운 코드 그대로) ─────────────────────────────────────────── */

const OLD_PHOTOS = {
  placeholder: "/images/no-image.svg",
  reagent: "/images/reagent.jpg",
  glass: "/images/glass.jpg",
  special: "/images/special.jpg",
  ware: "/images/products/beaker_0.jpg",
  color: "/images/products/solvent_0.jpg",
  petri: "/images/products/petri_0.jpg",
  ppe: "/images/products/mask_0.jpg",
};
const OLD_ROOT = {
  금고사무용가구: "office-furniture", 기타: "etc", 도장상패: "stamp-plaque", 디자인문구학용품: "stationery",
  디지털가전: "digital-appliance", 모바일쿠폰: "mobile-coupon", 미술화방용품: "art-supplies", 복사용지지류용품: "paper",
  사무기기: "office-machines", 사무용품: "office-supplies", 산업mro자재: "industrial-mro", 생활주방: "living-kitchen",
  식품건강: "food-health", 실험연구실: "lab-research", 잉크토너드럼: "ink-toner", 취미레저계절: "hobby-leisure",
  패션뷰티: "fashion-beauty", 필기구: "writing-instruments", 화일바인더: "file-binder",
};
const OLD_WORDS = [
  [/시약|reagent|용액|solution|acid|alcohol|산\b|수산화/, "reagent"],
  [/초자|유리|glass|비커|플라스크|flask|beaker|메스/, "glass"],
  [/세제|세정|린스|표백|살균|소독/, "color"],
  [/장갑|마스크|보호|위생|ppe/, "ppe"],
  [/배지|페트리|petri|샬레/, "petri"],
  [/냄비|솥|팬|주방|용기|보관|밀폐|텀블러|컵/, "ware"],
  [/장비|기기|instrument|장치|계측/, "special"],
];
const norm = (name) => (name ?? "").replace(/[\s/·&]/g, "").toLowerCase();

/** 예전 그림과, 낱말로 골랐다면 그 낱말 */
function oldImage(row) {
  const photo = remoteImage(row.imageUrl);
  if (photo) return { src: photo, word: null };

  const root = norm(row.rootCategoryName);
  if (/선장품/.test(row.categoryName ?? "") || root === "선장품") return { src: "/images/seonjang-gift.svg", word: null };

  const byRoot = OLD_ROOT[root] ? `/images/category/${OLD_ROOT[root]}.svg` : null;
  if (byRoot && root !== "실험연구실") return { src: byRoot, word: null };

  const category = (row.categoryName ?? "").toLowerCase();
  const hay = `${category} ${(row.name ?? "").toLowerCase()}`;
  for (const [re, key] of OLD_WORDS) {
    const hit = hay.match(re);
    if (hit) return { src: OLD_PHOTOS[key], word: hit[0], where: category.includes(hit[0]) ? "분류" : "품명" };
  }
  return { src: byRoot ?? OLD_PHOTOS.placeholder, word: null };
}

/* ── 입력 ─────────────────────────────────────────────────────────────── */

const raw = JSON.parse(readFileSync(file, "utf8"));
const list = Array.isArray(raw) ? raw : raw?.data?.items ?? raw?.items ?? raw?.data ?? [];
if (!Array.isArray(list)) {
  console.error("상품 줄 배열을 찾지 못했습니다(배열, { items }, { data: { items } } 를 받습니다)");
  process.exit(2);
}
const seen = new Set();
const rows = list
  .map((item) => ({
    id: String(item.itemId ?? item.item_id ?? item.id ?? ""),
    name: item.name ?? item.상품명 ?? "",
    categoryName: item.categoryName ?? item.category_name ?? null,
    rootCategoryName: item.rootCategoryName ?? item.root_category_name ?? null,
    imageUrl: item.imageUrl ?? item.image_url ?? null,
  }))
  // 같은 상품이 여러 줄(오퍼마다 한 줄)로 와도 한 번만 센다
  .filter((row) => !row.id || (!seen.has(row.id) && seen.add(row.id)));

/* ── 세기 ─────────────────────────────────────────────────────────────── */

const bump = (map, key, by = 1) => map.set(key, (map.get(key) ?? 0) + by);
const fmt = (n) => n.toLocaleString("ko-KR");
const label = (src) =>
  src === NO_IMAGE ? "«사진 준비 중»" : src === SEONJANG_GIFT ? "선장품 선물상자" : src.replace(/^\/images\//, "");

let withPhoto = 0;
let changed = 0;
let fromBorrowed = 0;
const newCounts = new Map();
const oldCounts = new Map();
const moves = new Map();
const byWord = new Map();

for (const row of rows) {
  const before = oldImage(row);
  const after = productImage(row);
  if (remoteImage(row.imageUrl)) {
    withPhoto += 1;
    continue;
  }
  bump(newCounts, after);
  bump(oldCounts, before.src);
  if (before.src !== after) {
    changed += 1;
    bump(moves, `${label(before.src)} → ${label(after)}`);
    if (Object.values(OLD_PHOTOS).includes(before.src) && before.src !== OLD_PHOTOS.placeholder) fromBorrowed += 1;
  }
  if (before.word) {
    const key = `«${before.word}»(${before.where}) → ${label(before.src)}`;
    const entry = byWord.get(key) ?? { count: 0, samples: [] };
    entry.count += 1;
    if (entry.samples.length < SAMPLES) entry.samples.push({ row, after });
    byWord.set(key, entry);
  }
}

const noPhoto = rows.length - withPhoto;
const sorted = (map) => [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const pct = (n) => (noPhoto ? ` (${((n / noPhoto) * 100).toFixed(1)}%)` : "");

console.log(`입력: ${file} (${fmt(list.length)}줄${list.length === rows.length ? "" : `, 같은 상품 겹친 줄 ${fmt(list.length - rows.length)} 뺌`})`);
console.log(`전체 상품: ${fmt(rows.length)}`);
console.log(`실제 사진 있음: ${fmt(withPhoto)} — 바뀌지 않음`);
console.log(`사진 없음: ${fmt(noPhoto)}`);
console.log(`그림이 바뀌는 상품(예전 → 새): ${fmt(changed)}${pct(changed)}`);
console.log(`  그중 예전에 남의 사진(시약병·비커·마스크…)이던 상품: ${fmt(fromBorrowed)}`);
console.log(`«사진 준비 중»: 새 ${fmt(newCounts.get(NO_IMAGE) ?? 0)}${pct(newCounts.get(NO_IMAGE) ?? 0)} · 예전 ${fmt(oldCounts.get(NO_IMAGE) ?? 0)}`);
console.log(`선장품 선물상자: ${fmt(newCounts.get(SEONJANG_GIFT) ?? 0)}`);

console.log("\n새 규칙 — 그림별 상품 수(사진 없는 상품)");
for (const [src, n] of sorted(newCounts)) console.log(`  ${fmt(n).padStart(8)}  ${label(src)}`);

console.log("\n예전 규칙 — 그림별 상품 수(사진 없는 상품)");
for (const [src, n] of sorted(oldCounts)) console.log(`  ${fmt(n).padStart(8)}  ${label(src)}`);

console.log("\n바뀌는 길(예전 → 새), 많은 순");
for (const [move, n] of sorted(moves).slice(0, 40)) console.log(`  ${fmt(n).padStart(8)}  ${move}`);

console.log(`\n예전 규칙이 낱말로 사진을 고른 상품 — 낱말별 상품 수와 보기(최대 ${SAMPLES}개)`);
if (byWord.size === 0) console.log("  (없음)");
for (const [key, { count, samples }] of [...byWord.entries()].sort((a, b) => b[1].count - a[1].count)) {
  console.log(`  ${key}: ${fmt(count)}`);
  for (const { row, after } of samples) {
    const where = [row.categoryName, row.rootCategoryName].filter(Boolean).join(" / ") || "분류 없음";
    console.log(`    - ${row.name} [${where}] → ${label(after)}`);
  }
}

import { MANDATORY_LABELS } from "@/lib/mandatory";
import { mockupForCategory, normalizeCategory } from "@/lib/product-image";

/**
 * 분류 칩(몰 카테고리 레일) 아이콘 고르기 — 상품 그림(`product-image.ts`)과 같은 규칙이다(대표 2026-12-22).
 *
 * 이름이 **통째로 같을 때만** 고른다. 예전에는 글자가 들어 있기만 하면 골라서, «장우산/골프우산» 에 «산» 글자로
 * 실험실 아이콘이 붙었다. 모르는 이름은 중립 아이콘(상자)이다.
 *
 * 화면(`ShopCategoryFilter.tsx`)과 떼어 둔 것은 노드 시험(`category-icon.test.mjs`)이 JSX 없이 읽게 하려고다.
 */
export type CategoryIconVariant =
  | "grid"
  | "tag"
  | "mail"
  | "pencil"
  | "eraser"
  | "book"
  | "pen"
  | "magnet"
  | "ruler"
  | "clip"
  | "scissors"
  | "palette"
  | "lab"
  | "shield"
  | "box";

/** 모르는 이름의 아이콘 */
export const NEUTRAL_ICON: CategoryIconVariant = "box";

/** 의무구매 탭 이름(`Shop.tsx` 의 MANDATORY 와 같다) — 이 탭 아래 칩은 모두 제도 이름이다 */
export const MANDATORY_TAB = "의무구매";

/**
 * 세모 대분류 20개(items_v2_categories 최상위, 2026-08-18 기준) + 의무구매 탭 → 아이콘. 예전 표 그대로다.
 */
const ROOT_ICONS: Record<string, CategoryIconVariant> = {
  "실험/연구실": "lab",
  사무용품: "tag",
  필기구: "pen",
  사무기기: "book",
  "복사용지&지류용품": "mail",
  "화일/바인더": "book",
  "잉크/토너/드럼": "pen",
  "디자인문구/학용품": "pencil",
  "미술/화방용품": "palette",
  "도장/상패": "clip",
  "금고/사무용가구": "box",
  "산업/MRO자재": "shield",
  "디지털/가전": "box",
  "생활/주방": "scissors",
  "식품/건강": "box",
  "패션/뷰티": "palette",
  "취미/레저/계절": "palette",
  모바일쿠폰: "mail",
  선장품: "box",
  [MANDATORY_TAB]: "shield",
  기타: "box",
};

/** 목업 그림이 없지만 아이콘이 분명한 세분류(이름 그대로) */
const LEAF_ICONS: Record<string, CategoryIconVariant> = {
  "수정용품/지우개": "eraser",
  제도용품: "ruler",
  "자/데스크매트/펜꽂이/메모홀더/연필깎이/라벨기": "ruler",
};

/**
 * 세분류 목업(`product-image.ts` 의 표) → 아이콘. 아이콘 15가지로 그릴 수 있는 것만 적고, 나머지 목업은 중립 아이콘.
 */
const MOCKUP_ICONS: Readonly<Record<string, CategoryIconVariant>> = {
  badge: "tag",
  label: "tag",
  sign: "tag",
  sticky: "tag",
  binder: "book",
  clearfile: "book",
  clipboard: "book",
  notebook: "book",
  brush: "palette",
  paint: "palette",
  clip: "clip",
  stapler: "clip",
  envelope: "mail",
  paper: "mail",
  firstaid: "shield",
  mask: "shield",
  highlighter: "pen",
  marker: "pen",
  pen: "pen",
  penholder: "pen",
  toner: "pen",
  magnet: "magnet",
  pencil: "pencil",
  scissors: "scissors",
  cylinder: "lab",
  flask: "lab",
  pipette: "lab",
  reagent: "lab",
  syringe: "lab",
  vial: "lab",
};

const rootIcons = new Map(Object.entries(ROOT_ICONS).map(([name, icon]) => [normalizeCategory(name), icon] as const));
const leafIcons = new Map(Object.entries(LEAF_ICONS).map(([name, icon]) => [normalizeCategory(name), icon] as const));
const programLabels = new Set(Object.values(MANDATORY_LABELS));

/**
 * 칩 이름 하나의 아이콘. `parent` 는 지금 고른 대분류 탭 — 의무구매 탭 아래 칩(제도 이름)은 모두 방패다.
 */
export function iconForCategory(category: string, parent?: string): CategoryIconVariant {
  const name = category.trim();
  if (name === "전체") return "grid";
  if (parent === MANDATORY_TAB || programLabels.has(name)) return "shield";

  const key = normalizeCategory(name);
  const icon = rootIcons.get(key) ?? leafIcons.get(key);
  if (icon) return icon;

  const mockup = mockupForCategory(name);
  return (mockup ? MOCKUP_ICONS[mockup] : undefined) ?? NEUTRAL_ICON;
}

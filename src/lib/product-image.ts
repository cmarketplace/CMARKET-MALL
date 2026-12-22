/**
 * 상품 카드에 들어갈 이미지 한 장을 고른다 —
 * 실제 사진 → (선장품이면 선물상자) → 세분류 목업 그림 → 대분류 목업 그림(맞는 물건이 없는 대분류는 상자) → «사진 준비 중» 판.
 *
 * 대표 2026-12-21(FITI몰) «남의 사진·관계없는 사진 금지». FITI-MRO #21 과 같은 규칙·같은 그림이다.
 * 예전에는 분류·품명에 글자가 들어 있기만 하면 사진을 골라, 품명에 «컵» 이 든 종이컵에 비커 사진이 붙었다.
 * 그 사진 일곱 장은 출처 기록이 없거나 비영리 전용(cc-nc) 표시가 찍힌 남의 사진이라 지웠다.
 *
 * `semo-feed.ts` 에서 떼어 낸 것은 화면·네트워크 없이 단위 테스트로 순서를 고정하려고다
 * (`product-image.test.mjs`). 운영 카탈로그에서 그림이 몇 개 바뀌는지는 `scripts/count-fallback-images.mjs` 로 센다.
 */

/**
 * 피드 사진을 그대로 쓸 수 있는 호스트. `next.config.ts` 의 `images.remotePatterns` 와
 * **같이 움직여야 한다** — 한쪽만 늘리면 `_next/image` 가 400 을 내고 이미지가 통째로
 * 사라진다(그때는 아래 목업 그림으로 떨어지는 게 낫다).
 */
const ALLOWED_IMAGE_SOURCES: ReadonlyArray<{ host: string; pathPrefix: string }> = [
  { host: "image.officedepot.co.kr", pathPrefix: "/" },
  // 선장품·생활/주방 사진 3,340종(2026-10-21)이 우체국 B2B몰 사진이다. 빠져 있어 전부 대표 이미지로 떨어졌다.
  { host: "image.epost.go.kr", pathPrefix: "/btob/" },
  // 공급사가 «사진 고치기»로 올려 승인된 사진(세모 운영·스테이징 저장소의 공개 버킷)
  { host: "iznoxdtmpthtdjrzglsp.supabase.co", pathPrefix: "/storage/v1/object/public/" },
  { host: "ywujufqyvpxmboxvqvhs.supabase.co", pathPrefix: "/storage/v1/object/public/" },
];

/** 분류도 모르는 상품의 판. 사진이 아니라 «사진 준비 중» 이라고 적힌 그림이다. */
export const NO_IMAGE = "/images/no-image.svg";

/**
 * 우체국 선장품 — 실제 상품 사진이 없으면 «우체국 선물» 모양 그림 하나로 연다
 * (2026-09-07 결정, 10-03 대표 «하나로 맞춰»). 이 그림에도 «대표 이미지» 라고 적혀 있다.
 */
export const SEONJANG_GIFT = "/images/seonjang-gift.svg";

/**
 * 피드의 `imageUrl` 을 화면에 쓸 수 있는지 판정한다.
 *
 * 세모 쪽 값은 세 가지 상태로 온다 — 정상 URL / `null` / **빈 문자열**. 빈 문자열은
 * 운영 카탈로그에 실제로 존재하고(2026-08-18 기준 81행) `""` 를 그대로 넘기면
 * next/image 가 런타임 에러를 던지므로, 여기서 걸러 목업 그림으로 떨어뜨린다.
 */
export function remoteImage(imageUrl: string | null | undefined): string | null {
  const raw = imageUrl?.trim();
  if (!raw) return null;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null; // 상대경로·깨진 값
  }
  if (parsed.protocol !== "https:") return null;

  // 허용 호스트라도 경로가 next.config 의 pathname 밖이면 `_next/image` 가 400 을 낸다 → 같이 거른다
  return ALLOWED_IMAGE_SOURCES.some(
    (source) => parsed.hostname === source.host && parsed.pathname.startsWith(source.pathPrefix),
  )
    ? raw
    : null;
}

/**
 * 사진 없는 상품에 넣는 목업 그림(FITI 대표 2026-12-21 «kclmro처럼 목업사진을 넣자 좀 그럴싸하게»).
 *
 * `scripts/build-mockups.mjs` 로 직접 그린 그림이다. 모두 «대표 이미지» 라고 적혀 있어 손님이 상품 사진으로
 * 잘못 읽지 않는다. 키 = `public/images/mockup/<키>.svg`, 값 = 그 그림을 쓰는 세모 세분류 이름.
 *
 * **분류 이름이 통째로 같을 때만** 고른다. 글자가 들어 있기만 해도 고르면 «보관» 이 든 분류
 * (CD/DVD/케이스/보관함)에 비커 사진이 붙는 일이 다시 생긴다. 품명은 아예 보지 않는다.
 */
const MOCKUP_BY_CATEGORY: Record<string, readonly string[]> = {
  badge: ["명찰"],
  battery: ["건전지", "UPS/산업배터리"],
  bin: ["휴지통"],
  binder: ["바인더", "상장용품/방명록", "화일케이스", "특수화일/포트폴리오/도면화일", "명함철"],
  blocks: ["교육완구", "학습교구"],
  bottle: ["기능성음료", "쥬스/과즙음료", "탄산/청량음료", "생수/탄산수"],
  box: ["포장재", "파티용품/포장용품"],
  brush: ["붓", "서예용품"],
  cabinet: ["캐비닛/락커장", "금고", "사물함/서류함"],
  chair: ["사무용 의자", "다용도 의자"],
  clearfile: ["클리어화일", "종이화일", "다큐먼트화일", "포켓홀더/시스템화일/클립화일", "스프링화일", "쫄대화일"],
  clip: ["집게/크립/핀/책철"],
  clipboard: ["클립보드", "결재판/리포트화일"],
  coffee: ["커피", "와인/커피/기타"],
  disc: ["CD/DVD/케이스/보관함"],
  envelope: ["봉투/서식/장부"],
  firstaid: ["의약외품", "안전용품", "밴드"],
  flower: ["꽃배달", "화분/꽃배달/액자"],
  golf: ["골프용품", "골프공/세트"],
  highlighter: ["형광펜"],
  hook: ["부착걸이용품"],
  keyboard: ["키보드/마우스", "마우스패드", "pc주변기기"],
  label: ["OA라벨지", "견출지"],
  machine: ["플라스틱링제본기", "라미네이터(코팅기)", "열제본기", "와이어제본기", "라벨프린터", "세단기"],
  magnet: ["자석"],
  // 유성펜은 모나미 153 같은 유성 «볼펜» 이다 — 네임펜·마카와 따로 분류(대표 12-22, FITI 표와 다름)
  marker: ["네임펜", "유성마카", "보드마카"],
  mug: ["텀블러/머그/컵"],
  notebook: ["노트/수첩/다이어리", "캔버스/스케치북", "학용문구"],
  paint: ["물감/포스터컬러", "미술용품", "학용미술용품"],
  paper: ["복사용지", "전산용지", "컬러OA 용지", "컬러레이저 용지", "컬러색지", "포토용지", "잉크젯용지"],
  pen: ["다색볼펜", "수성펜", "유성펜", "중성펜", "다색중성펜", "파카", "쉐퍼/플래티넘", "라미", "워터맨"],
  pencil: ["연필", "샤프/샤프심", "색연필/마카/파스텔", "제도용품"],
  penholder: ["자/데스크매트/펜꽂이/메모홀더/연필깎이/라벨기", "데스크용품"],
  powerstrip: ["케이블/멀티탭", "공유기/랜카드/허브", "USB허브"],
  scissors: ["칼/가위", "칼/가위/조리도구"],
  sign: ["POP꽂이/표지판"],
  snack: ["과자/빵/떡", "간편조리식품", "견과류", "밀가루/믹스류"],
  spray: ["청소용품", "세탁세제", "방향방충방습", "방향제/탈취제", "행주/수세미", "세차/관리용품"],
  stamp: ["도장/고무인", "인주/스탬프/잉크"],
  stapler: ["스테플러/펀치", "천공기"],
  sticky: ["점착메모지/플래그"],
  table: ["회의용 테이블/강의용 책상", "데스크/서랍"],
  tape: ["풀/접착제/테이프/컷터기"],
  tea: ["차/전통음료"],
  tissue: ["화장지", "물티슈", "위생용품"],
  toner: ["잉크/토너/드럼"],
  toolbox: ["수공구", "공구세트", "철물/DIY 보수", "줄자"],
  tray: ["서류받침/책꽂이/서류꽂이", "독서대/케이스", "모니터클립/북스탠드", "수납정리용품"],
  usb: ["저장장치", "USB메모리", "플래쉬 메모리카드", "멀티 카드리더기"],
  whiteboard: ["화이트보드/보드용품/게시판"],

  // ── 세모네모만: 실험/연구실(FITI몰에는 없는 대분류). 세모 분류 «실험/연구실 > 시약/물질 · 초자류 > …».
  //    시험기기·시편·실험동물은 한 가지 물건으로 그릴 수 없어 대분류의 상자로 둔다.
  cylinder: ["실린더"],
  flask: ["초자류"],
  pipette: ["피펫"],
  reagent: ["시약/물질"],
  syringe: ["주사기", "실린지"],
  vial: ["바이알"],

  // ── 세모네모만: 생활/주방(대표 12-22). 운영 c-point 에서 사진 없이 상자로 떨어지던 6,019개 가운데 많은 세분류부터.
  //    FITI 표와 다른 곳: «밀폐/보관용기» 는 상자 → 밀폐용기, «밴드» 는 구급함(firstaid), «위생용품» 은 휴지(tissue).
  container: ["밀폐/보관용기"],
  detergent: ["주방세제"],
  dishes: ["식기/접시", "수저"],
  disposable: ["일회용품/용기"],
  gift: ["기프트세트", "캐릭터/선물세트"],
  gloves: ["위생백/롤백/위생장갑", "고무장갑"],
  mask: ["마스크/방역용품"],
  pan: ["후라이팬/궁중팬/그릴팬"],
  pot: ["냄비/솥"],
  pump: ["바디케어", "헤어케어", "샴푸", "핸드/풋케어"],
  toothbrush: ["구강위생용품"],
  towel: ["일반/호텔타올", "이불/담요", "베개/쿠션/베개커버"],
};

/**
 * 세분류가 위에 없을 때 — 대분류마다 하나. 한 가지 물건으로 통하는 대분류(필기구 → 펜)만 그 물건을 쓰고,
 * 이것저것 섞인 대분류(생활/주방 …)는 상자다. 슬리퍼에 머그컵이 붙는 것도 관계없는 사진과 같다.
 * 여기도 없으면 «사진 준비 중» 판이다. 선장품은 위의 선물상자가 먼저 받는다.
 */
const MOCKUP_BY_ROOT: Record<string, string> = {
  "금고/사무용가구": "box",
  기타: "box",
  "도장/상패": "stamp",
  "디자인문구/학용품": "notebook",
  "디지털/가전": "box",
  "미술/화방용품": "paint",
  "복사용지&지류용품": "paper",
  사무기기: "box",
  사무용품: "box",
  "산업/MRO자재": "box",
  "생활/주방": "box",
  "식품/건강": "box",
  "잉크/토너/드럼": "toner",
  모바일쿠폰: "envelope",
  "취미/레저/계절": "box",
  "패션/뷰티": "box",
  필기구: "pen",
  "화일/바인더": "binder",
  // 세모네모만 — 시약·초자·기기·시편이 섞인 대분류
  "실험/연구실": "box",
};

/** 분류 이름 비교용 — 공백·`/`·`·`·`&` 를 걷고 영문은 소문자로. «생활·주방» = «생활/주방». */
export function normalizeCategory(name: string | null | undefined): string {
  return (name ?? "").replace(/[\s/·&]/g, "").toLowerCase();
}

const SEONJANG = normalizeCategory("선장품");

const mockupByCategory = new Map(
  Object.entries(MOCKUP_BY_CATEGORY).flatMap(([mockup, names]) =>
    names.map((name) => [normalizeCategory(name), mockup] as const),
  ),
);
const mockupByRoot = new Map(
  Object.entries(MOCKUP_BY_ROOT).map(([name, mockup]) => [normalizeCategory(name), mockup] as const),
);

/**
 * 세분류 이름 하나의 목업 키(`public/images/mockup/<키>.svg`) — 이름이 통째로 같을 때만, 없으면 `null`.
 * 분류 칩 아이콘(`category-icon.ts`)도 이 표를 같이 쓴다.
 */
export function mockupForCategory(categoryName: string | null | undefined): string | null {
  return mockupByCategory.get(normalizeCategory(categoryName)) ?? null;
}

/** 피드 한 줄의 이미지 — 피드가 준 실제 사진이 언제나 먼저다. */
export function productImage(row: {
  imageUrl?: string | null;
  categoryName?: string | null;
  rootCategoryName?: string | null;
  /** 받기만 하고 보지 않는다 — 품명 글자로는 그림을 고르지 않는다(부르는 쪽이 피드 한 줄을 그대로 넘긴다). */
  name?: string | null;
}): string {
  const photo = remoteImage(row.imageUrl);
  if (photo) return photo;

  const category = normalizeCategory(row.categoryName);
  const root = normalizeCategory(row.rootCategoryName);

  // 선장품은 세분류가 무엇이든 선물상자 하나 — 품명·세분류(치약·세제·휴지…)로 흩어지지 않게.
  if (root === SEONJANG || category === SEONJANG) return SEONJANG_GIFT;

  const mockup = mockupForCategory(row.categoryName) ?? mockupByRoot.get(root);
  return mockup ? `/images/mockup/${mockup}.svg` : NO_IMAGE;
}

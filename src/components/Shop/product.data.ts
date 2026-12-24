import type { SocialProof } from "@/lib/reaction-types";

/** 수량 구간 단가 — «10개부터 23,200원» 한 줄. `minQuantity` 오름차순으로 둔다. */
export interface PriceTier {
  minQuantity: number;
  price: number;
  /** 이 구간의 부가세 포함 단가(세모 `grossPrice`). 없으면 null/없음 — 그때는 `price` 로 계산한다. */
  grossPrice?: number | null;
  /**
   * 이 구간의 과세 구분. 공급사 계정용 익명 오퍼(`viewer-mask.ts`)가 «그 구간을 이긴 업체» 의 값을 싣는다.
   * 없으면(undefined) 오퍼의 과세 구분을 쓴다.
   */
  taxCategory?: TaxCategory | null;
}

/** 업체 배송조건 유형(`lib/shipping-policy.ts`) */
export type ShippingPolicyType = "FREE" | "FIXED" | "FREE_OVER" | "PER_QUANTITY";

/** 세모 과세 구분. EXEMPT·ZERO_RATED 는 부가세 0 이다. */
export type TaxCategory = "TAXABLE" | "EXEMPT" | "ZERO_RATED";

/**
 * 이 상품을 대는 곳 하나의 값.
 *
 * 예전 피드는 공급사를 끝까지 숨겼다(«공급처 1·2·3»). 2026-09-07 결정으로 몰이 공급사별
 * 단가를 **로그인한 손님에게는 실명으로** 보여 주고, 손님이 «씨마켓 안전결제 / 공급사
 * 직접 구매» 를 고른다. 그래서 공급사 축이 이 모양에 들어왔다.
 *
 * 세모 피드가 아직 안 내려주는 값은 전부 `null`/빈 배열이다 — 화면은 값이 있는 것만
 * 그린다(없는 값을 기본 문구로 채우면 «세모가 준 값» 과 «몰이 지어낸 값» 이 안 갈린다).
 */
export interface CatalogOffer {
  offerId: string;
  /** 수량 1 기준 단가(공급가액). 구간 단가는 `tiers` 로 내려간다. */
  price: number;
  /**
   * 업체가 정한 부가세 포함 단가(세모 `grossPrice`, 정수). 있으면 장바구니 합계는 이 값으로 계산한다 —
   * `price` 는 이 값을 1.1 로 나눠 반올림한 표시값이라 수량을 곱하면 원 단위가 어긋난다(`cart-amounts.ts`).
   * 선택 필드 — 세모가 아직 안 주거나 옛 장바구니 줄에는 없다.
   */
  grossPrice?: number | null;
  /** 과세 구분. 없으면 과세로 본다. */
  taxCategory?: TaxCategory | null;
  /** 세모가 매긴 순위. 1 = 최저가. 동점은 offerId 순 — 세모 `storefront_catalog` 뷰와 같은 규칙. */
  priceRank: number;
  /** 공급사 식별자. 비로그인·미제공이면 null — 그때는 장바구니 «업체 최소화» 가 성립하지 않는다. */
  supplierId: string | null;
  supplierName: string | null;
  /** 납품 리드타임(영업일). */
  leadDays: number | null;
  minQuantity: number | null;
  /** 수량 구간 단가. 비면 `price` 한 값이다. */
  tiers: PriceTier[];
  /** 최근 6개월 단가 추이(월별, 오래된 것부터). 비면 추이 칸을 그리지 않는다. */
  trend: number[];
  /** 세모 공급자 신뢰도 점수(0~100). 화면에는 보이지 않는다 — 손님에게는 `trustPercentile` 만 보인다(대표 12-21). */
  trustScore: number | null;
  /**
   * 세모 공급자 신뢰 상위 N%(1·5·10·15·20·30). null 은 하위 70%·점수 없음·세모가 아직 안 보냄 — 그때는 아무것도
   * 띄우지 않는다.
   */
  trustPercentile: number | null;
  /**
   * 이 업체가 이 물품에 적은 유의사항(세모 #2265, 예: «주문 제작이라 반품이 안 됩니다»). 업체가 직접 쓴 글이라 업체를 알 수 있는
   * 말이 들어 있을 수 있다 — 실명을 가리는 손님에게는 싣지 않는다(`viewer-mask.ts` 가 오퍼를 접을 때 빠진다).
   * 세모가 안 보내면 없거나 null 이고 화면에 아무것도 그리지 않는다.
   */
  supplierNotice?: string | null;
  /** 최근 6개월 씨마켓 공고 낙찰 건수. */
  recentAwards: number | null;
  /** 이 공급사가 «직접 구매» 경로를 받는가. 아니면 안전결제 전용이다. */
  directPurchase: boolean;
  /** 배송비(공급가액, 부가세 별도). null 이면 배송조건 없음(배송비 0) — `shipping-policy.ts`. */
  shippingFee: number | null;
  /**
   * 이 금액 이상이면 배송비 면제 — **손님이 보는 포함가 기준**(묶음 상품 결제 금액 합, 2026-12-19 CTO 창과 맞춤).
   * null 이면 기준 없음.
   */
  freeShippingOver: number | null;
  /** 업체 배송조건 번호 — «업체 + 이 값» 이 같은 줄끼리 배송비를 한 번 받는다(묶음배송). 선택 필드 — 옛 피드·장바구니 줄에는 없다 */
  shippingPolicyId?: string | null;
  /** 배송조건 유형. 없으면 값으로 정한다(`shippingPolicyTypeOf`) */
  shippingPolicyType?: ShippingPolicyType | null;
  /** 수량별 배송비 — ⌈묶음 수량 합 ÷ every⌉ × fee(공급가액). `feeGross` 가 있으면 그 포함가로 */
  shippingPerQuantity?: { every: number; fee: number; feeGross?: number | null } | null;
  /** 단순 변심 반품비(편도, 공급가액). 불량·오배송은 받지 않는다 */
  returnFee?: number | null;
  /** 처음 배송이 무료였을 때의 단순 변심 반품비(공급가액). 비면 `returnFee` 와 같다 */
  returnFeeFreeShipping?: number | null;
  /**
   * 부가세 포함가로 정한 배송비·반품비(대표 2026-12-19 «기본 배송비 3,000원은 부가세 포함»). 있으면 이 값을 그대로
   * 보이고 계산에 쓴다(`shipping-policy.ts`) — 세모는 옛 공급가액 칸에도 역산 값(3,000 → 2,727)을 함께 싣는다.
   */
  shippingFeeGross?: number | null;
  returnFeeGross?: number | null;
  returnFeeFreeShippingGross?: number | null;
  /** 이 판매처의 업체 단위 의무구매 제도. 선택 필드 — 장바구니에 남은 옛 줄 대비 */
  programs?: string[];
  /**
   * «링크로 바로 사기» 오퍼면 가격 근거(인터넷 판매가·배송비·읽은 시각). 있으면 단가가 수량에 따라 다르다
   * (심부름값이 줄당 한 번 — `config/link-errand.ts` `quoteLinkPrice`). 선택 필드 — 옛 장바구니 줄에는 없다.
   */
  link?: LinkOfferBasis;
}

/** 링크 오퍼의 가격 근거 — 세모 `link-items/basis` 응답과 같은 모양(필요한 것만) */
export interface LinkOfferBasis {
  offeringId: string;
  url: string;
  shopName: string;
  /** 인터넷 판매가(개당, 부가세 포함) */
  linkPrice: number;
  /** 인터넷 배송비(부가세 포함) */
  shipping: number;
  errandFee: number;
  /** 'jsonld' | 'meta' | 'naver_api' | 'customer'(손님이 적은 값 — 구매 전 확인) */
  priceMethod: string | null;
  readAt: string | null;
  /** 몰 가격 축 */
  includeVat: boolean;
}

/**
 * 시장 기준값 — 씨마켓 공고 실거래(낙찰가)에서 온다.
 *
 * 몰 가격이 «시장 어디쯤인지» 를 말해 주는 유일한 축이다. 세모 가격밴드 배치가 채운 값을
 * 피드가 내려줄 때만 있고, 없으면 밴드에 기준선을 그리지 않는다.
 */
export interface MarketBenchmark {
  /** 최근 낙찰가 중앙값(공급가액 단가). */
  medianPrice: number;
  sampleCount: number;
  windowDays: number;
  /** 기준일 YYYY-MM-DD. 숫자 옆에 반드시 붙인다. */
  asOf: string;
}

/**
 * 물품 등록 정보(세모 #2265) — 추가 사진·상세 이미지·상세 설명·유의사항. 상세 화면에서만 쓴다(`item-listing.ts`).
 * 값이 없는 칸은 빈 배열·빈 글이다.
 */
export interface ProductListing {
  /** 대표 사진 말고 더 있는 사진(순서대로) */
  extraImages: string[];
  /** 상세 이미지 — 세로로 이어 붙여 보인다 */
  detailImages: string[];
  /** 상세 설명 — HTML 이 아닌 일반 글(줄바꿈만 살린다) */
  description: string;
  /** 어느 업체에서 사든 같은 유의사항 */
  notice: string;
}

export interface Product {
  id: string;
  name: string;
  codeLabel: string;
  code: string;
  basePrice: number;
  /** `basePrice` 오퍼의 부가세 포함 단가(세모 `grossPrice`). 선택 필드 — `CatalogOffer.grossPrice` 참고 */
  grossPrice?: number | null;
  /** 과세 구분. 없으면 과세로 본다. 선택 필드 — 장바구니에 남은 옛 줄 대비 */
  taxCategory?: TaxCategory | null;
  img: string;
  /** 말단 카테고리 이름. 카드·상세에 그대로 노출한다(예: 「명찰」). */
  tag: string;
  /**
   * 세모 카테고리 계층의 최상위(대분류). 예: 「사무용품」, 「실험/연구실」.
   *
   * 피드가 아직 안 내려주면 빈 문자열이다 — 그 경우 화면은 기존 규칙으로 되돌아간다.
   */
  categoryGroup: string;
  desc: string;
  manufacturer: string;
  brand: string;
  unit: string;
  spec1: string;
  spec2: string;
  spec3: string;
  /**
   * 카드에 보일 규격 한 줄(이름에 이미 있는 규격은 뺌, `product-spec.ts`).
   * 선택 필드인 이유: 장바구니가 localStorage 에 상품을 통째로 저장해 이 필드 전의 줄이 남아 있다.
   */
  specLabel?: string;
  /** 의무구매 제도 코드(법적 구매, `lib/mandatory.ts`). 선택 필드 — 장바구니에 남은 옛 줄 대비 */
  mandatoryPrograms?: string[];
  features: string[];
  /**
   * 이 상품을 대는 곳의 수.
   *
   * 2 이상이면 `basePrice` 는 그중 **최저가**다. 목록에서는 이 수만 보이고, 실제 값은
   * 상세·장바구니에서 `offers` 로 받는다.
   */
  offerCount: number;
  /** 말단 카테고리 id. 추천 상품을 같은 카테고리에서만 뽑는 데 쓴다 */
  categoryId: string;
  /** 가장 비싼 오퍼. «최대 N원 절약» 문구에만 쓴다 */
  maxPrice: number | null;
  /**
   * 공급사별 값. **목록에서는 비어 있고** 상세·장바구니(`ids=`)에서만 채워진다 —
   * 목록 120건마다 오퍼를 딸려 보내면 피드 호출이 121번이 된다.
   *
   * 선택 필드인 이유: 장바구니가 localStorage 에 상품을 통째로 저장하므로, 이 필드가 생기기
   * 전에 담긴 줄이 남아 있다. 읽는 쪽은 언제나 `product.offers ?? []` 로 본다.
   */
  offers?: CatalogOffer[];
  benchmark?: MarketBenchmark | null;
  /** 공급사 실명이 가려진 채 내려왔는가(비로그인). 화면이 «로그인하면 보입니다» 를 띄우는 근거. */
  namesMasked?: boolean;
  /** MD 큐레이션 순위. 값이 있는 상품만 «MD 픽» 에 오른다. */
  mdRank?: number | null;
  /** 최근 90일 공공기관 주문 건수. 정렬 축으로만 쓴다. */
  popularity?: number | null;
  /**
   * «대학 5곳이 최근 30일 재구매» — 반응 스위치(`SHOP_REACTIONS`)가 켜졌을 때만 서버가 붙인다.
   * 실제 발주기관 주문만 세고 2곳 미만이면 세모가 주지 않는다(가짜·부풀린 숫자 금지).
   */
  socialProof?: SocialProof | null;
  /**
   * 직접 계약을 받는 업체만으로 본 목록 값(발주기관용, 대표 2026-12-22) — 목록 줄에는 오퍼가 없어 세모가 미리 셈해 실어야 한다.
   * 세모가 아직 안 보낸다(그동안 몰은 `basePrice` 를 그대로 쓴다 — 지금 세모는 «직접 구매» 원천이 없어 모든 오퍼가 받는 것으로
   * 나가므로 `basePrice` 가 곧 그 값이다). 예시 카탈로그는 자기 오퍼로 채운다. 읽는 곳은 `direct-offers.ts` `forDirectViewer` 뿐이다.
   */
  directOfferCount?: number | null;
  /** 직접 계약을 받는 업체 중 최저가(공급가액 축, `basePrice` 와 같은 뜻) */
  directPrice?: number | null;
  /** 그 오퍼의 부가세 포함가(`grossPrice` 와 같은 뜻) */
  directGrossPrice?: number | null;
  /** 직접 계약을 받는 업체 중 최고가(`maxPrice` 와 같은 뜻) */
  directMaxPrice?: number | null;
  /**
   * 물품 등록 정보. **상세 화면에서만** 채워진다 — 세모가 상품 하나를 볼 때만 싣고, 장바구니에 담을 때는 뗀다(`withoutListing`).
   * 없으면 화면이 지금 그대로다.
   */
  listing?: ProductListing | null;
  /** 발주기관에게 — 파는 업체가 모두 직접 계약을 받지 않는다. 값 대신 «직접 계약 업체 없음» 을 보이고 가격순 맨 뒤로(`forDirectViewer`) */
  directUnavailable?: boolean;
}

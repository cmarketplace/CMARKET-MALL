/**
 * 주문의 모양과 상태 어휘 — **클라이언트에서도 쓸 수 있는 부분**만 모았다.
 * (FITI 포인트몰과 같은 분리 — 서버 전용 `orders.ts` 가 타입까지 갖고 있으면
 * 화면이 타입을 가져오는 순간 서버 코드가 번들에 딸려 들어간다.)
 *
 * ## 주문 경로는 고객 유형이 정한다 (2026-12-16 대표 결정 «발주기관은 업체와 직접 계약만») · 가격은 같다 (D3)
 *
 *   SAFE   씨마켓 안전결제 — 씨마켓이 대금을 받아 공급사에 정산한다. 계약 상대 1곳,
 *          세금계산서 1장(씨마켓 발행). **기업 고객**(공급기업·직원)의 유일한 경로다.
 *          엔씨하이는 이 거래에서 돈을 받지 않고 플랫폼 수수료만 씨마켓에 별도 청구한다.
 *   DIRECT 공급사 직접 구매 — 공급사와 직접 계약한다. 주문서·계약·계산서·결제가 공급사
 *          수만큼이고, 결제는 공급사별 세금계산서 후불뿐이다. **발주기관**의 유일한 경로다(`orderRouteFor`).
 *
 * 12-16 전에는 발주기관이 둘 중에 골랐다(안전결제면 후불·카드·포인트). 그때 선 안전결제 주문이 원장에 남아 있어
 * SAFE 문구는 발주기관의 주문 내역·영수증에도 여전히 쓰인다. 새 주문은 몰 주문 API 가 DIRECT·후불만 받는다
 * (`institutionOrderTerms`).
 *
 * ## 고객 유형 두 가지 (2026-09-14 대표 결정 D1·D2·D5)
 *
 *   INSTITUTION 발주기관(씨마켓 BUYER). 공급사 직접 구매·공급사별 세금계산서 후불만(12-16)이고, 장바구니에서 고른
 *               업체 조합(최저가·업체 최소화·직접 고르기)대로 공급사가 배정된다.
 *   COMPANY     공급기업(씨마켓 SUPPLIER 가 고객으로 구매). 안전결제만, 카드·포인트 선불만,
 *               공급사 선택 없음 — 세모가 **무조건 최저가** 오퍼로 확정하고 거래 형태를
 *               «씨마켓 구매대행»(CMARKET_AGENCY)으로 남긴다. 공급사 화면의 거래 상대는 씨마켓이다.
 *               씨마켓 직원(EMPLOYEE)도 여기다(2026-09-16 대표 결정 — 기관이 아니므로 기업과 같이 선불만).
 *               직원은 소속 회원의 카드·포인트로 결제하고, 세모 응답의 `customerType` 도 COMPANY 로 온다.
 *               보기 등급(`shop-auth.ts` `viewerTierOf`)과는 별개의 축이다.
 *
 * 이 규칙의 정본은 세모 `open-mall-order-terms.ts` 다. 화면은 같은 표를 여기(`allowedPaymentMethods`)
 * 에 두고 **미리 거른다** — 서버가 400 으로 거절할 조합을 화면이 보여 주면 담당자는 «되는 줄 알고
 * 눌렀다가 막히는» 경험을 한다. 서버가 최종 판정이고 화면은 그 예고편이다.
 *
 * ## 상태
 *
 *   PLACED → MATCHED(공급사 수락 대기) → CONTRACTED(공급사 수락) → SHIPPING → DELIVERED
 *   → INSPECTED(구매확정) → SETTLED · 어디서든 CANCELED
 *
 * 어휘를 미리 다 두는 이유: 상태 집합을 나중에 늘리면 그 값을 읽던 화면 조건절이 **에러
 * 없이 조용히** 빠뜨린다(KCL 재검수에서 확인된 사고 유형). 세모가 모르는 값을 보내도
 * 화면이 비지 않게 `orderStatusLabel()` 은 원문으로 떨어진다.
 */

export type OrderStatus =
  | "PLACED"
  | "MATCHED"
  | "CONTRACTED"
  | "SHIPPING"
  | "DELIVERED"
  | "INSPECTED"
  | "INVOICED"
  | "SETTLED"
  | "CANCELED";

export type OrderRoute = "SAFE" | "DIRECT";

export type PaymentMethod = "TAX_INVOICE" | "CARD" | "POINT";

export type CustomerType = "INSTITUTION" | "COMPANY";

/** SUPPLIER_DIRECT = 공급사가 판다(안전결제면 수납·정산만 씨마켓) · CMARKET_AGENCY = 씨마켓 구매대행(최저가 고정). */
export type DealType = "SUPPLIER_DIRECT" | "CMARKET_AGENCY";

export const ORDER_ROUTE_LABEL: Record<OrderRoute, string> = {
  SAFE: "씨마켓 안전결제",
  DIRECT: "공급사 직접 구매",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  TAX_INVOICE: "세금계산서 후불",
  CARD: "법인카드 · 씨마켓 결제창",
  POINT: "씨마켓 포인트",
};

export const CUSTOMER_TYPE_LABEL: Record<CustomerType, string> = {
  INSTITUTION: "발주기관",
  COMPANY: "공급기업",
};

export const DEAL_TYPE_LABEL: Record<DealType, string> = {
  SUPPLIER_DIRECT: "공급사 판매",
  CMARKET_AGENCY: "씨마켓 구매대행",
};

/** 주문 시점에 돈이 나가는 수단. 후불(세금계산서)만 «지금 결제 없음» 이다. */
export function isPrepaid(method: PaymentMethod | null | undefined): boolean {
  return method === "CARD" || method === "POINT";
}

/**
 * 고객 유형 × 경로 → 고를 수 있는 결제수단. **세모 서버 규칙의 사본**이다(D2).
 *
 *   발주기관 · 안전결제  세금계산서 후불 · 카드 · 포인트
 *   발주기관 · 직접 구매  세금계산서 후불만 (카드·포인트는 씨마켓이 받는 안전결제에만 있다)
 *   공급기업 · 안전결제  카드 · 포인트 (후불 불가, 직접 구매 불가)
 *
 * 순서가 곧 화면 순서이고 첫 번째가 기본 선택이다.
 */
export function allowedPaymentMethods(customerType: CustomerType, route: OrderRoute): PaymentMethod[] {
  if (customerType === "COMPANY") return ["CARD", "POINT"];
  if (route === "DIRECT") return ["TAX_INVOICE"];
  return ["TAX_INVOICE", "CARD", "POINT"];
}

/** 공급기업은 안전결제뿐 — 경로 선택 자체가 없다. */
export function allowedRoutes(customerType: CustomerType): OrderRoute[] {
  // 발주기관도 고르지 않는다(대표 2026-12-16) — 공급사 직접 구매 하나다.
  return [orderRouteFor(customerType)];
}

/**
 * 주문 경로 — 손님이 고르지 않는다(대표 2026-12-16). 발주기관은 공급사와 직접 계약(DIRECT)하고,
 * 기업(공급기업·직원)은 씨마켓 안전결제(SAFE)다. 결제 화면·주문 API·견적서가 이 값 하나를 쓴다.
 */
export function orderRouteFor(customerType: CustomerType): OrderRoute {
  return customerType === "COMPANY" ? "SAFE" : "DIRECT";
}

/** 발주기관이 안전결제·카드·포인트를 보낸 주문(12-16 전에 열어 둔 화면)에 돌려주는 말. */
export const INSTITUTION_DIRECT_ONLY_MESSAGE =
  "발주기관 주문은 공급사와 직접 계약하고, 대금은 공급사마다 세금계산서로 후불 결제합니다. 씨마켓 안전결제·카드·포인트로는 주문할 수 없습니다. 화면을 새로고침한 뒤 다시 주문해 주세요.";

/**
 * 발주기관 주문의 경로·결제수단 — 공급사 직접 구매 + 세금계산서 후불 하나뿐이다(대표 2026-12-16).
 *
 * 경로는 반드시 DIRECT 여야 한다(비우면 옛 규칙에서는 안전결제였다). 결제수단은 비우거나 후불만 받는다.
 * 그 밖의 조합은 조용히 바꿔 받지 않고 문구를 돌려준다 — 바꿔 받으면 손님이 본 계약 상대·결제와 다른 주문이 선다.
 * 몰 주문 API(`/api/shop/orders`)와 키 없는 스텁이 이 함수로 거른다. 세모도 같은 판정을 하도록 뒤따라 고친다.
 */
export function institutionOrderTerms(
  rawRoute: unknown,
  rawMethod: unknown,
): { route: "DIRECT"; paymentMethod: "TAX_INVOICE" } | string {
  if (rawRoute !== "DIRECT") return INSTITUTION_DIRECT_ONLY_MESSAGE;
  if (rawMethod !== undefined && rawMethod !== null && rawMethod !== "TAX_INVOICE") return INSTITUTION_DIRECT_ONLY_MESSAGE;
  return { route: "DIRECT", paymentMethod: "TAX_INVOICE" };
}

/** 취소를 받아 주는 상태. 공급사가 수락(CONTRACTED)한 뒤에는 관리자 개입 경로다. */
export const CANCELABLE_STATUSES: readonly OrderStatus[] = ["PLACED", "MATCHED"];

export interface OrderItem {
  seq: number;
  itemId: string;
  name: string;
  spec: string | null;
  unit: string | null;
  quantity: number;
  /**
   * 주문서의 단가. 보통 공급가액(부가세 별도)이고, `priceIncludesVat` 이면 업체가 정한 부가세 포함가다 —
   * 세모가 그 줄을 포함가로 계산했을 때(`priceTaxType` INCLUSIVE). 화면은 그 표시를 붙여 그린다.
   */
  unitPrice: number;
  /** 단가가 부가세 포함가인가. 선택 — 옛 주문·스텁은 없다(= 별도). */
  priceIncludesVat?: boolean;
  /** 면세·영세 줄. 선택 — 옛 주문은 없다. */
  taxFree?: boolean;
  /** 세모가 확정한 오퍼(세모 어휘로는 offeringId). 옛 주문은 null. */
  offerId: string | null;
  supplierName: string | null;
}

/** 주문자가 직접 적는 배송지 — 이 몰은 모두 개방이라 고정 사업장 목록이 없다. */
export interface OrderShipTo {
  name: string;
  zip: string;
  address: string;
  tel: string | null;
}

/**
 * 결제창 재료 — 그 주문자의 씨마켓 저장카드와 포인트 잔액.
 * 세모 `StorefrontPaymentOptionsDto` 와 같은 모양(돈의 정본은 씨마켓, 세모는 옮겨 줄 뿐).
 */
export interface PaymentCard {
  /** 씨마켓 저장카드 id — 주문의 `payment.cardId` 로 보낸다. */
  id: number;
  cardNickname: string;
  maskedCardNumber: string;
  /** 결제 확인 비밀번호(숫자 6자리)가 걸린 카드 — 주문 때 `payment.cardPassword` 가 필요하다. */
  requiresPassword: boolean;
}

export interface PaymentPoints {
  /** 몰 결제에 쓸 수 있는 포인트 합(보너스+충전+판매대금). */
  balance: number;
  bonusBalance: number;
  paidBalance: number;
  settlementBalance: number;
}

export interface PaymentOptions {
  cards: PaymentCard[];
  points: PaymentPoints;
}

/** 카드 결제 입력 — 결제창에서 고른 카드(+잠금 카드면 비밀번호). 몰은 저장·로그하지 않고 세모로 넘긴다. */
export interface OrderPaymentInput {
  cardId: number;
  cardPassword?: string;
}

export interface StorefrontOrder {
  /** 주문번호(세모 구매번호). 키 없는 로컬은 스텁 채번. */
  orderNo: string;
  status: OrderStatus;
  /** 주문자 신원 키(씨마켓 sub). 세션에서만 온다. */
  memberId: string;
  /** 발주기관 / 공급기업. 세모가 주문자 역할로 정한다. 옛 주문은 null. */
  customerType: CustomerType | null;
  /** 공급사 판매 / 씨마켓 구매대행. 옛 주문은 null. */
  dealType: DealType | null;
  route: OrderRoute;
  paymentMethod: PaymentMethod | null;
  /** 이 주문의 근거 견적서. 없으면 장바구니에서 바로 낸 주문이다. */
  quoteNo: string | null;
  shipToName: string;
  shipToZip: string;
  shipToAddress: string;
  shipToTel: string | null;
  /** 공급가액 합 */
  totalSupply: number;
  /** 배송비 합 */
  totalShipping: number;
  /** 배송비의 면세 몫(공급가액) — 배송 묶음에 면세 상품만 있으면 전부, 섞이면 비율로 나눈 나머지(`shipping-policy.ts`). 없으면 줄이 모두 면세일 때만 전부 */
  shippingTaxFree?: number | null;
  /** 손님이 내는 배송비(부가세 포함) — 포함가 축 배송비 그대로 + 공급가액 축 과세 몫과 그 부가세 + 면세 몫. 없으면(옛 주문) 공급가액에서 셈 */
  shippingPayable?: number | null;
  /** 부가세 — 과세 합계에서 한 번만 분리한 값 */
  totalVat: number;
  /** 결제 금액. 선불이면 이미 결제된 값, 후불이면 배송완료 후 청구되는 값. */
  totalPayable: number;
  /** 이 주문에 얽힌 공급사 수 = 직접 구매 시 계약·계산서 수 */
  supplierCount: number;
  canceledAt: string | null;
  createdAt: string;
  items: OrderItem[];
  /**
   * 업체 몫마다 한 줄(세모 data-47). **없으면(옛 세모) 몫 없는 한 주문 화면으로 그린다** — `order-parts.ts`.
   * 거절·취소된 몫도 들어 있다(그 품목은 `items` 에 이미 없다 — `declinedParts` 가 품목을 싣는다).
   */
  supplierParts?: SupplierPart[] | null;
  /** 송장 — 주문 한 건 조회에만 실린다(목록에는 없다). 없으면 undefined. */
  shipments?: OrderShipment[] | null;
  /** 업체가 거절해 빠진 몫(세모 #2224) — 돌려준 금액·환불 상태·그 품목. */
  declinedParts?: DeclinedPart[] | null;
}

export interface OrderListPage {
  orders: StorefrontOrder[];
  total: number;
}

/** 상태 → 화면 문구. 한 곳에 모아 목록·상세·영수증이 다른 말을 하지 않게 한다. */
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "접수됨",
  MATCHED: "공급사 수락 대기",
  CONTRACTED: "공급사 수락",
  SHIPPING: "배송중",
  DELIVERED: "배송완료",
  INSPECTED: "구매확정",
  INVOICED: "결제·계산서 진행",
  SETTLED: "거래 완료",
  CANCELED: "취소됨",
};

/**
 * 세모가 보낸 상태 문자열의 화면 문구. 모르는 값이면 **원문 그대로** — 빈 칸을 그리면
 * 담당자는 «상태가 사라졌다» 로 읽는다(KCL 재검수 사고 유형).
 */
export function orderStatusLabel(status: string): string {
  return (ORDER_STATUS_LABEL as Record<string, string | undefined>)[status] ?? status;
}

/** 그 상태에서 「지금 무슨 일이 일어나고 있나」. */
export const ORDER_STATUS_HINT: Partial<Record<OrderStatus, string>> = {
  PLACED: "접수되었습니다. 곧 공급사에게 전달됩니다.",
  MATCHED: "공급사에게 주문이 전달되었습니다. 공급사가 수락하면 출고가 시작됩니다.",
  CONTRACTED: "공급사가 주문을 수락했습니다. 출고를 준비합니다.",
  SHIPPING: "물건이 오고 있습니다. 공급사별로 따로 도착할 수 있습니다.",
  // 몰에는 구매확정 단추가 없다(세모가 몰에 구매확정 API 를 주지 않는다) — 누를 수 없는 일을 시키지 않는다.
  DELIVERED: "모두 도착했습니다. 물건을 확인해 주세요. 7일이 지나면 자동으로 구매확정됩니다.",
  INSPECTED: "구매가 확정되었습니다. 정산이 진행됩니다.",
  INVOICED: "결제와 세금계산서 발행이 진행 중입니다.",
};

/**
 * 경로·결제수단별 «누구에게 얼마를 어떻게 내는가». 결제 화면·영수증·주문 내역이 같은 말을 한다.
 */
export function routeSummary(
  route: OrderRoute,
  supplierCount: number,
  paymentMethod: PaymentMethod | null = null,
) {
  const n = Math.max(1, supplierCount);
  if (route === "SAFE") {
    const payment =
      paymentMethod === "CARD"
        ? "주문 시 법인카드로 씨마켓에 결제 · 취소 시 승인 취소"
        : paymentMethod === "POINT"
          ? "주문 시 씨마켓 포인트로 결제 · 취소 시 포인트 반환"
          : "납품 검수 후 씨마켓에 1회 후불 · 카드·포인트 선불도 가능";
    return {
      counterpart: "씨마켓플레이스(주) 1곳",
      invoice: "씨마켓 발행 1장",
      payment,
      shipping: `공급사 ${n}곳 발송 · 씨마켓이 한 화면에서 추적`,
      support: "교환·반품·환불은 씨마켓이 책임",
    };
  }
  return {
    counterpart: `공급사 ${n}곳 각각`,
    invoice: `공급사별 발행 ${n}장`,
    payment: `공급사별 계좌로 ${n}회 후불`,
    shipping: `공급사 ${n}곳 개별 발송 · 개별 추적`,
    support: "해당 공급사와 직접 처리",
  };
}

/* ── 업체 몫(세모 data-47) — 한 주문을 업체마다 나눈 줄 ─────────────────── */

/** 업체 몫의 상태. PENDING 대기 · ACCEPTED 수락 · DECLINED 거절 · CANCELED 취소. 모르는 값은 원문 그대로 둔다. */
export type SupplierPartStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELED";

/**
 * 공급사 직접 구매의 대금 — 구매확정 전(NOT_DUE) → 보낼 차례(DUE) → 기관이 보냈다고 알림(SENT) → 업체가 입금 확인(RECEIVED).
 * 화면은 **이 값만** 보고 판단한다(날짜로 따로 판단하지 않는다).
 */
export type PartPaymentState = "NOT_DUE" | "DUE" | "SENT" | "RECEIVED";

/** 업체가 등록한 받는 계좌 — 주문 한 건 조회에만, 그 업체에 주문한 기관에게, 업체가 수락한 뒤에만 실린다. */
export interface SupplierAccount {
  bankName: string;
  accountNumber: string;
  /** 예금주 — 비어 올 수 있다(그때는 은행·계좌번호만 보인다). */
  holder: string | null;
}

export interface PartPayment {
  state: PartPaymentState | string;
  /** 기관이 보낼 금액(부가세·배송비 포함, 반품이 끝난 품목은 뺀 값) — 몫 금액과 다를 수 있다. 없으면(옛 응답) 몫 금액 */
  amount?: number;
  sentAt: string | null;
  payerName: string | null;
  receivedAt: string | null;
  /** null = 업체가 계좌를 아직 등록하지 않음 · undefined = 목록 조회라 싣지 않음. 몰은 계좌를 지어내지 않는다. */
  account?: SupplierAccount | null;
}

/** 그 몫의 씨마켓 계약 — 직접 구매 + 업체 수락 + 계약이 섰을 때만. 수락 직후 잠깐 null 일 수 있다(1분 뒤 다시 만든다). */
export interface PartContract {
  id: string;
  contractNumber: string;
  quoteRequestNumber: string;
}

/**
 * 업체가 거절해 손님·씨마켓의 확정을 기다리는 몫(세모 #2247, 대표 12-22 «거절은 영업일 하루 뒤 자동취소»).
 * 몫은 아직 PENDING 이고, 손님이 «취소 확정» 을 누르거나 기한(`dueAt`)이 지나면 세모가 취소·환불한다.
 */
export interface PartDeclineRequest {
  reason: string;
  requestedAt: string;
  /** 이 시각이 지나면 세모가 자동으로 확정한다(영업일 하루). null 이면 자동 확정하지 않는다. */
  dueAt: string | null;
}

/**
 * 씨마켓 관리자가 막힌 업체 몫에 낸 대체 제안(세모 #2250, 대표 12-22) — 손님 답을 기다리는 것만 실린다.
 * «동의» 하면 제안대로 바뀌고, «거절» 하거나 기한(`respondDueAt`)이 지나면 그 몫이 취소된다.
 */
export interface PartChange {
  changeId: string;
  /** SUPPLIER 같은 품목을 다른 업체가 보냄 · PRODUCT 품목이 바뀜 */
  kind: "SUPPLIER" | "PRODUCT";
  /** 보낼 업체. 기업 고객 주문에서는 몰 서버가 비운다(`SupplierPart.supplierName` 과 같다). */
  toSupplierName: string | null;
  /** 바뀐 뒤의 품목. 단가의 부가세 축은 실리지 않아 화면은 단가를 말하지 않는다(금액은 `amountAfter`). */
  lines: { name: string; spec: string | null; unit: string | null; quantity: number }[];
  /** 이 몫의 금액(부가세·배송비 포함) — 바뀌기 전 · 뒤 */
  amountBefore: number;
  amountAfter: number;
  reason: string;
  /** 이때까지 답이 없으면 세모가 그 몫을 취소한다. null 이면 자동 취소하지 않는다. */
  respondDueAt: string | null;
}

/** 다른 업체로 바뀐 옛 몫을 이어받은 몫(세모 #2260). 이어받은 몫은 같은 `supplierParts` 에 따로 있다. */
export interface PartReplacement {
  unitId: string;
  supplierOrderNo: string;
  /** 기업 고객 주문에서는 몰 서버가 비운다(`SupplierPart.supplierName` 과 같은 규칙) */
  supplierName: string | null;
}

/**
 * 손님이 낸 «이 업체 몫 취소 요청»(세모 #2253) — 씨마켓 관리자가 승인해야 그 몫이 취소된다. 승인되면 몫이 CANCELED 가 되고
 * 이 칸은 비워진다. REFUSED 는 받아들이지 않음(몫은 그대로 가고 다시 요청할 수 있다).
 */
export interface PartCancelRequest {
  status: 'REQUESTED' | 'REFUSED'
  reason: string
  requestedAt: string
}

export interface SupplierPart {
  unitId: string;
  unitNo: number | null;
  /** «주문번호_순번». 업체가 하나면 주문번호 그대로. */
  supplierOrderNo: string;
  /** 업체 이름. 기업 고객(씨마켓 구매대행) 주문에서는 몰 서버가 비운다 — 실제 공급사는 그 손님에게 가리는 정보다. */
  supplierName: string | null;
  status: SupplierPartStatus | string;
  /** 이 몫의 주문 품목 `OrderItem.seq` */
  itemSeqs: number[];
  /** 이 몫의 금액 — 부가세·배송비 포함, 세모가 준 값 그대로 */
  amount: number;
  deliveredAt: string | null;
  /** 구매확정이 끝났나 — 확정 판단은 이 값으로(세모 #2229). 없으면(옛 응답) `confirmedAt` 으로 본다. */
  confirmed?: boolean;
  /** 확정 시각 — 확정했어도 null 일 수 있다(시각이 남지 않은 옛 주문). 날짜는 있을 때만 보인다. */
  confirmedAt: string | null;
  contract: PartContract | null;
  /** 공급사 직접 구매만. 안전결제·포인트·보낼 돈이 없는 몫(거절·취소·전부 반품)은 null — 이미 오간 기록(SENT·RECEIVED)은 남는다. */
  payment: PartPayment | null;
  /** 업체가 거절해 확정을 기다린다 — PENDING 몫에만. 없으면(옛 세모·거절 없음) null 또는 칸 없음. */
  declineRequest?: PartDeclineRequest | null;
  /** 손님 답을 기다리는 대체 제안. 없으면(옛 세모·제안 없음) null 또는 칸 없음. */
  change?: PartChange | null;
  /** CANCELED 몫이 취소가 아니라 다른 업체로 바뀐 것이면 이어받은 몫. 없으면(옛 세모·그냥 취소) null 또는 칸 없음. */
  replacedBy?: PartReplacement | null;
  /** 이 업체가 처음 출고한 시각(세모 #2249). 안 보냈으면 null, 칸이 없으면 모름. */
  shippedAt?: string | null;
  /** 취소 요청. 없으면 null, **칸이 없으면 세모가 아직 요청을 받지 않는다**(단추를 안 그린다). */
  cancelRequest?: PartCancelRequest | null;
}

/** 송장 한 줄. `unitId` 는 `SupplierPart.unitId` 와 같은 값 — 몫 없는 주문(KCL 등)은 null. 한 업체가 나눠 보내면 같은 unitId 로 여러 줄. */
export interface OrderShipment {
  id: string;
  unitId: string | null;
  courierCode: string | null;
  courierName: string | null;
  trackingNo: string | null;
  /** READY · SHIPPED · IN_TRANSIT · DELIVERED · CANCELED(잘못 등록한 송장을 무름) */
  status: string;
  shippedAt: string | null;
  deliveredAt: string | null;
}

export interface DeclinedItem {
  name: string;
  spec: string | null;
  unit: string | null;
  quantity: number;
}

/** 업체 하나가 거절해 주문에서 빠진 몫(세모 `StorefrontDeclinedPartDto`). 품목·합계에는 이미 없다. */
export interface DeclinedPart {
  supplierOrderNo: string;
  reason: string | null;
  declinedAt: string;
  /** 돌려준(돌려줄) 금액 — 부가세·배송비 포함 */
  amount: number;
  /** REFUNDED 돌려줌 · PENDING 돌려주는 중 · NOT_CHARGED 받은 돈이 없어 돌려줄 것도 없음(직접 구매·후불) */
  refundStatus: "REFUNDED" | "PENDING" | "NOT_CHARGED" | string;
  items: DeclinedItem[];
}

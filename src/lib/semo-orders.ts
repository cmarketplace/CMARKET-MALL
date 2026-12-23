import type {
  CustomerType,
  DealType,
  DeclinedPart,
  OrderListPage,
  OrderPaymentInput,
  OrderRoute,
  OrderShipment,
  OrderStatus,
  PaymentMethod,
  StorefrontOrder,
  SupplierPart,
} from '@/lib/order-types'
import { asListRow, withoutAccounts } from '@/lib/order-parts'
import { paymentSentRequest, paymentUndoRequest, semoOrderPath } from '@/lib/part-payment'
import { PostpaidMallError } from '@/lib/postpaid-mall-stub'
import { mallOrderTotals } from '@/lib/semo-order-totals'
import { SEMO_TIMEOUT_MS, semoData } from '@/lib/semo-api'
import { fetchItemOffers } from '@/lib/semo-feed'

/**
 * 세모 주문 클라이언트 — `orders.ts` 가 세모 모드에서 위임하는 곳.
 *
 * 세모 쪽 실체: `POST /external/storefronts/{slug}/orders` — 주문자(`employeeNo` = 씨마켓 sub)의
 * 역할로 고객 유형·거래 형태·결제 규칙을 세모가 판정하고, 안전결제(SAFE)면 **같은 요청 안에서**
 * 씨마켓 원장에 등록하고 선불(카드·포인트)을 승인한다. 결제가 거절되면 주문은 남지 않고
 * 402/400 으로 사유가 온다(카드 거절·잔액 부족), 씨마켓 연동이 안 된 환경은 503 이다.
 *
 * 몰이 보내는 것은 «누가·무엇을 몇 개·어느 오퍼로·어느 경로·어느 수단·어느 견적서로» 뿐이다.
 * 단가는 보내지 않는다 — 카탈로그(또는 견적서 잠금)가 재확정한다.
 *
 * **모르는 필드는 세모가 버린다(whitelist, 거절 아님).** 그래서 확장 필드를 게이트 없이 항상
 * 보낸다. 다만 세모가 이 필드를 *읽기* 시작한 버전(작업판 물결 1~2, `feat/mall-open-orderer`)
 * 보다 몰이 먼저 나가면 경로·오퍼 지정이 조용히 무시된 채 주문이 선다 — **배포는 세모 먼저,
 * 몰 나중**(README 참고).
 *
 * 응답은 `{success, data, message}` 봉투다. 4xx 의 message 는 담당자가 고칠 수 있는
 * 말(품절·잔액 부족·카드 거절 등)이라 그대로 전달한다. 검증 실패(400)는 배열로 올 수 있다.
 */

/**
 * 주문 조회·취소는 `SEMO_TIMEOUT_MS.orders`(20초), 주문 등록만 `SEMO_TIMEOUT_MS.orderCreate`(55초) 를 기다린다.
 * 세모는 등록 안에서 씨마켓 카드 승인(최대 30초)과 공급사별 등록(곳당 최대 10초)을 차례로 부른다. 20초로 끊으면 결제는
 * 됐는데 몰은 실패라고 보여 주는 창이 생겼다(2026-09-16 검수). 끊겨도 이제 결제 화면이 같은 주문 키를 들고 있어 두 번
 * 결제되지는 않는다 — 이 값은 «결과 확인 중» 안내를 덜 보게 하는 UX 값이다. 라우트 maxDuration(60초) 안에 둔다.
 *
 * 호출·오류 규칙은 `semo-api.ts` `semoData` 하나다 — 시간 초과·연결 끊김도 `PostpaidMallError`(504·502)로 온다.
 * 주문 등록에서 그 둘은 지금처럼 «결과 모름» 이다(`api/shop/orders` `isOutcomeUnknown`).
 */
function semoFetch<T>(path: string, init?: RequestInit, timeoutMs: number = SEMO_TIMEOUT_MS.orders): Promise<T> {
  return semoData<T>(path, init, { timeoutMs })
}

/** 세모 `StorefrontOrderDto`. 종전 몰(KCL) 주문은 세모네모 칸이 null 이다. */
interface SemoOrderPayload {
  orderNo: string
  status: string
  employeeNo: string | null
  customerType?: CustomerType | null
  dealType?: DealType | null
  route?: OrderRoute | null
  paymentMethod?: PaymentMethod | null
  quoteNo?: string | null
  totalShipping?: number | null
  /** 판매자 배송비 공급가액 — 있으면 `totalSupply` 에 들어 있다(SEMO #2200). `semo-order-totals.ts` */
  shippingSupply?: number | null
  /** 배송비의 면세 몫(공급가액) — 배송 묶음에 면세 상품만 있으면 전부, 섞이면 비율로 나눈 나머지(`shipping-policy.ts`). 없으면 줄이 모두 면세일 때만 전부 */
  shippingTaxFree?: number | null
  /** 손님이 내는 배송비(부가세 포함) — SEMO #2200 */
  shippingPayable?: number | null
  supplierCount?: number | null
  shipToName: string
  shipToZip: string
  shipToAddress: string
  shipToTel: string | null
  totalSupply: number
  totalVat: number
  totalPayable: number
  canceledAt: string | null
  createdAt: string
  items: {
    seq: number
    itemId: string
    name: string
    spec: string | null
    unit: string | null
    quantity: number
    salePrice: number
    /** salePrice 의 축 — INCLUSIVE 면 부가세 포함가다 */
    priceTaxType?: string | null
    taxCategory?: string | null
    /** 세모 어휘. 몰 안에서는 `offerId` 다. */
    offeringId?: string | null
    supplierName?: string | null
  }[]
  /** 업체 몫마다(data-47). 옛 세모는 이 칸이 없다 → 몫 없는 한 주문 화면. 목록 조회에는 `payment.account` 가 없다. */
  supplierParts?: SupplierPart[] | null
  /** 송장 — 한 건 조회에만. `unitId` 는 data-47 부터(옛 세모는 없다 → null 로 읽는다). */
  shipments?: (Omit<OrderShipment, 'unitId'> & { unitId?: string | null })[] | null
  /** 업체가 거절해 빠진 몫(세모 #2224) */
  declinedParts?: DeclinedPart[] | null
}

/**
 * 세모 몫 → 몰 몫. 기업 고객(씨마켓 구매대행) 주문은 업체 이름을 **여기서** 비운다 — 실제 공급사는 그 손님에게 가리는
 * 정보라(`withSuppliers` 주석), 화면에서 감추면 응답에 실려 소스보기로 보인다.
 */
function toMallParts(order: SemoOrderPayload): SupplierPart[] | undefined {
  if (!Array.isArray(order.supplierParts)) return undefined
  const hideNames = order.customerType === 'COMPANY' || order.dealType === 'CMARKET_AGENCY'
  return order.supplierParts.map(part => ({
    unitId: part.unitId,
    unitNo: part.unitNo ?? null,
    supplierOrderNo: part.supplierOrderNo,
    supplierName: hideNames ? null : (part.supplierName ?? null),
    status: part.status,
    itemSeqs: Array.isArray(part.itemSeqs) ? part.itemSeqs : [],
    amount: part.amount,
    deliveredAt: part.deliveredAt ?? null,
    // 확정 판단은 `confirmed`(세모 #2229). 칸이 없는 응답은 비워 두고 `isPartConfirmed` 가 확정 시각으로 본다.
    ...(typeof part.confirmed === 'boolean' ? { confirmed: part.confirmed } : {}),
    confirmedAt: part.confirmedAt ?? null,
    contract: part.contract ?? null,
    payment: part.payment
      ? {
          state: part.payment.state,
          ...(typeof part.payment.amount === 'number' ? { amount: part.payment.amount } : {}),
          sentAt: part.payment.sentAt ?? null,
          payerName: part.payment.payerName ?? null,
          receivedAt: part.payment.receivedAt ?? null,
          // 한 건 조회의 null = 업체 미등록. 목록은 늘 null 이라 `semoListOrders` 가 칸째 뺀다(`asListRow`).
          ...(part.payment.account !== undefined
            ? {
                account: part.payment.account
                  ? { ...part.payment.account, holder: part.payment.account.holder ?? null }
                  : null,
              }
            : {}),
        }
      : null,
    // 업체 거절 · 확정 대기(세모 #2247) — 수락 전(PENDING) 몫에만 뜻이 있다. 옛 세모는 칸이 없어 null.
    declineRequest:
      part.status === 'PENDING' && part.declineRequest?.requestedAt
        ? {
            reason: part.declineRequest.reason ?? '',
            requestedAt: part.declineRequest.requestedAt,
            dueAt: part.declineRequest.dueAt ?? null,
          }
        : null,
    // 다른 업체로 바뀐 옛 몫(세모 #2260) — 취소된 몫에만 뜻이 있다. 옛 세모는 칸이 없어 null. 기업 주문은 이름을 비운다.
    replacedBy:
      part.status === 'CANCELED' && part.replacedBy?.unitId && part.replacedBy.supplierOrderNo
        ? {
            unitId: part.replacedBy.unitId,
            supplierOrderNo: part.replacedBy.supplierOrderNo,
            supplierName: hideNames ? null : (part.replacedBy.supplierName ?? null),
          }
        : null,
    ...(part.shippedAt !== undefined ? { shippedAt: part.shippedAt } : {}),
    // 취소 요청(세모 #2253) — 칸이 없는 옛 세모는 비워 둔다(요청을 받지 않는다는 뜻)
    ...(part.cancelRequest !== undefined
      ? {
          cancelRequest: part.cancelRequest
            ? {
                status: part.cancelRequest.status,
                reason: part.cancelRequest.reason ?? '',
                requestedAt: part.cancelRequest.requestedAt,
              }
            : null,
        }
      : {}),
    // 대체 제안(세모 #2250) — 답을 기다리는 것만 실린다. 옛 세모는 칸이 없어 null. 기업 주문은 보낼 업체 이름도 비운다.
    change: part.change?.changeId
      ? {
          changeId: part.change.changeId,
          kind: part.change.kind === 'SUPPLIER' ? 'SUPPLIER' : 'PRODUCT',
          toSupplierName: hideNames ? null : (part.change.toSupplierName ?? null),
          lines: (part.change.lines ?? []).map(line => ({
            name: line.name,
            spec: line.spec ?? null,
            unit: line.unit ?? null,
            quantity: line.quantity,
          })),
          amountBefore: part.change.amountBefore,
          amountAfter: part.change.amountAfter,
          reason: part.change.reason ?? '',
          respondDueAt: part.change.respondDueAt ?? null,
        }
      : null,
  }))
}

function toMallOrder(order: SemoOrderPayload): StorefrontOrder {
  const parts = toMallParts(order)
  // 몫이 있으면 품목의 업체 이름은 몫에서 온다(피드보다 정확하다). 기업 주문은 몫에서도 이름이 비어 있다.
  const supplierBySeq = new Map<number, string>()
  for (const part of parts ?? []) {
    if (part.supplierName) for (const seq of part.itemSeqs) supplierBySeq.set(seq, part.supplierName)
  }
  const items = order.items.map(item => ({
    seq: item.seq,
    itemId: item.itemId,
    name: item.name,
    spec: item.spec,
    unit: item.unit,
    quantity: item.quantity,
    unitPrice: item.salePrice,
    priceIncludesVat: item.priceTaxType === 'INCLUSIVE',
    taxFree: item.taxCategory === 'EXEMPT' || item.taxCategory === 'ZERO_RATED',
    offerId: item.offeringId ?? null,
    supplierName: item.supplierName ?? supplierBySeq.get(item.seq) ?? null,
  }))
  // 세모 주문 응답에는 공급사가 없다 — 우선 오퍼 단위로 센다(상한). 정확한 값은 `withSuppliers` 가
  // 피드에서 오퍼→공급사를 풀어 다시 센다. 배송비는 세모가 셈한 값(`mallOrderTotals`).
  // 몫이 있으면 살아 있는 몫 수가 곧 계약·계산서 수다.
  const liveParts = parts?.filter(part => part.status !== 'DECLINED' && part.status !== 'CANCELED')
  const supplierCount =
    order.supplierCount ??
    (liveParts && liveParts.length > 0
      ? liveParts.length
      : new Set(items.map(item => item.supplierName ?? item.offerId ?? item.itemId)).size)

  return {
    orderNo: order.orderNo,
    status: order.status as OrderStatus,
    memberId: order.employeeNo ?? '',
    customerType: order.customerType ?? null,
    dealType: order.dealType ?? null,
    route: order.route ?? 'SAFE',
    paymentMethod: order.paymentMethod ?? null,
    quoteNo: order.quoteNo ?? null,
    supplierCount,
    shipToName: order.shipToName,
    shipToZip: order.shipToZip,
    shipToAddress: order.shipToAddress,
    shipToTel: order.shipToTel,
    // 배송비가 든 세모 주문은 공급가액에서 배송비를 빼서 옮긴다 — 총액은 그대로
    ...mallOrderTotals(order),
    canceledAt: order.canceledAt,
    createdAt: order.createdAt,
    items,
    ...(parts ? { supplierParts: parts } : {}),
    ...(Array.isArray(order.shipments)
      ? { shipments: order.shipments.map(shipment => ({ ...shipment, unitId: shipment.unitId ?? null })) }
      : {}),
    ...(Array.isArray(order.declinedParts) ? { declinedParts: order.declinedParts } : {}),
  }
}

/** 피드에서 풀 수 있는 품목 수 상한. 넘는 품목의 줄은 오퍼 단위 상한(공급사 수)으로 남는다 */
const SUPPLIER_LOOKUP_LIMIT = 60

/**
 * 주문 줄의 오퍼 → 공급사 실명·수. 세모 주문 DTO 에는 공급사가 없어서 피드(품목별 오퍼, 5분 캐시)로 푼다.
 *
 * 발주기관 주문만 — 공급기업(씨마켓 구매대행) 주문은 계약 상대가 씨마켓 한 곳이고 실제 공급사는
 * 그 손님에게 가리는 정보라 «1곳» 으로 둔다. 피드가 죽으면 상한(오퍼 수)을 그대로 둔다 — 영수증이
 * 공급사 수 하나 때문에 안 열리면 담당자는 «주문이 안 됐다» 로 읽는다.
 */
async function withSuppliers(orders: StorefrontOrder[]): Promise<StorefrontOrder[]> {
  // 몫이 실린 주문은 몫이 업체를 말한다 — 피드로 다시 세지 않는다.
  const lookup = orders.filter(
    order =>
      order.customerType !== 'COMPANY' &&
      !order.supplierParts?.length &&
      order.items.some(item => item.offerId && !item.supplierName),
  )
  const itemIds = [...new Set(lookup.flatMap(order => order.items.map(item => item.itemId)))].slice(
    0,
    SUPPLIER_LOOKUP_LIMIT,
  )

  const supplierByOffer = new Map<string, { id: string | null; name: string | null }>()
  await Promise.all(
    itemIds.map(async itemId => {
      try {
        for (const offer of await fetchItemOffers(itemId)) {
          supplierByOffer.set(offer.offerId, { id: offer.supplierId, name: offer.supplierName })
        }
      } catch {
        // 피드 실패 — 이 품목의 줄은 오퍼 단위 상한으로 남는다.
      }
    }),
  )

  return orders.map(order => {
    if (order.customerType === 'COMPANY') return { ...order, supplierCount: 1 }
    if (supplierByOffer.size === 0 || order.supplierParts?.length) return order

    const items = order.items.map(item => {
      const supplier = item.offerId ? supplierByOffer.get(item.offerId) : undefined
      return supplier ? { ...item, supplierName: item.supplierName ?? supplier.name } : item
    })
    const keys = items.map(
      item =>
        (item.offerId ? supplierByOffer.get(item.offerId)?.id : null) ??
        item.supplierName ??
        item.offerId ??
        item.itemId,
    )
    return { ...order, items, supplierCount: new Set(keys).size }
  })
}

export async function semoCreateOrder(input: {
  memberId: string
  /**
   * 카드·포인트를 쓸 씨마켓 회원 id — **직원(EMPLOYEE) 주문에만** 채운다(세모가 직원 주문에 요구한다, 없으면 400).
   * 회원 주문은 null 로 두고 보내지 않는다(보내면 sub 의 회원 id 와 같아야 한다). `shop-member.ts` 참고.
   */
  payerMemberId: string | null
  shipTo: { name: string; zip: string; address: string; tel: string | null }
  /** 세모는 품목·오퍼·수량만 받는다 — 단가는 카탈로그(또는 견적서)가 재확정한다. */
  lines: { itemId: string; quantity: number; offerId: string | null }[]
  clientOrderKey: string | null
  route: OrderRoute
  paymentMethod: PaymentMethod | null
  quoteNo: string | null
  payment: OrderPaymentInput | null
}): Promise<StorefrontOrder> {
  const order = await semoFetch<SemoOrderPayload>(
    '/orders',
    {
      method: 'POST',
      body: JSON.stringify({
        employeeNo: input.memberId,
        ...(input.payerMemberId ? { payerMemberId: input.payerMemberId } : {}),
        shipTo: {
          name: input.shipTo.name,
          zip: input.shipTo.zip,
          address: input.shipTo.address,
          ...(input.shipTo.tel ? { tel: input.shipTo.tel } : {}),
        },
        items: input.lines.map(line => ({
          itemId: line.itemId,
          quantity: line.quantity,
          // 세모 주문 DTO 의 이름은 `offeringId`(견적 DTO 는 `offerId` — 둘이 다르다).
          ...(line.offerId ? { offeringId: line.offerId } : {}),
        })),
        ...(input.clientOrderKey ? { clientOrderKey: input.clientOrderKey } : {}),
        route: input.route,
        ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
        ...(input.quoteNo ? { quoteNo: input.quoteNo } : {}),
        ...(input.payment
          ? {
              payment: {
                cardId: input.payment.cardId,
                ...(input.payment.cardPassword ? { cardPassword: input.payment.cardPassword } : {}),
              },
            }
          : {}),
      }),
    },
    SEMO_TIMEOUT_MS.orderCreate,
  )
  const [mall] = await withSuppliers([toMallOrder(order)])
  return mall
}

/**
 * 내 주문 목록. `suppliers: false` 면 판매처 이름·수를 피드에서 풀지 않는다(`withSuppliers` — 품목마다 판매처 조회,
 * 최대 60번) — 그 값을 안 쓰는 화면(홈 «재주문»: 품목·수량·금액·날짜만 본다)용. 주문 내역·엑셀·예산은 그대로 푼다.
 */
export async function semoListOrders(
  memberId: string,
  options: { suppliers?: boolean } = {},
): Promise<OrderListPage> {
  const page = await semoFetch<{ orders: SemoOrderPayload[]; total: number }>(
    `/orders?employeeNo=${encodeURIComponent(memberId)}&limit=50`,
  )
  // 목록의 계좌는 늘 null 이다(«업체 미등록» 이 아니다) — 칸째 뺀다.
  const orders = page.orders.map(toMallOrder)
  const named = options.suppliers === false ? orders : await withSuppliers(orders)
  return { orders: named.map(asListRow), total: page.total }
}

/**
 * 주문 1건 — **소유 검증은 몰의 몫이다.** 세모 조회는 몰 단위라 주문번호만 맞으면
 * 돌려준다. 남의 주문은 «없는 주문»(404)으로 접는다 — 403 은 존재를 알려 준다.
 */
export async function semoGetOrder(memberId: string, orderNo: string): Promise<StorefrontOrder> {
  // 주문자 sub 를 실어야 받는 계좌가 온다(세모 #2236) — 그래서 이 조회의 계좌 null 만 «업체 미등록» 이다
  const order = await semoFetch<SemoOrderPayload>(semoOrderPath(orderNo, memberId))
  if ((order.employeeNo ?? '') !== memberId) {
    throw new PostpaidMallError(404, '주문을 찾을 수 없습니다.')
  }
  const [mall] = await withSuppliers([toMallOrder(order)])
  return mall
}

/**
 * 취소 — 접수(PLACED)·공급사 수락 대기(MATCHED)까지. 안전결제 선불이면 세모가 취소 직후
 * 씨마켓 승인 취소·포인트 반환까지 한다(몰은 부르기만 한다).
 */
export async function semoCancelOrder(memberId: string, orderNo: string): Promise<StorefrontOrder> {
  // 취소 전에 소유를 확인한다 — 세모 취소 API 는 몰 단위라, 이 확인이 없으면
  // 주문번호를 추측한 사람이 남의 주문을 닫을 수 있다.
  await semoGetOrder(memberId, orderNo)

  const order = await semoFetch<SemoOrderPayload>(
    `/orders/${encodeURIComponent(orderNo)}/cancel`,
    { method: 'POST', body: JSON.stringify({ reason: '손님 취소(세모네모)' }) },
  )
  const [mall] = await withSuppliers([toMallOrder(order)])
  return mall
}

/** 세모 구매확정 응답(#2233) — 주문은 `order` 안에 온다. 이미 확정한 몫을 다시 누르면 `unit.created` false(성공). */
interface SemoUnitConfirmResult {
  unit?: { unitId: string; created?: boolean; confirmedAt?: string | null } | null
  orderClosed?: boolean
  orderStatus?: string
  order?: SemoOrderPayload
}

/**
 * 업체 몫 하나 구매확정(data-47, 세모 #2233) — `POST …/orders/:orderNo/units/:unitId/confirm { employeeNo }`.
 *
 * 취소와 같이 **몰이 먼저 소유를 본다**(남의 주문은 404). 세모도 employeeNo 를 주문의 주문자와 대조하고(다르면 404),
 * 이미 확정한 몫은 200 + `unit.created=false` 로 답한다(멱등 — 몰도 성공으로 본다). employeeNo 는 세션의 sub 다 —
 * 브라우저가 보낸 값을 쓰지 않는다. 응답이 주문을 바로 주면(옛 모양) 그것을, `order` 안에 주면 그것을 쓴다.
 */
export async function semoConfirmUnit(memberId: string, orderNo: string, unitId: string): Promise<StorefrontOrder> {
  await semoGetOrder(memberId, orderNo)

  const result = await semoFetch<SemoUnitConfirmResult & Partial<SemoOrderPayload>>(
    `/orders/${encodeURIComponent(orderNo)}/units/${encodeURIComponent(unitId)}/confirm`,
    { method: 'POST', body: JSON.stringify({ employeeNo: memberId }) },
  )
  const order = result.order ?? (Array.isArray(result.items) ? (result as SemoOrderPayload) : null)
  // 확정은 섰는데 주문이 안 실렸으면 한 건 조회로 다시 읽는다(화면은 어차피 새로 불러온다).
  if (!order) return semoGetOrder(memberId, orderNo)
  const [mall] = await withSuppliers([toMallOrder(order)])
  // 누르기 응답의 계좌는 «모름» — 계좌는 employeeNo 를 실은 한 건 조회에서만 읽는다
  return withoutAccounts(mall)
}

/**
 * 업체 거절 «취소 확정»(세모 #2247) — `POST …/orders/:orderNo/units/:unitId/confirm-decline { employeeNo }`.
 * 업체가 거절해 확정을 기다리는 몫을 손님이 확정한다 → 세모가 그 몫만 취소·환불한다(마지막 몫이면 주문 취소).
 * 업체가 그새 회수했거나 이미 확정됐으면 409 CUSTOMER_DECLINE_NOT_REQUESTED. 소유 확인은 몰이 먼저 한다.
 */
export async function semoConfirmDecline(memberId: string, orderNo: string, unitId: string): Promise<StorefrontOrder> {
  await semoGetOrder(memberId, orderNo)

  const result = await semoFetch<{ orderCanceled?: boolean; order?: SemoOrderPayload }>(
    `/orders/${encodeURIComponent(orderNo)}/units/${encodeURIComponent(unitId)}/confirm-decline`,
    { method: 'POST', body: JSON.stringify({ employeeNo: memberId }) },
  )
  if (!result.order) return semoGetOrder(memberId, orderNo)
  const [mall] = await withSuppliers([toMallOrder(result.order)])
  return withoutAccounts(mall)
}

/** «이 업체 몫 취소 요청»(세모 #2253) — `POST …/units/:unitId/cancel-request { employeeNo, reason }`. 씨마켓이 승인해야 취소된다. */
export async function semoRequestPartCancel(
  memberId: string,
  orderNo: string,
  unitId: string,
  reason: string,
): Promise<StorefrontOrder> {
  await semoGetOrder(memberId, orderNo)

  const result = await semoFetch<{ order?: SemoOrderPayload }>(
    `/orders/${encodeURIComponent(orderNo)}/units/${encodeURIComponent(unitId)}/cancel-request`,
    { method: 'POST', body: JSON.stringify({ employeeNo: memberId, reason }) },
  )
  if (!result.order) return semoGetOrder(memberId, orderNo)
  const [mall] = await withSuppliers([toMallOrder(result.order)])
  return withoutAccounts(mall)
}

/**
 * 대체 제안에 답하기(세모 #2250) — `POST …/orders/:orderNo/changes/:changeId/{accept|reject} { employeeNo }`.
 * 동의하면 제안대로 바뀌고, 거절하면 그 몫이 취소된다(마지막 몫이면 주문 취소). 답은 **그 제안 번호**에만 듣는다 —
 * 그새 관리자가 거두고 새로 냈으면 409 UNIT_CHANGE_NOT_OPEN 이라, 손님이 보지 못한 내용에 동의하는 일이 없다.
 */
export async function semoAnswerChange(
  memberId: string,
  orderNo: string,
  changeId: string,
  answer: 'accept' | 'reject',
): Promise<StorefrontOrder> {
  await semoGetOrder(memberId, orderNo)

  const result = await semoFetch<{ order?: SemoOrderPayload }>(
    `/orders/${encodeURIComponent(orderNo)}/changes/${encodeURIComponent(changeId)}/${answer}`,
    { method: 'POST', body: JSON.stringify({ employeeNo: memberId }) },
  )
  if (!result.order) return semoGetOrder(memberId, orderNo)
  const [mall] = await withSuppliers([toMallOrder(result.order)])
  return withoutAccounts(mall)
}

/**
 * 직접 구매 대금 «보냈어요» — `POST …/units/:unitId/payment-sent { employeeNo, payerName? }`(세모 #2229·#2236).
 * 소유 확인은 몰이 먼저 하고, 세모도 employeeNo 를 주문자와 대조한다(다르면 404 MALL_PAYMENT_ORDER_NOT_FOUND).
 * 이미 알렸거나 업체가 이미 확인했어도 200 — 돌려받은 주문의 단계로 화면이 바뀐다. 보낸 사람 이름은 비우면 싣지 않는다.
 */
export async function semoMarkPaymentSent(
  memberId: string,
  orderNo: string,
  unitId: string,
  payerName: string | null,
): Promise<StorefrontOrder> {
  await semoGetOrder(memberId, orderNo)

  const request = paymentSentRequest(orderNo, unitId, memberId, payerName)
  const order = await semoFetch<SemoOrderPayload>(request.path, request.init)
  const [mall] = await withSuppliers([toMallOrder(order)])
  return withoutAccounts(mall)
}

/** «보냈어요» 되돌리기 — `DELETE …/units/:unitId/payment-sent?employeeNo=`. 업체가 입금을 확인한 뒤에는 409 ALREADY_RECEIVED. */
export async function semoUndoPaymentSent(memberId: string, orderNo: string, unitId: string): Promise<StorefrontOrder> {
  await semoGetOrder(memberId, orderNo)

  const request = paymentUndoRequest(orderNo, unitId, memberId)
  const order = await semoFetch<SemoOrderPayload>(request.path, request.init)
  const [mall] = await withSuppliers([toMallOrder(order)])
  return withoutAccounts(mall)
}

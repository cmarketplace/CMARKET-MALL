import { NextResponse } from 'next/server'
import type { ShippingParts } from '@/lib/cart-amounts'

import { toErrorResponse } from '@/lib/api-errors'
import { createOrder, listOrders, OrderError } from '@/lib/orders'
import {
  getShopMember,
  PAYER_MISSING_MESSAGE,
  payerMissing,
  semoPayerMemberId,
} from '@/lib/shop-member'
import {
  institutionOrderTerms,
  type CustomerType,
  type OrderPaymentInput,
  type OrderRoute,
  type OrderShipTo,
  type PaymentMethod,
} from '@/lib/order-types'
import type { StubOrderLine } from '@/lib/postpaid-mall-stub'
import { isQuoteValid, QUOTE_UNUSABLE_CODE } from '@/lib/quote-types'
import { getQuote } from '@/lib/quotes'
import { shipToProblem } from '@/lib/ship-to'
import { clientOrderKeyOf, isCount, MAX_LINE_QUANTITY, MAX_UNIT_PRICE } from '@/lib/input-caps'

/** 세모 주문 등록 대기(55초) + 앞뒤 처리 여유. Vercel 함수가 먼저 끊으면 몰이 결과를 전하지 못한다. */
export const maxDuration = 60

/**
 * 몰 주문 — 브라우저와 원장 사이의 유일한 통로.
 *
 *   1) **주문자** — 요청 본문이 아니라 **세션**에서. 주문은 계약·결제의 당사자가
 *      필요해서 익명일 수 없다(로그인 없으면 401). 고객 유형은 세션의 **역할**이 정한다
 *      (`customerTypeOf`): 발주기관(BUYER) / 공급기업(SUPPLIER · EMPLOYEE). 보기 등급(tier)이 아니다 —
 *      그룹 코드가 있는 직원은 FULL 로 보지만 주문은 공급기업 규칙이다(2026-09-16 대표 결정).
 *      직원은 소속 회원의 카드·포인트로 결제한다 — 세모에 `payerMemberId` 로 싣고, 소속이 비었으면 403.
 *   2) **배송지** — 이 몰은 모두 개방이라 고정 사업장 목록이 없다. 주문자가 적은
 *      주소를 받되 서버가 모양을 검증한다.
 *   3) **금액** — 스텁 단계에서는 화면 스냅샷 단가·배송비를 받아 서버가 합산하고,
 *      세모 연동 후에는 단가 자체를 받지 않는다(카탈로그·견적서가 재확정).
 *   4) **경로·결제수단** — 세모 규칙(`order-types.ts` `allowedPaymentMethods`)을 여기서
 *      먼저 거른다. 공급기업은 안전결제 + 카드·포인트 선불만, 직접 구매는 후불만. 서버(세모)가
 *      최종 판정이지만, 여기서 같은 문구로 400 을 내면 «화면은 막았는데 API 는 통과» 가 없다.
 *   5) **카드 결제 입력** — 결제창에서 고른 씨마켓 저장카드 id(+잠금 카드면 비밀번호 6자리).
 *      몰은 저장·로그하지 않고 세모로 넘긴다.
 *   6) **견적서** — 견적번호가 오면 내 견적서인지·유효기간 안인지 확인한다. 세모가 그
 *      견적서의 오퍼·단가로 잠근다(품목·수량이 다르면 세모가 400).
 */

/** 한 번에 담을 수 있는 줄 수. 세모 주문 DTO 상한과 같은 값이다. */
const MAX_LINES = 200

interface OrderRequestBody {
  shipTo?: unknown
  items?: unknown
  clientOrderKey?: unknown
  route?: unknown
  paymentMethod?: unknown
  quoteNo?: unknown
  payment?: unknown
  shipping?: unknown
  shippingTaxFree?: unknown
  shippingParts?: unknown
}

/** 본문의 품목 배열을 신뢰할 수 있는 모양으로 좁힌다. 한 줄이라도 깨졌으면 전체 거절. */
function parseLines(raw: unknown): StubOrderLine[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) return null

  const lines: StubOrderLine[] = []
  for (const entry of raw) {
    const line = entry as {
      itemId?: unknown
      name?: unknown
      spec?: unknown
      unit?: unknown
      quantity?: unknown
      unitPrice?: unknown
      unitGrossPrice?: unknown
      taxFree?: unknown
      offerId?: unknown
      supplierName?: unknown
    }

    const itemId = typeof line.itemId === 'string' ? line.itemId.trim() : ''
    const name = typeof line.name === 'string' ? line.name.trim() : ''
    const quantity = Number(line.quantity)
    const unitPrice = Number(line.unitPrice)

    if (!itemId || !name) return null
    if (!isCount(quantity, MAX_LINE_QUANTITY)) return null
    if (!isCount(unitPrice, MAX_UNIT_PRICE)) return null

    lines.push({
      itemId,
      name,
      spec: typeof line.spec === 'string' && line.spec ? line.spec : null,
      unit: typeof line.unit === 'string' && line.unit ? line.unit : null,
      quantity,
      unitPrice,
      // 스텁만 쓴다(세모 모드는 세모가 카탈로그로 재확정). 정수가 아니면 «없음» 으로 공급가액 계산.
      unitGrossPrice:
        typeof line.unitGrossPrice === 'number' && Number.isSafeInteger(line.unitGrossPrice) && line.unitGrossPrice > 0
          ? line.unitGrossPrice
          : null,
      taxFree: line.taxFree === true,
      offerId: typeof line.offerId === 'string' && line.offerId ? line.offerId : null,
      supplierName:
        typeof line.supplierName === 'string' && line.supplierName ? line.supplierName : null,
    })
  }
  return lines
}

function parseShipTo(raw: unknown): OrderShipTo | string {
  const value = raw as
    | { name?: unknown; zip?: unknown; address?: unknown; tel?: unknown }
    | undefined
  const text = (field: unknown) => (typeof field === 'string' ? field.trim() : '')

  const shipTo: OrderShipTo = {
    name: text(value?.name),
    zip: text(value?.zip),
    address: text(value?.address),
    tel: text(value?.tel) || null,
  }
  return shipToProblem(shipTo) ?? shipTo
}

function parseRoute(raw: unknown): OrderRoute {
  return raw === 'DIRECT' ? 'DIRECT' : 'SAFE'
}

function parsePaymentMethod(raw: unknown): PaymentMethod | null {
  return raw === 'CARD' || raw === 'POINT' || raw === 'TAX_INVOICE' ? raw : null
}

/** 카드 입력 — id 는 양의 정수, 비밀번호는 숫자 6자리(세모 DTO 와 같은 검증). 모양이 아니면 문구를 돌려준다. */
function parsePayment(raw: unknown): OrderPaymentInput | null | string {
  if (raw === undefined || raw === null) return null
  const value = raw as { cardId?: unknown; cardPassword?: unknown }
  const cardId = Number(value.cardId)
  if (!Number.isInteger(cardId) || cardId < 1) return '결제할 카드를 골라 주세요.'
  const password = typeof value.cardPassword === 'string' ? value.cardPassword.trim() : ''
  if (password && !/^\d{6}$/.test(password)) return '결제 확인 비밀번호는 숫자 6자리입니다.'
  return { cardId, ...(password ? { cardPassword: password } : {}) }
}

/**
 * 세모 `resolveOpenMallOrderTerms` 와 같은 표로 경로·결제수단을 확정한다.
 * 규칙 밖의 조합은 세모가 내는 것과 같은 문구로 400 — 화면이 오래된 탭이어도 말이 같다.
 *
 * 발주기관은 공급사 직접 구매 + 세금계산서 후불만이다(대표 2026-12-16, `institutionOrderTerms`). 발주기관 세션이
 * 안전결제·카드·포인트를 보내면(12-16 전에 열어 둔 화면) 여기서 400 이다 — 세모보다 몰이 먼저 좁히고, 세모는 뒤따라
 * 같은 판정을 한다.
 */
function resolveTerms(
  customerType: CustomerType,
  rawRoute: unknown,
  rawMethod: unknown,
): { route: OrderRoute; paymentMethod: PaymentMethod } | string {
  const requestedRoute = parseRoute(rawRoute)
  const requested = parsePaymentMethod(rawMethod)

  if (customerType === 'COMPANY') {
    if (requestedRoute !== 'SAFE') {
      return '공급기업·씨마켓 직원 주문은 씨마켓 구매대행(안전결제)으로만 받습니다 — 직접구매는 발주기관만 고를 수 있습니다.'
    }
    if (requested !== 'CARD' && requested !== 'POINT') {
      return '공급기업·씨마켓 직원 주문은 카드 또는 포인트 선불로만 결제할 수 있습니다(후불 불가).'
    }
    return { route: 'SAFE', paymentMethod: requested }
  }

  // 발주기관 — 공급사와 직접 계약·공급사별 후불만(대표 2026-12-16). 안전결제·카드·포인트(12-16 전에 열어 둔 화면)는 400.
  return institutionOrderTerms(rawRoute, rawMethod)
}

export async function POST(request: Request) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json(
      { message: '주문하려면 씨마켓 계정으로 로그인해 주세요.' },
      { status: 401 },
    )
  }
  // 직원은 소속 회원의 카드·포인트로만 결제한다(선불만) — 소속이 없으면 어떤 결제수단도 성립하지 않는다.
  if (payerMissing(member)) {
    return NextResponse.json({ message: PAYER_MISSING_MESSAGE }, { status: 403 })
  }

  let body: OrderRequestBody
  try {
    body = (await request.json()) as OrderRequestBody
  } catch {
    return NextResponse.json({ message: '요청 본문을 읽지 못했습니다.' }, { status: 400 })
  }

  const lines = parseLines(body.items)
  if (!lines) {
    return NextResponse.json(
      { message: `주문 품목이 올바르지 않습니다(1~${MAX_LINES}줄, 수량은 1 이상).` },
      { status: 400 },
    )
  }

  // 키가 이상하면 조용히 버리지 않고 거절한다 — 버리면 «같은 주문 두 번» 을 막는 장치도 같이 사라진다
  const clientOrderKey = clientOrderKeyOf(body.clientOrderKey)
  if (clientOrderKey === undefined) {
    return NextResponse.json({ message: '주문 요청이 올바르지 않습니다. 화면을 새로 고친 뒤 다시 시도해 주세요.' }, { status: 400 })
  }

  const shipTo = parseShipTo(body.shipTo)
  if (typeof shipTo === 'string') {
    return NextResponse.json({ message: shipTo }, { status: 400 })
  }

  // 발주기관(BUYER) / 공급기업(SUPPLIER·EMPLOYEE) — 세션 역할이 고객 유형을 정한다(보기 등급과 별개).
  const customerType: CustomerType = member.customerType
  const terms = resolveTerms(customerType, body.route, body.paymentMethod)
  if (typeof terms === 'string') {
    return NextResponse.json({ message: terms }, { status: 400 })
  }
  const { route, paymentMethod } = terms

  // 공급기업(직원 포함) 주문은 공급사를 고르지 않는다(세모가 최저가로 확정) — 이름·오퍼 지정을 지운다.
  if (customerType === 'COMPANY') {
    for (const line of lines) {
      line.supplierName = null
      line.offerId = null
    }
  }

  const payment = paymentMethod === 'CARD' ? parsePayment(body.payment) : null
  if (typeof payment === 'string') {
    return NextResponse.json({ message: payment }, { status: 400 })
  }
  if (paymentMethod === 'CARD' && !payment) {
    return NextResponse.json({ message: '결제할 카드를 골라 주세요.' }, { status: 400 })
  }

  const shipping = Math.max(0, Math.round(Number(body.shipping) || 0))
  const shippingTaxFree = Math.min(shipping, Math.max(0, Math.round(Number(body.shippingTaxFree) || 0)))
  const shippingParts = parseShippingParts(body.shippingParts)

  // 견적번호 — 내 것이어야 하고, 유효기간 안이어야 한다. 아니면 주문을 세우지 않는다:
  // 만료된 견적 단가로 품의가 났는데 주문이 다른 값으로 서면 담당자가 설명할 길이 없다.
  const quoteNo = typeof body.quoteNo === 'string' && body.quoteNo ? body.quoteNo.trim() : null
  if (quoteNo) {
    try {
      const quote = await getQuote(member.memberKey, quoteNo)
      if (!isQuoteValid(quote)) {
        return NextResponse.json(
          {
            message: '견적서 유효기간이 지났습니다. 장바구니에서 견적서를 다시 발급해 주세요.',
            code: QUOTE_UNUSABLE_CODE,
          },
          { status: 409 },
        )
      }
    } catch (error) {
      if (error instanceof OrderError && error.status === 404) {
        return NextResponse.json(
          {
            message: '견적서를 찾을 수 없습니다. 장바구니에서 견적서를 다시 발급해 주세요.',
            code: QUOTE_UNUSABLE_CODE,
          },
          { status: 400 },
        )
      }
      return toErrorResponse(error, '견적서를 확인하지 못했습니다.')
    }
  }

  try {
    const order = await createOrder({
      memberId: member.memberKey,
      payerMemberId: semoPayerMemberId(member),
      shipTo,
      lines,
      clientOrderKey,
      route,
      paymentMethod,
      quoteNo,
      payment,
      shipping,
      shippingTaxFree,
      shippingParts,
    })

    return NextResponse.json({ order }, { status: 201 })
  } catch (error) {
    // 결과를 모르는 실패(세모 응답 시간 초과·연결 끊김·5xx)는 «실패» 로 말하지 않는다 — 결제는 이미
    // 끝났을 수 있다. 5xx 로 답하면 결제 화면이 같은 주문 키를 들고 있다가, 다시 누르면 세모가 같은
    // 주문으로 이어 준다(결제됐으면 그 주문, 진행 중이면 503). 503 은 세모 문구(연동 미설정·결제 처리
    // 중)가 담당자에게 필요해서 그대로 전한다.
    if (isOutcomeUnknown(error)) {
      console.error('[shop/api/orders] 주문 결과 불명', error)
      return NextResponse.json({ message: ORDER_OUTCOME_UNKNOWN_MESSAGE }, { status: 504 })
    }
    return toErrorResponse(error, '주문을 등록하지 못했습니다.')
  }
}

const ORDER_OUTCOME_UNKNOWN_MESSAGE =
  '결제 결과를 아직 확인하지 못했습니다. 주문 내역에서 주문이 들어갔는지 먼저 확인해 주세요. ' +
  '없으면 이 화면에서 다시 누르세요 — 같은 주문으로 이어져 두 번 결제되지 않습니다.'

function isOutcomeUnknown(error: unknown): boolean {
  // 세모 시간 초과·연결 끊김은 `semoData` 가 OrderError 504·502 로 바꿔 보낸다(`semo-api.ts`) — 여기 첫 줄이 받는다
  if (error instanceof OrderError) return error.status >= 500 && error.status !== 503
  if (error instanceof Error) {
    // 바뀌기 전 모양이 다른 길로 올 때를 위한 자리: AbortSignal.timeout → TimeoutError, 연결 실패 → TypeError(fetch failed)
    return error.name === 'TimeoutError' || error.name === 'AbortError' || error.name === 'TypeError'
  }
  return false
}

/** 내 주문 내역. 남의 주문은 볼 수 없다 — 계정을 세션에서만 받기 때문이다. */
export async function GET() {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }

  try {
    const page = await listOrders(member.memberKey)
    return NextResponse.json(page)
  } catch (error) {
    return toErrorResponse(error, '주문 내역을 불러오지 못했습니다.')
  }
}

/** 배송비 세 몫 — 스텁이 화면 스냅샷을 믿는 값(세모 모드에서는 세모가 셈한다). 모양이 틀리면 없음(옛 모양으로 셈) */
function parseShippingParts(value: unknown): ShippingParts | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const whole = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null)
  const exclusiveTaxable = whole(raw.exclusiveTaxable)
  const inclusiveTaxable = whole(raw.inclusiveTaxable)
  const taxFree = whole(raw.taxFree)
  if (exclusiveTaxable === null || inclusiveTaxable === null || taxFree === null) return null
  return { exclusiveTaxable, inclusiveTaxable, taxFree }
}

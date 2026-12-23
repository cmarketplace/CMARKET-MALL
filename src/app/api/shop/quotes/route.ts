import { NextResponse } from 'next/server'

import { toErrorResponse } from '@/lib/api-errors'
import { combine, type CombinationMode } from '@/lib/cart-combination'
import { fetchProductsByIds, maskProducts } from '@/lib/catalog'
import {
  clampPeople,
  estimateMonthly,
  SUBSCRIPTION_PLANS,
} from '@/config/subscriptions'
import { forDirectContract } from '@/lib/direct-offers'
import { createQuote, listQuotes } from '@/lib/quotes'
import type { QuoteLine } from '@/lib/quote-types'
import { getShopMember } from '@/lib/shop-member'
import { orderRouteFor } from '@/lib/order-types'
import { isCount, MAX_LINE_QUANTITY } from '@/lib/input-caps'

/**
 * 견적서 발급 — «견적서 먼저, 주문은 결재 후».
 *
 * 단가는 **서버가 카탈로그에서 다시 잡는다.** 화면이 보낸 것은 «어느 품목을 몇 개, 어느
 * 업체로» 뿐이다. 견적서는 품의에 붙는 종이라 화면 스냅샷 값을 그대로 찍으면 안 된다.
 *
 * 명의는 세션에서만 온다(로그인 없으면 401) — 견적서에 기관·담당자가 실려야 하기 때문이다.
 *
 * 공급기업(SUPPLIER·EMPLOYEE — 세션 역할로 정한 `customerType`)의 견적은 주문과 같은 규칙으로 만든다:
 * 안전결제 고정, 업체 조합은 무조건 최저가(손으로 고른 업체·«업체 최소화» 무시). 그래야 그 견적번호로
 * 낸 주문이 세모가 실제로 세울 주문(최저가·씨마켓 구매대행)과 같다. 공급사명을 가릴지는 보기 등급(tier)이다.
 *
 * 견적서의 경로도 손님이 아니라 고객 유형이 정한다(`orderRouteFor`, 대표 2026-12-16) — 발주기관은 공급사 직접 구매,
 * 기업은 안전결제. 주문과 같은 값이라 견적서의 계약 상대·계산서가 그 번호로 낸 주문과 어긋나지 않는다.
 */

const MAX_LINES = 200

interface CartQuoteBody {
  kind?: 'CART'
  mode?: unknown
  items?: unknown
}

interface SubscriptionQuoteBody {
  kind: 'SUBSCRIPTION'
  planKey?: unknown
  people?: unknown
  frequencyIndex?: unknown
}

function parseMode(raw: unknown): CombinationMode {
  // 예전 탭이 보내는 «직접 고르기»('manual') 등 모르는 값은 최저가 조합이다 — 고른 업체는 줄마다 `offerId` 로 온다.
  return raw === 'single' ? 'single' : 'best'
}

export async function POST(request: Request) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json(
      { message: '견적서를 받으려면 씨마켓 계정으로 로그인해 주세요.' },
      { status: 401 },
    )
  }

  let body: CartQuoteBody | SubscriptionQuoteBody
  try {
    body = (await request.json()) as CartQuoteBody | SubscriptionQuoteBody
  } catch {
    return NextResponse.json({ message: '요청 본문을 읽지 못했습니다.' }, { status: 400 })
  }

  try {
    if (body.kind === 'SUBSCRIPTION') {
      const plan = SUBSCRIPTION_PLANS.find(item => item.key === body.planKey)
      if (!plan) return NextResponse.json({ message: '구독 상품을 확인해 주세요.' }, { status: 400 })

      const people = clampPeople(Number(body.people))
      const frequencyIndex = Math.min(
        plan.frequencies.length - 1,
        Math.max(0, Number(body.frequencyIndex) || 0),
      )
      const quote = await createQuote({
        memberId: member.memberKey,
        kind: 'SUBSCRIPTION',
        // 발주기관 구독은 주기마다 공급사와 직접 거래한다(12-16) — 어느 공급사인지는 그 주기 주문이 정하므로
        // 계약 상대를 적지 않는다(null). 기업은 종전대로 안전결제(씨마켓 1곳)다.
        route: orderRouteFor(member.customerType) === 'SAFE' ? 'SAFE' : null,
        lines: [],
        shipping: 0,
        subscription: {
          planKey: plan.key,
          planName: plan.name,
          people,
          frequencyLabel: plan.frequencies[frequencyIndex].label,
          monthlyEstimate: estimateMonthly(plan, people, frequencyIndex),
        },
      })
      return NextResponse.json({ quote }, { status: 201 })
    }

    const raw = Array.isArray(body.items) ? body.items : []
    if (raw.length === 0 || raw.length > MAX_LINES) {
      return NextResponse.json(
        { message: `견적 품목이 올바르지 않습니다(1~${MAX_LINES}줄).` },
        { status: 400 },
      )
    }

    // 줄마다 `offerId` 가 오면 발주기관이 직접 고른 업체다(아래 조합이 그 줄을 그 업체로 고정한다).
    // 그 상품에 없는 오퍼거나 지금 수량을 받지 않으면 조합이 방식대로 정한다(`cart-combination.ts` `pinnedOffer`).
    const requested = raw
      .map(entry => {
        const line = entry as { itemId?: unknown; quantity?: unknown; offerId?: unknown }
        const itemId = typeof line.itemId === 'string' ? line.itemId.trim() : ''
        const quantity = Number(line.quantity)
        const offerId = typeof line.offerId === 'string' && line.offerId.trim() ? line.offerId.trim() : null
        return itemId && isCount(quantity, MAX_LINE_QUANTITY) ? { itemId, quantity, offerId } : null
      })
      .filter((line): line is { itemId: string; quantity: number; offerId: string | null } => Boolean(line))

    if (requested.length !== raw.length) {
      return NextResponse.json({ message: '견적 품목의 수량을 확인해 주세요.' }, { status: 400 })
    }

    // 견적서는 손님이 보는 종이다 — 손님 등급대로 접은 상품으로 만든다(공급사명이 새지 않게).
    const products = maskProducts(
      await fetchProductsByIds(requested.map(line => line.itemId)),
      member.tier,
    )
    // 발주기관 견적은 직접 계약을 받는 업체로만 조합한다(대표 2026-12-21) — 장바구니·결제 화면과 같은 업체가 잡힌다.
    const byId = new Map(
      products.map(product => [
        product.id,
        member.customerType === 'COMPANY' ? product : forDirectContract(product),
      ]),
    )
    const missing = requested.filter(line => !byId.has(line.itemId))
    if (missing.length > 0) {
      return NextResponse.json(
        { message: '더 이상 판매하지 않는 품목이 있습니다. 장바구니를 새로고침해 주세요.' },
        { status: 409 },
      )
    }

    // 공급기업은 업체도 조합 방식도 고르지 않는다 — 언제나 최저가 조합으로 만든다(줄에 실린 업체도 버린다).
    const isCompany = member.customerType === 'COMPANY'
    const result = combine(
      requested.map(line => ({
        product: byId.get(line.itemId)!,
        quantity: line.quantity,
        offerId: isCompany ? null : line.offerId,
      })),
      isCompany ? 'best' : parseMode(body.mode),
    )

    const lines: QuoteLine[] = result.lines.map(line => ({
      itemId: line.product.id,
      name: line.product.name,
      spec: [line.product.spec1, line.product.spec2].filter(Boolean).join(' ') || null,
      unit: line.product.unit || null,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      unitGrossPrice: line.unitGrossPrice,
      taxFree: line.taxFree,
      offerId: line.offer.offerId,
      supplierName: line.offer.supplierName,
    }))

    const quote = await createQuote({
      memberId: member.memberKey,
      kind: 'CART',
      // 화면이 보낸 경로(옛 탭의 SAFE 등)는 읽지 않는다 — 주문 API 가 받는 경로와 같아야 한다.
      route: orderRouteFor(member.customerType),
      lines,
      shipping: result.shipping,
      shippingTaxFree: result.shippingTaxFree,
      shippingParts: result.shippingParts,
      subscription: null,
    })
    return NextResponse.json({ quote }, { status: 201 })
  } catch (error) {
    return toErrorResponse(error, '견적서를 발급하지 못했습니다.')
  }
}

/** 내 견적서 목록. */
export async function GET() {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }
  try {
    return NextResponse.json({ quotes: await listQuotes(member.memberKey) })
  } catch (error) {
    return toErrorResponse(error, '견적서 목록을 불러오지 못했습니다.')
  }
}

import { NextResponse } from 'next/server'

import { toErrorResponse } from '@/lib/api-errors'
import { OrderError } from '@/lib/orders'
import { chargePoints } from '@/lib/payment-options'
import { parsePointCharge } from '@/lib/point-charge'
import {
  getShopMember,
  PAYER_MISSING_MESSAGE,
  payerMissing,
  semoPayerMemberId,
} from '@/lib/shop-member'

export const dynamic = 'force-dynamic'
// 카드 승인 왕복(세모 → 씨마켓 → 카드사, 최대 30초)을 기다린다.
export const maxDuration = 60

const OUTCOME_UNKNOWN_MESSAGE =
  '카드 충전 결과를 아직 확인하지 못했습니다. 잠시 후 다시 눌러 주세요. 같은 충전으로 이어져 두 번 결제되지 않습니다.'

/**
 * 포인트 카드 충전 — 기업이 주문을 확정하다 잔액이 모자랄 때 저장 카드로 모자란 만큼을 채운다(대표 2026-12-16).
 *
 * 브라우저와 세모 사이의 유일한 통로다 — 파트너 키는 서버에만 있고 브라우저는 세모를 직접 부르지 않는다.
 * 「누구의 카드로」 는 본문이 아니라 **세션**에서만 온다. 발주기관은 403(세모도 403 이다).
 *
 * 상태는 그대로 올려 보낸다: 402 카드 거절 · 409 같은 충전 진행 중/결과 모름 · 503 세모가 답을 못 받음.
 * 그 밖에 결과를 모르는 실패(시간 초과·연결 끊김·5xx)는 504 로 답한다 — 화면은 409·5xx 면 같은 충전 키를 들고
 * 있다가 다시 보내야 카드가 두 번 승인되지 않는다(`point-charge.ts` `keepsChargeKey`).
 */
export async function POST(request: Request) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }
  if (member.customerType !== 'COMPANY') {
    return NextResponse.json(
      { message: '포인트 카드 충전은 공급기업·씨마켓 직원 계정만 쓸 수 있습니다.' },
      { status: 403 },
    )
  }
  if (payerMissing(member)) {
    return NextResponse.json({ message: PAYER_MISSING_MESSAGE }, { status: 403 })
  }

  const input = parsePointCharge(await request.json().catch(() => null))
  if (typeof input === 'string') {
    return NextResponse.json({ message: input }, { status: 400 })
  }

  try {
    return NextResponse.json(await chargePoints(member.memberKey, semoPayerMemberId(member), input))
  } catch (error) {
    if (error instanceof OrderError && (error.status < 500 || error.status === 503)) {
      return toErrorResponse(error, OUTCOME_UNKNOWN_MESSAGE)
    }
    console.error('[shop/api/point-charges] 충전 결과 불명', input.chargeKey, error)
    return NextResponse.json({ message: OUTCOME_UNKNOWN_MESSAGE }, { status: 504 })
  }
}

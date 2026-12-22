import { NextResponse } from 'next/server'

import { toPartActionErrorResponse } from '@/lib/api-errors'
import { CANCEL_REASON_MAX, CANCEL_REASON_MIN, partActionMessage } from '@/lib/order-parts'
import { requestPartCancel } from '@/lib/orders'
import { getShopMember } from '@/lib/shop-member'

/**
 * «이 업체 몫 취소 요청»(세모 #2253) — 사유만 본문으로 받고, 누가 요청하는지는 **세션**이 정한다.
 * 요청만으로는 주문이 바뀌지 않는다. 씨마켓 관리자가 승인하면 그 몫만 취소된다.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ orderNo: string; unitId: string }> },
) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }

  const { orderNo, unitId } = await params
  const body = (await request.json().catch(() => null)) as { reason?: unknown } | null
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
  if (reason.length < CANCEL_REASON_MIN || reason.length > CANCEL_REASON_MAX) {
    return NextResponse.json({ message: partActionMessage('cancel-request', 400, null), code: null }, { status: 400 })
  }

  try {
    const order = await requestPartCancel(member.memberKey, orderNo, unitId, reason)
    return NextResponse.json({ order })
  } catch (error) {
    return toPartActionErrorResponse(error, 'cancel-request')
  }
}

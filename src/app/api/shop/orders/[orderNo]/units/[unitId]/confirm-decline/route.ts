import { NextResponse } from 'next/server'

import { toPartActionErrorResponse } from '@/lib/api-errors'
import { confirmUnitDecline } from '@/lib/orders'
import { getShopMember } from '@/lib/shop-member'

/**
 * 업체 거절 «취소 확정» — 주문 상세의 거절 칸 단추가 부른다(세모 #2247 `…/units/:unitId/confirm-decline`).
 *
 * 구매확정(`../confirm/route.ts`)과 같이 누가 누르는지는 **세션**이 정한다. 본문은 읽지 않는다. 몰 서버가 먼저 소유를
 * 보고(남의 주문은 404), 세모에는 세션의 sub 를 employeeNo 로 보낸다. 업체가 그새 회수했으면 세모가 409 로 답한다.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ orderNo: string; unitId: string }> },
) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }

  const { orderNo, unitId } = await params

  try {
    const order = await confirmUnitDecline(member.memberKey, orderNo, unitId)
    return NextResponse.json({ order })
  } catch (error) {
    return toPartActionErrorResponse(error, 'confirm-decline')
  }
}

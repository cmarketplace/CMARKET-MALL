import { NextResponse } from 'next/server'

import { toPartActionErrorResponse } from '@/lib/api-errors'
import { confirmOrderUnit } from '@/lib/orders'
import { getShopMember } from '@/lib/shop-member'

/**
 * 업체 몫 하나 구매확정 — 주문 상세의 «구매확정» 단추가 부른다(세모 data-47 `…/units/:unitId/confirm`).
 *
 * 누가 누르는지는 **세션**이 정한다 — 취소(`../../cancel/route.ts`)와 같다. 본문은 읽지 않는다: 브라우저가 보낸
 * 사번을 믿으면 남의 주문을 확정할 수 있다. 몰 서버가 먼저 소유를 보고(남의 주문은 404), 세모에는 세션의 sub 를
 * employeeNo 로 보낸다. 세모는 이미 확정한 몫에 200 으로 같은 답을 준다(두 번 눌러도 한 번).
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
    const order = await confirmOrderUnit(member.memberKey, orderNo, unitId)
    return NextResponse.json({ order })
  } catch (error) {
    return toPartActionErrorResponse(error, 'confirm')
  }
}

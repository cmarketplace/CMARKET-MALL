import { NextResponse } from 'next/server'

import { toPartActionErrorResponse } from '@/lib/api-errors'
import { answerUnitChange } from '@/lib/orders'
import { getShopMember } from '@/lib/shop-member'

/**
 * 대체 제안에 «동의»(accept)·«거절»(reject) — 주문 상세의 변경 제안 칸이 부른다(세모 #2250).
 *
 * 업체 거절 «취소 확정»(`../../../units/[unitId]/confirm-decline/route.ts`)과 같이 누가 누르는지는 **세션**이 정하고
 * 본문은 읽지 않는다. 몰 서버가 먼저 소유를 보고(남의 주문은 404), 세모에는 세션의 sub 를 employeeNo 로 보낸다.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ orderNo: string; changeId: string; answer: string }> },
) {
  const { orderNo, changeId, answer } = await params
  if (answer !== 'accept' && answer !== 'reject') {
    return NextResponse.json({ message: '없는 주소입니다.' }, { status: 404 })
  }

  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }

  try {
    const order = await answerUnitChange(member.memberKey, orderNo, changeId, answer)
    return NextResponse.json({ order })
  } catch (error) {
    return toPartActionErrorResponse(error, answer === 'accept' ? 'change-accept' : 'change-reject')
  }
}

import { NextResponse } from 'next/server'

import { toErrorResponse } from '@/lib/api-errors'
import { getOrder } from '@/lib/orders'
import { getShopMember } from '@/lib/shop-member'

/**
 * 내 주문 1건 — 주문 완료 화면이 브라우저에서 부른다.
 *
 * 완료 화면이 서버에서만 조회하면 그 조회가 실패했을 때 손님이 할 수 있는 일이 새로고침뿐이다.
 * 브라우저가 부르면 «다시 불러오기» 를 그 자리에서 누를 수 있다. 소유 확인은 `getOrder` 가 한다 —
 * 남의 주문번호는 «없는 주문»(404)이다.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orderNo: string }> },
) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }

  const { orderNo } = await params

  try {
    const order = await getOrder(member.memberKey, orderNo)
    return NextResponse.json({ order })
  } catch (error) {
    return toErrorResponse(error, '주문을 불러오지 못했습니다.')
  }
}

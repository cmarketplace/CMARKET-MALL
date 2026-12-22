import { NextResponse } from 'next/server'

import { toPartActionErrorResponse } from '@/lib/api-errors'
import { PAYER_NAME_MAX } from '@/lib/order-parts'
import { markPartPaymentSent, undoPartPaymentSent } from '@/lib/orders'
import { getShopMember } from '@/lib/shop-member'

/**
 * 공급사 직접 구매 대금 «보냈어요»(POST) · 되돌리기(DELETE) — 세모 data-47 `…/units/:unitId/payment-sent`.
 *
 * 신원은 세션이 정하고 몰 서버가 먼저 소유를 본다(취소와 같다). 세모에는 세션의 sub 를 employeeNo 로 싣는다(#2236 —
 * 구매확정과 같은 모양). 본문에서 받는 것은 보낸 사람 이름(선택)뿐이다 —
 * 돈은 몰도 세모도 옮기지 않는다. 기관이 업체 계좌로 보낸 뒤 «보냈다» 고 알리는 표시이고, 업체가 입금을 확인하면 끝난다.
 * 다시 보내도 세모는 처음 값을 그대로 둔다(멱등) — 이름을 고치려면 DELETE 로 무르고 다시 보낸다.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ orderNo: string; unitId: string }> },
) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as { payerName?: unknown } | null
  const raw = typeof body?.payerName === 'string' ? body.payerName.trim() : ''
  if (raw.length > PAYER_NAME_MAX) {
    return NextResponse.json({ message: `보낸 사람 이름은 ${PAYER_NAME_MAX}자까지 적을 수 있어요.` }, { status: 400 })
  }

  const { orderNo, unitId } = await params

  try {
    const order = await markPartPaymentSent(member.memberKey, orderNo, unitId, raw || null)
    return NextResponse.json({ order })
  } catch (error) {
    return toPartActionErrorResponse(error, 'payment-sent')
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ orderNo: string; unitId: string }> },
) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }

  const { orderNo, unitId } = await params

  try {
    const order = await undoPartPaymentSent(member.memberKey, orderNo, unitId)
    return NextResponse.json({ order })
  } catch (error) {
    return toPartActionErrorResponse(error, 'payment-undo')
  }
}

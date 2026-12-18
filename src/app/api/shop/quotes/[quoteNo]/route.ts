import { NextResponse } from 'next/server'

import { toErrorResponse } from '@/lib/api-errors'
import { getQuote } from '@/lib/quotes'
import { getShopMember } from '@/lib/shop-member'

/**
 * 내 견적서 1건 — «견적서 보기»(`/shop/quotes/:quoteNo`) 화면이 브라우저에서 부른다.
 *
 * 소유는 세션의 memberKey 하나로 가른다(주문 1건 조회와 같은 방식) — `getQuote` 가 세모에 번호와
 * ownerKey 를 함께 보내고, 돌아온 ownerKey 를 한 번 더 대조한다. 남의 견적번호는 «없는 견적서»(404)다.
 * 존재 여부도 새지 않게 «권한 없음» 으로 답하지 않는다.
 *
 * 브라우저가 부르는 까닭: 조회가 실패했을 때 그 자리에서 «다시 불러오기» 를 누를 수 있게 하려는 것이다.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ quoteNo: string }> },
) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }

  const { quoteNo } = await params
  let trimmed = quoteNo.trim()
  try {
    trimmed = decodeURIComponent(trimmed)
  } catch {
    // 잘못 인코딩된 주소 — 받은 그대로 찾는다(없으면 404).
  }
  // 세모 견적번호는 «Q-YYYYMMDD-NNNN» 모양이다. 엉뚱한 긴 값은 세모까지 보내지 않고 «없음» 으로 답한다.
  if (!trimmed || trimmed.length > 60) {
    return NextResponse.json({ message: '견적서를 찾을 수 없습니다.' }, { status: 404 })
  }

  try {
    const quote = await getQuote(member.memberKey, trimmed)
    return NextResponse.json({ quote })
  } catch (error) {
    return toErrorResponse(error, '견적서를 불러오지 못했습니다.')
  }
}

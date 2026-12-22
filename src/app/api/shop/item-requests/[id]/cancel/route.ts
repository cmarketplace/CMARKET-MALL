import { NextResponse } from 'next/server'

import { toErrorResponse } from '@/lib/api-errors'
import { cancelItemRequest } from '@/lib/item-requests'
import { getShopMember } from '@/lib/shop-member'

/** 물품등록 요청 거두기 — 접수·확인 중일 때만. 담당자가 끝낸 요청은 세모가 409 와 까닭을 준다. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }

  const { id } = await context.params
  try {
    await cancelItemRequest(member.memberKey, id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return toErrorResponse(error, '요청을 취소하지 못했습니다.')
  }
}

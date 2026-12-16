import { NextResponse } from 'next/server'

import { toErrorResponse } from '@/lib/api-errors'
import { parseItemRequest } from '@/lib/item-request-validate'
import { createItemRequest } from '@/lib/item-requests'
import { getShopMember } from '@/lib/shop-member'

/** 링크로 물품등록 요청 — 명의는 세션에서만 온다. 본문으로 받으면 남의 이름으로 요청이 선다. */
export async function POST(request: Request) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '요청을 보내려면 씨마켓 계정으로 로그인해 주세요.' }, { status: 401 })
  }

  const parsed = parseItemRequest(await request.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ message: parsed.message }, { status: 400 })

  try {
    return NextResponse.json({ request: await createItemRequest(member.memberKey, parsed.value) }, { status: 201 })
  } catch (error) {
    return toErrorResponse(error, '요청을 접수하지 못했습니다. 잠시 후 다시 보내 주세요.')
  }
}

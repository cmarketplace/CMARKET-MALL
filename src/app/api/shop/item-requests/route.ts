import { NextResponse } from 'next/server'

import { toErrorResponse } from '@/lib/api-errors'
import { parseItemRequest } from '@/lib/item-request-validate'
import { createItemRequest, listItemRequests } from '@/lib/item-requests'
import { getShopMember } from '@/lib/shop-member'

/**
 * 링크로 물품등록 요청 — 남기기·내 목록. 원장은 세모다(`item-requests.ts`, 세모 #2167).
 *
 * 명의(ownerKey)는 세션에서만 온다(로그인 없으면 401) — 본문으로 받으면 남의 이름으로 요청이 서고, 남의 휴대폰으로
 * 등록 알림 문자가 간다. 칸 검증은 화면과 같은 함수(`item-request-validate.ts`)이고, 세모가 한 번 더 본다.
 */

export async function POST(request: Request) {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '요청을 보내려면 씨마켓 계정으로 로그인해 주세요.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: '요청 본문을 읽지 못했습니다.' }, { status: 400 })
  }

  const parsed = parseItemRequest(body)
  if (!parsed.ok) return NextResponse.json({ message: parsed.message }, { status: 400 })

  try {
    return NextResponse.json({ request: await createItemRequest(member.memberKey, parsed.value) }, { status: 201 })
  } catch (error) {
    return toErrorResponse(error, '요청을 접수하지 못했습니다. 잠시 후 다시 보내 주세요.')
  }
}

/** 내 물품등록 요청 — 최근 100건. */
export async function GET() {
  const member = await getShopMember()
  if (!member) {
    return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  }
  try {
    return NextResponse.json({ items: await listItemRequests(member.memberKey) })
  } catch (error) {
    return toErrorResponse(error, '물품등록 요청을 불러오지 못했습니다.')
  }
}

import { NextResponse } from 'next/server'

import { stubRegisterCard } from '@/lib/postpaid-mall-stub'
import { isSemoConfigured } from '@/lib/semo-api'
import { getShopMember, isDemoMode } from '@/lib/shop-member'

/**
 * 예시 카드 등록 창 — 키 없는 로컬·데모에서 씨마켓의 카드 등록 창 자리를 대신한다. 열면 예시 카드 한 장이
 * 등록된다(카드 정보를 받지 않는다). 데모 신원이 없거나 세모에 연결된 환경에서는 404 다.
 */
export async function GET() {
  const member = isDemoMode() && !isSemoConfigured() ? await getShopMember() : null
  if (!member) return NextResponse.json({ message: 'Not found' }, { status: 404 })

  stubRegisterCard(member.memberKey)
  return new NextResponse(
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
      '<title>카드 등록 (예시)</title><body style="font-family:system-ui;padding:32px;line-height:1.6">' +
      '<h1 style="font-size:18px">예시 카드를 등록했습니다</h1>' +
      '<p>씨마켓의 카드 등록 창 자리입니다. 이 창을 닫고 주문 화면으로 돌아가세요.</p>' +
      '<button type="button" onclick="window.close()">창 닫기</button></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  )
}

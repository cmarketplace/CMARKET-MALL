import { NextResponse } from 'next/server'

import { stubRegisterCard } from '@/lib/postpaid-mall-stub'
import { isSemoConfigured } from '@/lib/semo-api'
import { getShopMember, isDemoMode } from '@/lib/shop-member'

/**
 * 예시 카드 등록 창 — 데모 신원(`SHOP_DEMO_MEMBER`)이 켜진 로컬·미리보기에서 씨마켓 카드 등록 창 자리를 대신한다.
 * 열면 예시 카드 한 장이 그 기업의 스텁 카드 목록에 생긴다(카드 정보를 받지 않는다).
 *
 * `/api/demo/role` 과 같은 문(`isDemoMode` — 운영 배포에서는 값이 있어도 꺼진다)에 더해, 세모에 연결된 환경과
 * 기업이 아닌 신원에서는 404 다 — 스텁 원장이 아닌 곳에 예시 카드를 심지 않는다.
 */
export async function GET() {
  const member = isDemoMode() && !isSemoConfigured() ? await getShopMember() : null
  if (!member || member.customerType !== 'COMPANY') {
    return NextResponse.json({ message: 'Not found' }, { status: 404 })
  }

  stubRegisterCard(member.memberKey)
  return new NextResponse(
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
      '<title>카드 등록 (예시)</title><body style="font-family:system-ui;padding:32px;line-height:1.6;color:#191f28">' +
      '<h1 style="font-size:18px">예시 카드를 등록했습니다</h1>' +
      '<p>씨마켓 카드 등록 창 자리입니다. 이 창을 닫고 주문 화면으로 돌아가면 카드가 나타납니다.</p>' +
      '<button type="button" onclick="window.close()" style="min-height:44px;padding:0 20px">창 닫기</button></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  )
}

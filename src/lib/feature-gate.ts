import { NextResponse } from 'next/server'

import type { MallFeatureKey } from '@/lib/mall-config-types'
import { featureEnabled } from '@/lib/semo-config'

/**
 * API 라우트 첫 줄 — 세모 몰 기능 스위치가 꺼져 있으면 404 응답을, 켜져 있으면 null 을 준다.
 *
 *   const off = await featureOff('ORDER_CSV')
 *   if (off) return off
 *
 * 화면에서 진입점을 감추는 것만으로는 부족하다 — 주소를 아는 사람이 직접 부르면 꺼진 기능이 돈다.
 * route.ts 안에 두지 않는 이유: Next 는 라우트 파일의 export 를 HTTP 메서드로 검증한다.
 */
export async function featureOff(key: MallFeatureKey): Promise<NextResponse | null> {
  if (await featureEnabled(key)) return null
  return NextResponse.json({ message: '없는 기능입니다.' }, { status: 404 })
}

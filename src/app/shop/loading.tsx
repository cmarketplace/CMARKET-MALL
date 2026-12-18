import { LoaderCircle } from 'lucide-react'

import ShopStatusPage from '@/components/Shop/ShopStatusPage'

/**
 * 몰 화면이 세모 자료를 받는 동안 — 빈 흰 화면 대신 몰 머리말·메뉴와 «불러오는 중» 을 먼저 보인다.
 * 메뉴가 먼저 서 있으므로 기다리다가 다른 화면으로 바로 옮겨 갈 수 있다.
 * 돌아가는 그림표는 «동작 줄이기» 설정이면 멈춰 있다.
 */
export default function ShopLoading() {
  return (
    <ShopStatusPage>
      <div role="status" aria-live="polite" className="flex flex-col items-center py-24 text-center">
        <LoaderCircle size={28} strokeWidth={1.6} aria-hidden="true" className="text-primary motion-safe:animate-spin" />
        <p className="text-muted mt-4 text-sm">화면을 불러오는 중입니다</p>
      </div>
    </ShopStatusPage>
  )
}

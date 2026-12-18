import { LoadingScreen } from '@/components/Shop/LoadingScreen'
import ShopStatusPage from '@/components/Shop/ShopStatusPage'

/**
 * 몰 화면이 세모 자료를 받는 동안 — 빈 흰 화면 대신 몰 머리말·메뉴와 로딩 로고를 먼저 보인다.
 * 메뉴가 먼저 서 있으므로 기다리다가 다른 화면으로 바로 옮겨 갈 수 있다.
 * 로고는 «동작 줄이기» 설정이면 멈춰 있다.
 */
export default function ShopLoading() {
  return (
    <ShopStatusPage>
      <LoadingScreen className="min-h-[50vh]" />
    </ShopStatusPage>
  )
}

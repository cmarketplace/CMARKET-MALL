import Benefits from '@/components/Landing/Benefits'
import CategoryStrip from '@/components/Landing/CategoryStrip'
import ClosingCTA from '@/components/Landing/ClosingCTA'
import HowItWorks from '@/components/Landing/HowItWorks'
import LandingFooter from '@/components/Landing/LandingFooter'
import LandingHeader from '@/components/Landing/LandingHeader'
import VideoHero from '@/components/Landing/VideoHero'

/**
 * 랜딩 — 핵심 다섯 덩어리만 둔다(2026-12-17 대표 «너무 많은 컨텐츠, 가능한 핵심만 · 세모네모에 맞게»).
 *
 *   1. 첫 장면 한 문장과 «상품 보러 가기»
 *   2. 상품 분류 카드
 *   3. 좋은 점 세 가지 — 여러 업체 가격 비교 · 법적구매 실적 인정 기업 표시 · 기관과 기업에 맞는 결제
 *   4. 이용 방법 세 걸음 — 찾기 → 업체 비교 → 주문
 *   5. 마지막 단추와 바닥글
 *
 * 공동구매·사무실 관리·단가계약·구해드림 같은 기능은 몰 안 메뉴(`ShopNav.tsx`)가 맡는다.
 * 랜딩에 다시 늘어놓지 않는다 — 같은 소개가 몰 안팎에 두 벌 있으면 한쪽이 늦게 고쳐져 어긋난다.
 *
 * 적는 말은 **지금 운영에서 되는 것만**이다. 아직 합쳐지지 않은 기능(포인트 카드 충전 팝업,
 * 발주기관 직접 계약 전용, 물품등록 요청)은 되는 것처럼 쓰지 않는다. 공개 화면이라 단가도 그리지 않는다.
 *
 * 한국어 줄바꿈은 낱말 단위로(`break-keep`) — «담|깁니다» 처럼 낱말 중간에서 끊기지 않게 한다.
 *
 * 요청마다 달라지는 값(대상·날짜·집계)이 없어 정적으로 그린다.
 */
export default function LandingPage() {
  return (
    <div className="landing-theme flex flex-1 flex-col break-keep">
      <LandingHeader />

      <main className="flex-1">
        <VideoHero />

        {/* 히어로 바로 아래 낮은 띠 — 몰의 갈래를 한 줄로 훑는다 */}
        <CategoryStrip />

        <Benefits />

        <HowItWorks />

        <ClosingCTA />
      </main>

      <LandingFooter />
    </div>
  )
}

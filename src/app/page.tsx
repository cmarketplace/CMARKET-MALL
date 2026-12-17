import BuyerDay from '@/components/Landing/BuyerDay'
import CategoryWall from '@/components/Landing/CategoryWall'
import ClosingCTA from '@/components/Landing/ClosingCTA'
import Hero from '@/components/Landing/Hero'
import LandingFooter from '@/components/Landing/LandingFooter'
import LandingHeader from '@/components/Landing/LandingHeader'
import PointCompare from '@/components/Landing/PointCompare'
import PointMandatory from '@/components/Landing/PointMandatory'
import PointPayment from '@/components/Landing/PointPayment'
import StickyBuyBar from '@/components/Landing/StickyBuyBar'
import BuyerTools from '@/components/Landing/Tools/BuyerTools'

/**
 * 랜딩 — 잘 팔리는 상품 상세페이지의 순서를 따른다(2026-12-17 대표 «상품 상세페이지처럼 사람을 훅킹해야해»).
 *
 *   1. 붙잡기   «같은 물건, 더 비싸게 사고 있진 않나요?» + 가격표가 붙는 무대
 *   2. 공감     구매 담당자의 하루
 *   3. 증거     가격 비교 · 법적구매 실적 · 결제
 *   4. 진열     상품 갈래 다섯
 *   5. 도구     의무구매 계산 · 예산 채우기 · 기관별 품목 · 법정 점검(섹션 하나에 탭으로)
 *   6. 행동     마지막 단추(휴대폰은 아래에 늘 붙는 단추)
 *
 * 같은 날 먼저 받은 말 «핵심만, 세모네모에 맞게» 도 그대로다. 공동구매·사무실 관리·단가계약·구해드림은
 * 몰 안 메뉴(`ShopNav.tsx`)가 맡고 랜딩에 다시 늘어놓지 않는다 — 소개가 두 벌이면 한쪽이 늦게 고쳐진다.
 *
 * 적는 말은 **지금 운영에서 되는 것만**이다. 아직 합쳐지지 않은 기능(포인트 카드 충전 팝업, 발주기관 직접
 * 계약 전용, 물품등록 요청)은 되는 것처럼 쓰지 않는다. 공개 화면이라 실제 단가도 그리지 않는다 — 화면 속
 * 가격은 모두 예시이고 그 자리에 예시라고 적는다.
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
        <Hero />
        <BuyerDay />
        <PointCompare />
        <PointMandatory />
        <PointPayment />
        <CategoryWall />
        <BuyerTools />
        <ClosingCTA />
      </main>

      <LandingFooter />
      <StickyBuyBar />
    </div>
  )
}

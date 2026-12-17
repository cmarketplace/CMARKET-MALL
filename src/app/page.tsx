import BeforeAfter from "@/components/Landing/BeforeAfter";
import CategoryStrip from "@/components/Landing/CategoryStrip";
import ClosingCTA from "@/components/Landing/ClosingCTA";
import LandingFooter from "@/components/Landing/LandingFooter";
import LandingHeader from "@/components/Landing/LandingHeader";
import MandatoryBadges from "@/components/Landing/MandatoryBadges";
import Payment from "@/components/Landing/Payment";
import PriceCompare from "@/components/Landing/PriceCompare";
import StickyBuyBar from "@/components/Landing/StickyBuyBar";
import BuyerTools from "@/components/Landing/Tools/BuyerTools";
import VideoHero from "@/components/Landing/VideoHero";

/**
 * 랜딩 — **처음 디자인을 이어받고**, 순서만 잘 팔리는 상품 상세페이지처럼 다시 짰다.
 *
 * 2026-12-17 대표 말씀 세 가지가 함께 걸려 있다.
 *   · «핵심만, 세모네모에 맞게» · «상품 상세페이지처럼 사람을 훅킹해야해»
 *   · «히어로 지우지 말고 원래 배포되어 있는 디자인 컨셉은 가져가면서 새로 만들어줘»
 *
 * 그래서 영상 히어로와 파스텔 상품 띠는 **손대지 않고**, 아래 섹션도 같은 규칙으로 그린다:
 * 흰 면과 옅은 보라 면을 번갈아, 가운데 제목에 보라 강조어 하나, 24px 둥근 카드, 강조 카드는 남색.
 * 짙은 배경으로 화면을 덮거나 새 색을 들이지 않는다(그렇게 했다가 되돌렸다).
 *
 *   1. 영상 히어로 · 상품 띠      (예전 그대로)
 *   2. 붙잡는 질문과 지금까지 ↔ 세모네모
 *   3. 가격 비교 → 의무구매 실적 → 결제
 *   4. 구매 담당자 도구(섹션 하나에 탭으로)
 *   5. 마지막 문. 휴대폰은 아래에 붙는 단추
 *
 * 공동구매·사무실 관리·단가계약·구해드림은 몰 안 메뉴(`ShopNav.tsx`)가 맡는다. 적는 말은 **지금 운영에서
 * 되는 것만**이고, 공개 화면이라 실제 단가는 그리지 않는다 — 화면 속 가격은 예시이고 예시라고 적는다.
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

        {/* 히어로 위로 올라와 덮는 본문 — 흰 면이 히어로(sticky)를 가린다.
            맨 위(영상 화면 가득)에서는 화면 끝에 붙어 있다가 영상이 줄어들 때 함께 올라온다 */}
        <div className="landing-hero-follow relative z-10 bg-white">
          {/* 히어로와 첫 섹션 사이의 낮은 띠 — 몰의 갈래를 한 줄로 훑는다 */}
          <CategoryStrip />

          <BeforeAfter />
          <PriceCompare />
          <MandatoryBadges />
          <Payment />
          <BuyerTools />
          <ClosingCTA />
        </div>
      </main>

      <LandingFooter />
      <StickyBuyBar />
    </div>
  );
}

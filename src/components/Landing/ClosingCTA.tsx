import Link from "next/link";

import { TENANT } from "@/config/tenant";

import {
  landingButtonClass,
  SECTION_TITLE_CLASS,
  SECTION_TITLE_STYLE,
} from "./SectionHeading";
import {
  RevealCard,
  RevealLines,
  RevealSection,
  RevealTitle,
} from "./SectionReveal";

/**
 * 마지막 문 — 디자인 시스템 §6① 「마지막 페이지 하단 그라데이션 워시」.
 *
 * 워시는 **하단에서 옅게** 올라온다. 화면 전체를 진한 파랑으로 채우는 것은 챕터 표지에서만
 * 허용된다(§2 피할 것). 여기는 본문의 끝이라 흰 바탕을 유지한다.
 */
export default function ClosingCTA() {
  return (
    <RevealSection
      id="start"
      className="relative overflow-hidden bg-white py-24 sm:py-36"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-[radial-gradient(70%_100%_at_50%_100%,transparent_0%,transparent_100%)]"
      />

      <div className="container-content relative z-[2] px-5 text-center sm:px-10">
        <RevealTitle>
          <h2 className={SECTION_TITLE_CLASS} style={SECTION_TITLE_STYLE}>
            <RevealLines>
              <>
                오늘 살 물건,
                <br />
                <span className="keyword-gradient-glow">{TENANT.shopName}</span>
                에서 비교해 보세요
              </>
            </RevealLines>
          </h2>
        </RevealTitle>

        <RevealCard>
          <p className="text-muted mt-6 text-base leading-[1.8] sm:text-lg">
            {TENANT.orgName} 아이디로 로그인하면 바로 둘러볼 수 있습니다.
          </p>

          <Link href="/shop/products" className={`${landingButtonClass} mt-9`}>
            상품 보러 가기
          </Link>
        </RevealCard>
      </div>
    </RevealSection>
  );
}

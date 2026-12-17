import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'

import { offerBadges } from '@/lib/mandatory'

import { RevealCard, RevealSection, RevealTitle } from './SectionReveal'

/**
 * 둘 — 법적구매 실적. 업체 이름 옆에 표시가 붙은 모습을 크게 보여 주고, 붙는 제도를 아래에 모두 적는다.
 * 위 비교 화면의 «업체 다»(가장 낮은 가격이면서 여성기업)를 그대로 이어받는다.
 *
 * 이름은 몰이 쓰는 표(`lib/mandatory.ts`)에서 가져온다. 여기에 따로 적으면 몰 배지와 어긋난다.
 * 업체 단위 제도만 싣는다 — 기술개발·녹색·혁신제품은 업체가 아니라 상품에 붙는 표시다.
 */
const COMPANY_PROGRAMS = offerBadges(['women', 'disabled', 'standard', 'severe', 'social', 'startup', 'sme'])

export default function PointMandatory() {
  return (
    <RevealSection id="mandatory" className="bg-primary overflow-hidden py-20 text-white sm:py-32">
      <div className="container-landing grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <RevealTitle>
          <p className="landing-point text-mint">POINT 2</p>
          <h2 className="landing-h2 mt-4">
            연말에 몰아 채우던
            <br />
            의무구매 실적,
            <br />살 때 챙기세요
          </h2>
          <p className="mt-6 max-w-[30em] text-[17px] leading-[1.7] text-white/85 sm:text-xl">
            실적이 인정되는 업체는 이름 바로 옆에 표시됩니다. 어느 업체에서 사야 할지 사기 전에 보입니다.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-3">
            <Link
              href="/shop/products?program=any"
              className="text-primary rounded-control group hover:bg-mint hover:text-ink inline-flex h-14 items-center gap-2 bg-white px-7 text-base font-semibold transition-colors"
            >
              법적구매 상품만 보기
              <ArrowRight aria-hidden="true" className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </Link>
            <a href="#tools" className="hover:text-mint inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4 transition-colors">
              남은 금액 계산해 보기
            </a>
          </div>
        </RevealTitle>

        <RevealCard>
          <div className="text-text rounded-[28px] bg-white p-7 shadow-[0_40px_90px_rgba(20,13,54,0.3)] sm:p-11">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="text-[34px] leading-tight font-semibold sm:text-[52px]">업체 다</span>
              <span className="bg-mint text-ink inline-flex items-center gap-2 rounded-full py-2 pr-5 pl-2 text-xl font-semibold sm:gap-3 sm:py-2.5 sm:pr-7 sm:pl-2.5 sm:text-[30px]">
                <span aria-hidden="true" className="bg-ink text-mint flex h-8 w-8 items-center justify-center rounded-full sm:h-11 sm:w-11">
                  <Check className="h-4.5 w-4.5 sm:h-6 sm:w-6" strokeWidth={3} />
                </span>
                여성기업
              </span>
            </div>
            <div className="border-border mt-7 flex items-end justify-between gap-4 border-t pt-6 sm:mt-9 sm:pt-8">
              <p className="text-muted text-sm sm:text-base">
                프린터 토너 4색 세트
                <br />
                예시 화면
              </p>
              <p className="text-[30px] leading-none font-semibold tabular-nums sm:text-[44px]">
                108,000<span className="ml-0.5 text-[0.6em]">원</span>
              </p>
            </div>
          </div>

          <p className="mt-8 text-base font-semibold text-white/85 sm:mt-10">이런 업체에 표시가 붙습니다</p>
          <ul className="mt-4 flex flex-wrap gap-2 sm:gap-2.5">
            {COMPANY_PROGRAMS.map(label => (
              <li key={label} className="rounded-full border border-white/40 px-4 py-2 text-base font-semibold sm:px-5 sm:py-2.5 sm:text-lg">
                {label}
              </li>
            ))}
          </ul>
        </RevealCard>
      </div>
    </RevealSection>
  )
}

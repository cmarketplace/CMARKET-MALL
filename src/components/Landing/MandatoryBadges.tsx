import Link from 'next/link'
import { Check } from 'lucide-react'

import { offerBadges } from '@/lib/mandatory'

import SectionHeading, { landingButtonClass, landingGhostButtonClass } from './SectionHeading'
import { RevealCard, RevealSection } from './SectionReveal'

/**
 * 법적구매 실적 — 업체 이름 옆에 표시가 붙은 모습을 보여 준다.
 *
 * 왼쪽 제목 · 오른쪽 화면 구도는 예전 «구매는 간단하게» 섹션에서 가져왔다. 거기 있던 숫자(40,000+ 승인
 * 공급사, 100% 후불)는 근거를 찾지 못해 되살리지 않았다.
 *
 * 제도 이름은 몰이 쓰는 표(`lib/mandatory.ts`)에서 가져온다. 여기에 따로 적으면 몰 배지와 어긋난다.
 * 업체 단위 제도만 싣는다 — 기술개발·녹색·혁신제품은 업체가 아니라 상품에 붙는 표시다.
 */
const COMPANY_PROGRAMS = offerBadges(['women', 'disabled', 'standard', 'severe', 'social', 'startup', 'sme'])

const ROWS = [
  { name: '업체 다', badge: '여성기업' },
  { name: '업체 라', badge: '사회적기업' },
  { name: '업체 마', badge: '장애인기업' },
]

export default function MandatoryBadges() {
  return (
    <RevealSection id="mandatory" className="bg-white py-16 sm:py-24">
      <div className="container-content px-5 sm:px-10">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionHeading
              align="left"
              eyebrow="의무구매 실적"
              title={
                <>
                  실적이 되는 업체,
                  <br />
                  <span className="keyword-gradient-glow">이름 옆에</span> 바로 보입니다
                </>
              }
              description="연말에 몰아서 채우지 마세요. 어느 업체에서 사야 할지 사기 전에 보입니다."
            />
            <RevealCard>
              <ul aria-label="업체 이름 옆에 표시되는 제도" className="mt-8 flex flex-wrap justify-center gap-2 lg:justify-start">
                {COMPANY_PROGRAMS.map(label => (
                  <li key={label} className="bg-violet-soft text-violet-strong rounded-control px-4 py-2.5 text-base font-semibold">
                    {label}
                  </li>
                ))}
              </ul>
              <div className="mt-9 flex flex-wrap justify-center gap-2.5 lg:justify-start">
                <Link href="/shop/products?program=any" className={landingButtonClass}>
                  법적구매 상품 보기
                </Link>
                <a href="#tools" className={landingGhostButtonClass}>
                  남은 금액 계산하기
                </a>
              </div>
            </RevealCard>
          </div>

          <RevealCard>
            <div className="rounded-lg bg-[#f5f2fc] p-5 sm:p-10">
              <ul className="space-y-3 sm:space-y-4">
                {ROWS.map((row, i) => (
                  <li
                    key={row.name}
                    className={`flex items-center justify-between gap-3 rounded-md px-5 py-5 sm:px-8 sm:py-7 ${
                      i === 0 ? 'bg-navy text-white shadow-[0_20px_50px_rgba(26,19,64,0.22)]' : 'text-text bg-white'
                    }`}
                  >
                    <span className="text-xl font-semibold whitespace-nowrap sm:text-[28px]">{row.name}</span>
                    <span
                      className={`inline-flex items-center gap-2 rounded-full py-1.5 pr-4 pl-1.5 text-base font-semibold whitespace-nowrap sm:gap-2.5 sm:py-2 sm:pr-5 sm:pl-2 sm:text-xl ${
                        i === 0 ? 'bg-mint text-navy' : 'bg-highlight-soft text-highlight-strong'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-7 w-7 items-center justify-center rounded-full sm:h-8 sm:w-8 ${i === 0 ? 'bg-navy text-mint' : 'bg-highlight text-white'}`}
                      >
                        <Check className="h-4 w-4" strokeWidth={3} />
                      </span>
                      {row.badge}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-muted mt-5 text-center text-sm">발주기관 화면을 본뜬 예시입니다</p>
            </div>
          </RevealCard>
        </div>
      </div>
    </RevealSection>
  )
}

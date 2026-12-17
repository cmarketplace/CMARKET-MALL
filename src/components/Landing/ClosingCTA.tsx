import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { TENANT } from '@/config/tenant'

import { RevealCard, RevealSection, RevealTitle } from './SectionReveal'

/** 마지막 문 — 첫 장면의 질문에 손님이 할 일로 답한다. 세 걸음은 여기서 한 줄로만 짚는다. */
const STEPS = ['상품 찾기', '업체 비교', '바로 주문']

export default function ClosingCTA() {
  return (
    <RevealSection id="start" className="bg-ink overflow-hidden pt-24 text-white sm:pt-32">
      <div className="container-landing grid items-end gap-x-10 lg:grid-cols-[1.25fr_1fr]">
        <div className="pb-14 sm:pb-20 lg:pb-32">
          <RevealTitle>
            <h2 className="text-[40px] leading-[1.18] font-semibold sm:text-[72px] lg:text-[84px]">
              오늘 살 물건,
              <br />
              지금 비교해 보세요
            </h2>
          </RevealTitle>
          <RevealCard>
            <ol className="text-on-dark-muted mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 text-lg font-semibold sm:text-xl">
              {STEPS.map((step, i) => (
                <li key={step} className="flex items-center gap-3">
                  {i > 0 && <ArrowRight aria-hidden="true" className="h-4 w-4 opacity-60" />}
                  {step}
                </li>
              ))}
            </ol>
            <Link
              href="/shop/products"
              className="bg-mint text-ink rounded-control group mt-10 inline-flex h-15 items-center gap-2 px-8 text-lg font-semibold transition-colors hover:bg-white sm:mt-12"
            >
              가격 비교하러 가기
              <ArrowRight aria-hidden="true" className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </Link>
            <p className="text-on-dark-muted mt-5 text-sm">{TENANT.orgName} 아이디로 로그인하면 바로 둘러볼 수 있습니다.</p>
          </RevealCard>
        </div>

        {/* 이름의 두 도형 — 첫 장면과 같은 모양으로 닫는다. 아래 끝에 붙어 바닥에 선 것처럼 보인다 */}
        <div aria-hidden="true" className="relative mx-auto h-[300px] w-full max-w-[520px] sm:h-[420px] lg:h-[500px]">
          <div className="bg-mint absolute bottom-0 left-0 h-[62%] w-[48%] [clip-path:polygon(50%_0,100%_100%,0_100%)]" />
          <div className="bg-primary absolute right-0 bottom-0 h-[86%] w-[72%] rounded-t-[36px] sm:rounded-t-[48px]" />
          <Image
            src="/images/categories/supplies.png"
            alt=""
            fill
            sizes="(min-width: 1024px) 520px, 90vw"
            className="object-contain object-bottom pl-[12%]"
          />
        </div>
      </div>
    </RevealSection>
  )
}

import Image from 'next/image'
import { Check, X } from 'lucide-react'

import HeroUiAnimation from './HeroUiAnimation'
import SectionHeading from './SectionHeading'
import { RevealCard, RevealSection } from './SectionReveal'

/**
 * 붙잡는 질문 + 지금까지 ↔ 세모네모.
 *
 * 「회색(불편한 현재) ↔ 보라(나아진 뒤)」 좌우 대비는 예전 랜딩의 구도를 그대로 이어받았다.
 * 오른쪽은 사진 대신 «찾고 → 담고 → 가장 낮은 가격 → 구매완료» 가 실제로 돌아가는 그림을 둔다 —
 * 말로 적는 것보다 빠르고, 사진 속 노트북 화면에는 예전 이름(C-Market Mall)이 박혀 있었다.
 *
 * 오른쪽 세 줄은 발주기관 화면 기준이라고 적는다 — 기업 회원에게는 업체 이름·납기 없이 가장 낮은 가격
 * 하나만 보인다(`viewer-mask.ts`).
 *
 * 왼쪽에 적은 것은 손님 후기가 아니라 흔한 상황이다. 따옴표나 이름을 달지 않는다.
 */
const BEFORE = ['업체마다 전화해서 견적을 받고', '양식이 다른 견적서를 엑셀에 옮겨 적고', '의무구매가 되는 업체인지 따로 찾아봅니다']
const AFTER = ['한 상품을 파는 업체 가격을 한 화면에서 보고', '가격과 납기를 같이 비교하고', '실적이 되는 업체는 이름 옆에서 바로 확인합니다']

export default function BeforeAfter() {
  return (
    <RevealSection id="why" className="bg-white py-16 sm:py-24">
      <div className="container-content px-5 sm:px-10">
        <SectionHeading
          title={
            <>
              같은 물건인데
              <br />
              <span className="keyword-gradient-glow">더 비싸게</span> 사고 있진 않나요?
            </>
          }
          description="파는 곳마다 가격이 다릅니다. 알아보는 데 드는 시간도 비용입니다."
        />

        <RevealCard className="mt-12 grid gap-5 sm:mt-14 lg:grid-cols-2 lg:gap-6">
          <article className="rounded-lg bg-[#f5f5f7] p-5 sm:p-9">
            <p className="text-muted text-sm font-semibold sm:text-base">지금까지</p>
            <div className="relative mt-5 aspect-[3/2] overflow-hidden rounded-md sm:mt-7">
              <Image
                src="/images/landing/quote-comparison.webp"
                alt="책상에 견적서 여러 장을 펼쳐 놓고 하나씩 비교하는 모습"
                fill
                sizes="(min-width: 1600px) 704px, (min-width: 1024px) 44vw, 90vw"
                className="object-cover"
              />
            </div>
            <h3 className="text-text mt-7 text-2xl leading-snug font-semibold sm:text-[30px]">토너 하나에 견적 전화 세 통</h3>
            <ul className="text-muted-strong mt-5 space-y-3 text-base sm:text-lg">
              {BEFORE.map(line => (
                <li key={line} className="flex items-start gap-3">
                  <X aria-hidden="true" className="text-muted mt-1 h-5 w-5 shrink-0" />
                  {line}
                </li>
              ))}
            </ul>
          </article>

          <article className="rounded-lg bg-[#eee8fb] p-5 sm:p-9">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-primary text-sm font-semibold sm:text-base">세모네모에서는</p>
              <p className="text-muted-strong text-xs sm:text-sm">발주기관 화면 기준 · 가격은 예시</p>
            </div>
            <div className="mt-5 flex items-center justify-center overflow-hidden rounded-md bg-[#f5f2fc] sm:mt-7 lg:aspect-[3/2]">
              <HeroUiAnimation />
            </div>
            <h3 className="text-primary mt-7 text-2xl leading-snug font-semibold sm:text-[30px]">찾고, 비교하고, 바로 주문</h3>
            <ul className="text-text mt-5 space-y-3 text-base sm:text-lg">
              {AFTER.map(line => (
                <li key={line} className="flex items-start gap-3">
                  <Check aria-hidden="true" className="text-primary mt-1 h-5 w-5 shrink-0" strokeWidth={2.6} />
                  {line}
                </li>
              ))}
            </ul>
          </article>
        </RevealCard>
      </div>
    </RevealSection>
  )
}

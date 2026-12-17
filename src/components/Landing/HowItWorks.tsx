import { RevealCard, RevealSection, RevealTitle } from './SectionReveal'

/**
 * 이용 방법 세 걸음 — 찾기 → 업체 비교 → 주문(2026-12-17).
 *
 * 둘째 걸음은 손님마다 다르다. 발주기관은 판매처를 직접 고를 수 있고, 고르지 않으면 가장 낮은 가격으로
 * 담긴다. 공급기업 손님에게는 처음부터 가장 낮은 가격 하나만 보인다(`viewer-mask.ts`) — 그래서 «고르지 않으면»
 * 으로 두 경우를 한 문장에 담는다.
 */
const STEPS: { title: string; body: string }[] = [
  { title: '찾기', body: '검색하거나 분류를 골라 필요한 상품을 찾습니다.' },
  { title: '업체 비교', body: '업체별 가격과 법적구매 표시를 봅니다. 고르지 않으면 가장 낮은 가격으로 담깁니다.' },
  { title: '주문', body: '장바구니에서 주문하고, 진행은 주문 내역에서 확인합니다.' },
]

export default function HowItWorks() {
  return (
    <RevealSection id="how" className="bg-blue-tint py-14 sm:py-20">
      <div className="container-content px-5 sm:px-10">
        <RevealTitle className="mx-auto max-w-3xl text-center">
          <h2 className="text-text text-[26px] leading-[1.32] font-semibold break-keep sm:text-[36px]">주문은 세 걸음이면 됩니다</h2>
        </RevealTitle>

        <RevealCard className="mt-10 sm:mt-12">
          <ol className="grid gap-4 sm:grid-cols-3 sm:gap-5">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-lg bg-white px-6 py-6 sm:px-7 sm:py-7">
                <span className="bg-violet-soft text-violet-strong flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums">
                  {index + 1}
                </span>
                <h3 className="text-text mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="text-muted mt-2 text-sm leading-[1.75] break-keep">{step.body}</p>
              </li>
            ))}
          </ol>
        </RevealCard>
      </div>
    </RevealSection>
  )
}

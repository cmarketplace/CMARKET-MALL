import { Building2, Check, Landmark } from 'lucide-react'

import SectionHeading from './SectionHeading'
import { RevealCard, RevealSection } from './SectionReveal'

/**
 * 결제 — 기관과 기업이 서로 다르게 낸다.
 *
 * 지금 운영에서 되는 것만 적는다(`CheckoutView.tsx`): 발주기관은 세금계산서 후불을 고를 수 있고, 기업은
 * 카드·포인트로 먼저 낸다. 포인트를 카드로 충전하는 팝업(몰 #27)은 아직 운영에 없어 적지 않는다.
 */
const BUYERS = [
  {
    key: 'org',
    icon: Landmark,
    label: '발주기관',
    headline: '먼저 받고, 나중에 결제',
    points: ['세금계산서로 나중에 결제할 수 있습니다', '업체를 직접 골라 주문합니다'],
  },
  {
    key: 'biz',
    icon: Building2,
    label: '기업',
    headline: '카드·포인트로 바로 결제',
    points: ['견적을 기다리지 않고 바로 주문합니다', '여러 업체 중 가장 낮은 가격이 적용됩니다'],
  },
]

export default function Payment() {
  return (
    <RevealSection id="payment" className="bg-blue-tint py-16 sm:py-24">
      <div className="container-content px-5 sm:px-10">
        <SectionHeading
          eyebrow="결제"
          title={
            <>
              기관은 <span className="keyword-gradient-glow">후불</span>로,
              <br />
              기업은 <span className="keyword-gradient-glow">카드·포인트</span>로
            </>
          }
        />
        <RevealCard className="mt-12 grid gap-4 sm:mt-14 lg:grid-cols-2 lg:gap-5">
          {BUYERS.map(({ key, icon: Icon, label, headline, points }) => {
            const dark = key === 'org'
            return (
              <article key={key} className={`rounded-lg p-7 sm:p-11 ${dark ? 'bg-navy text-white' : 'text-text bg-white'}`}>
                <Icon aria-hidden="true" className={`h-8 w-8 ${dark ? 'text-mint' : 'text-violet'}`} />
                <p className={`mt-5 text-base font-semibold sm:text-lg ${dark ? 'text-on-dark-muted' : 'text-muted'}`}>{label}</p>
                <h3 className="mt-1.5 text-[26px] leading-snug font-semibold sm:text-4xl">{headline}</h3>
                <ul className={`mt-7 space-y-3 text-base sm:text-lg ${dark ? 'text-white/90' : 'text-muted-strong'}`}>
                  {points.map(point => (
                    <li key={point} className="flex items-start gap-3">
                      <Check aria-hidden="true" className={`mt-1 h-5 w-5 shrink-0 ${dark ? 'text-mint' : 'text-violet'}`} strokeWidth={2.6} />
                      {point}
                    </li>
                  ))}
                </ul>
              </article>
            )
          })}
        </RevealCard>
      </div>
    </RevealSection>
  )
}

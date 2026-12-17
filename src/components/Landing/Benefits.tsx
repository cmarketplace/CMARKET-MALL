import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { RevealCard, RevealSection, RevealTitle } from './SectionReveal'

/**
 * 세모네모가 좋은 점 세 가지(2026-12-17) — 여러 업체 가격 비교 · 법적구매 실적 인정 기업 표시 · 기관과 기업에 맞는 결제.
 *
 * 카드 위 옅은 면에는 몰 상세·결제 화면을 줄인 **그림**을 둔다. 공개 화면이라 가격은 숫자 대신 막대로 그린다
 * (단가는 랜딩에 그리지 않는다). 업체 이름도 지어내지 않고 «업체 가·나·다» 로 둔다.
 *
 * 적은 말은 모두 지금 운영 코드와 맞춘 것이다.
 * - 업체 가격 비교: 발주기관(FULL)은 판매처 목록을 보고 직접 고른다(`OfferTable`). 공급기업 손님(RESTRICTED)은
 *   여러 업체 가격이 가장 낮은 가격 하나로 접혀 보인다(`viewer-mask.ts`).
 * - 법적구매: 업체 제도 배지가 판매처 줄에 붙고(`offerBadges`), 몰 메뉴 «법적 구매» 가 해당 상품만 모은다.
 * - 결제: 발주기관은 세금계산서 후불을 고를 수 있고, 공급기업은 카드·포인트 선불이다(`CheckoutView`).
 *   포인트를 카드로 충전하는 팝업(몰 #27)과 발주기관 직접 계약 전용(몰 #28)은 아직 운영에 없어 적지 않는다.
 */
export default function Benefits() {
  return (
    <RevealSection id="benefits" className="bg-white py-14 sm:py-20">
      <div className="container-content px-5 sm:px-10">
        <RevealTitle className="mx-auto max-w-3xl text-center">
          <h2 className="text-text text-[26px] leading-[1.32] font-semibold sm:text-[36px]">
            세모네모에서 사면 좋은 점
          </h2>
        </RevealTitle>

        <RevealCard className="mt-10 grid gap-5 sm:mt-12 lg:grid-cols-3">
          <BenefitCard
            title="여러 업체 가격을 한눈에"
            body="한 상품을 파는 업체들의 가격을 낮은 순으로 보여 줍니다. 발주기관은 업체를 직접 고르고, 기업 회원은 그중 가장 낮은 가격으로 삽니다."
          >
            <OfferPeek />
          </BenefitCard>

          <BenefitCard
            title="법적구매 실적 인정 기업 표시"
            body="여성기업·장애인기업·사회적기업처럼 구매 실적이 인정되는 업체는 판매처 이름 옆에 표시됩니다."
            link={{ href: '/shop/products?program=any', label: '법적 구매 상품 보기' }}
          >
            <BadgePeek />
          </BenefitCard>

          <BenefitCard
            title="기관과 기업에 맞는 결제"
            body="발주기관은 세금계산서 후불을 고를 수 있고, 기업은 카드나 포인트로 결제합니다."
          >
            <PaymentPeek />
          </BenefitCard>
        </RevealCard>
      </div>
    </RevealSection>
  )
}

function BenefitCard({
  title,
  body,
  link,
  children,
}: {
  title: string
  body: string
  link?: { href: string; label: string }
  children: React.ReactNode
}) {
  return (
    <article className="bg-light-soft flex flex-col overflow-hidden rounded-lg">
      {/* 위 면 — 몰 화면을 줄인 그림. 읽을 내용은 아래 글에 다 있어 화면 읽기에서는 건너뛴다. */}
      <div aria-hidden="true" className="from-accent/55 via-blue-tint-2 to-blue-tint flex h-40 items-center justify-center bg-gradient-to-br px-6 sm:h-44">
        {children}
      </div>

      <div className="flex flex-1 flex-col px-6 pt-6 pb-7 sm:px-7">
        <h3 className="text-text text-lg font-semibold break-keep">{title}</h3>
        <p className="text-muted mt-2.5 text-sm leading-[1.75] break-keep">{body}</p>
        {link && (
          <Link
            href={link.href}
            className="text-primary group mt-4 inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold hover:underline"
          >
            {link.label}
            <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>
    </article>
  )
}

const peek = 'w-full max-w-[300px] rounded-md bg-white p-4 shadow-[0_10px_30px_rgba(38,28,80,0.07)]'

/** 상세의 «공급사 N곳 가격 비교» — 낮은 순, 맨 위가 담기는 업체 */
function OfferPeek() {
  return (
    <div className={peek}>
      <p className="text-muted text-[11px] font-medium">파는 업체 3곳 · 낮은 가격 순</p>
      <ul className="mt-3 space-y-2">
        <li className="flex items-center justify-between gap-3">
          <span className="bg-highlight-soft text-highlight-strong rounded-xs px-1.5 py-0.5 text-[10px] font-semibold">
            업체 가 · 가장 낮은 가격
          </span>
          <span className="bg-highlight h-1.5 w-12 rounded-full" />
        </li>
        {[
          ['업체 나', 'w-14'],
          ['업체 다', 'w-16'],
        ].map(([label, width]) => (
          <li key={label} className="flex items-center justify-between gap-3">
            <span className="text-muted text-[10px]">{label}</span>
            <span className={`bg-border h-1.5 rounded-full ${width}`} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 판매처 줄의 의무구매 제도 배지(`offerBadges`) */
function BadgePeek() {
  return (
    <div className={peek}>
      <p className="text-muted text-[11px] font-medium">판매처</p>
      <ul className="mt-3 space-y-2.5">
        {[
          ['업체 가', '여성기업'],
          ['업체 나', '장애인기업'],
          ['업체 다', '사회적기업'],
        ].map(([label, badge]) => (
          <li key={label} className="flex items-center gap-2">
            <span className="text-text text-[11px] font-medium">{label}</span>
            <span className="bg-bg text-muted-strong rounded-full px-2 py-0.5 text-[10px] font-semibold">{badge}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 주문 화면의 결제 방법 — 누가 무엇으로 내는가 */
function PaymentPeek() {
  return (
    <div className={peek}>
      <p className="text-muted text-[11px] font-medium">결제 방법</p>
      <dl className="mt-3 space-y-2">
        {[
          ['발주기관', '세금계산서 후불'],
          ['기업', '카드 · 포인트'],
        ].map(([who, how]) => (
          <div key={who} className="bg-bg flex items-center justify-between gap-3 rounded-control px-3 py-2">
            <dt className="text-text text-[11px] font-semibold">{who}</dt>
            <dd className="text-muted-strong text-[11px]">{how}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

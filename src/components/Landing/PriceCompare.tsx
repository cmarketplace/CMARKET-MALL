'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import SectionHeading, { landingButtonClass } from './SectionHeading'
import { CARD_SETTLED_MS, RevealCard, RevealSection, useRevealed } from './SectionReveal'

/**
 * 가격 비교 — 뒤섞인 업체 네 곳이 낮은 가격순으로 **스스로 줄을 선다.**
 *
 * 줄의 생김새는 몰 상품 상세의 «공급사 N곳 가격 비교»(`OfferTable.tsx`)를 따른다 — 들어가서 보는 화면과
 * 여기서 본 그림이 달라 보이면 안 된다. 가격과 업체 이름은 예시이고 화면에 그렇게 적는다.
 *
 * 발주기관은 업체를 직접 고르고, 기업 회원에게는 가장 낮은 가격 하나만 보인다(`viewer-mask.ts`).
 * 그래서 설명에 두 경우를 나눠 적는다.
 */
const OFFERS = [
  { name: '업체 나', price: 119_000, lead: 2, badge: null },
  { name: '업체 라', price: 124_500, lead: 1, badge: '중소기업' },
  { name: '업체 다', price: 108_000, lead: 2, badge: '여성기업' },
  { name: '업체 가', price: 128_000, lead: 3, badge: null },
]

const LOWEST = Math.min(...OFFERS.map(offer => offer.price))
const won = (value: number) => value.toLocaleString('ko-KR')

export default function PriceCompare() {
  return (
    <RevealSection id="compare" className="bg-blue-tint py-16 sm:py-24">
      <div className="container-content px-5 sm:px-10">
        <SectionHeading
          eyebrow="가격 비교"
          title={
            <>
              전화 세 통이
              <br />
              <span className="keyword-gradient-glow">한 화면</span>이 됩니다
            </>
          }
          description="한 상품을 파는 업체들을 낮은 가격순으로 보여 드립니다. 발주기관은 업체를 직접 고르고, 기업 회원은 그중 가장 낮은 가격으로 삽니다."
        />

        <RevealCard className="mx-auto mt-12 max-w-[1120px] sm:mt-14">
          <ComparePanel />
          <p className="text-muted mt-4 text-center text-sm">화면과 가격은 이해를 돕기 위한 예시입니다</p>
          <div className="mt-8 text-center">
            <Link href="/shop/products" className={landingButtonClass}>
              상품 보러 가기
            </Link>
          </div>
        </RevealCard>
      </div>
    </RevealSection>
  )
}

function ComparePanel() {
  const revealed = useRevealed()
  const [sorted, setSorted] = useState(false)

  useEffect(() => {
    if (!revealed) return
    const timer = setTimeout(() => setSorted(true), CARD_SETTLED_MS + 350)
    return () => clearTimeout(timer)
  }, [revealed])

  const rankOf = (price: number) => OFFERS.filter(offer => offer.price < price).length

  return (
    <div className="grid overflow-hidden rounded-lg bg-white shadow-[0_24px_60px_rgba(38,28,80,0.10)] lg:grid-cols-[0.82fr_1fr]">
      <div className="flex flex-col justify-between from-accent/55 via-blue-tint-2 to-blue-tint gap-6 bg-gradient-to-br p-7 sm:p-10">
        <div className="relative mx-auto aspect-[9/8] w-full max-w-[360px]">
          <Image src="/images/landing/toner-set.webp" alt="프린터 토너 네 가지 색" fill sizes="360px" className="object-contain" />
        </div>
        <div>
          <p className="text-text text-2xl font-semibold sm:text-[28px]">프린터 토너 4색 세트</p>
          <p className="text-muted-strong mt-1.5 text-base">업체 4곳이 팔고 있습니다</p>
        </div>
      </div>

      <div className="p-5 sm:p-9">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-text text-lg font-semibold">공급사 4곳 가격 비교</p>
          <p className="text-muted text-sm">낮은 가격순</p>
        </div>

        {/* 줄을 세우는 움직임은 자리(translate)로만 만든다 — 읽는 순서는 처음부터 낮은 가격순이다 */}
        <ol className="relative mt-5 h-[392px] sm:h-[408px]">
          {[...OFFERS]
            .sort((a, b) => a.price - b.price)
            .map(offer => {
              const rank = rankOf(offer.price)
              const start = OFFERS.indexOf(offer)
              const best = sorted && offer.price === LOWEST
              return (
                <li
                  key={offer.name}
                  className={`absolute inset-x-0 top-0 flex h-[88px] items-center justify-between gap-3 rounded-2xl border-2 px-4 transition-[transform,border-color,background-color] duration-900 ease-[cubic-bezier(0.22,1,0.36,1)] sm:h-[92px] sm:px-6 ${
                    best ? 'border-primary bg-blue-tint z-10' : 'border-border bg-white'
                  }`}
                  style={{ transform: `translateY(${(sorted ? rank : start) * 114}%)` }}
                >
                  <div className="min-w-0">
                    <p className="text-text flex flex-wrap items-center gap-1 text-[15px] font-semibold whitespace-nowrap sm:gap-1.5 sm:text-lg">
                      {offer.name}
                      {best && (
                        <span className="bg-highlight-soft text-highlight-strong rounded-full px-1.5 py-0.5 text-[11px] font-semibold sm:px-2 sm:text-xs">
                          최저가
                        </span>
                      )}
                      {offer.badge && (
                        <span className="bg-bg text-muted-strong rounded-full px-1.5 py-0.5 text-[11px] font-semibold sm:px-2 sm:text-xs">{offer.badge}</span>
                      )}
                    </p>
                    <p className="text-muted mt-0.5 text-sm">납기 {offer.lead}일</p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className={`leading-tight font-semibold ${best ? 'text-primary text-[22px] sm:text-[28px]' : 'text-text text-lg sm:text-xl'}`}>
                      {won(offer.price)}
                      <span className="ml-0.5 text-[0.65em]">원</span>
                    </p>
                    {sorted && offer.price > LOWEST && (
                      <p className="text-muted text-xs sm:text-sm">최저보다 +{won(offer.price - LOWEST)}원</p>
                    )}
                  </div>
                </li>
              )
            })}
        </ol>
      </div>
    </div>
  )
}

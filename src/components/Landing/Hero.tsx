import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { TENANT } from '@/config/tenant'

import HeroStage from './HeroStage'

/**
 * 첫 장면 — 손님에게 던지는 질문 하나와, 그 답이 되는 무대.
 *
 * 2026-12-17 대표 «상품 상세페이지처럼 사람을 훅킹해야해». 몰을 소개하는 말이 아니라 손님이 자기 일로
 * 읽는 질문으로 연다. «최저가» 를 단정하는 말은 쓰지 않는다 — 우리가 보장하는 것은 비교다.
 */
export default function Hero() {
  return (
    <section className="bg-ink relative overflow-hidden text-white">
      <div className="container-landing grid items-center gap-12 pt-12 pb-16 sm:pt-16 sm:pb-24 lg:min-h-[calc(100svh-72px)] lg:grid-cols-[1.02fr_1fr] lg:gap-16 lg:py-14">
        <div>
          <h1 className="text-[44px] leading-[1.16] font-semibold sm:text-[72px] lg:text-[76px] xl:text-[88px]">
            같은 물건,
            <br />더 비싸게
            <br />
            <span className="text-mint">사고 있진 않나요?</span>
          </h1>
          <p className="text-on-dark-muted mt-7 max-w-[30em] text-[17px] leading-[1.7] sm:mt-9 sm:text-xl">
            파는 곳마다 가격이 다릅니다. {TENANT.shopName}는 여러 업체의 가격을 한 화면에 모아 보여 드립니다.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4 sm:mt-11">
            <Link
              href="/shop/products"
              className="bg-mint text-ink rounded-control group inline-flex h-15 items-center gap-2 px-7 text-[17px] font-semibold transition-colors hover:bg-white sm:px-9 sm:text-lg"
            >
              가격 비교하러 가기
              <ArrowRight aria-hidden="true" className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </Link>
            <span className="text-on-dark-muted text-sm">{TENANT.orgName} 회원이면 바로 이용합니다</span>
          </div>
        </div>

        <HeroStage />
      </div>
    </section>
  )
}

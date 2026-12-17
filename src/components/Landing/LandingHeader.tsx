import Image from 'next/image'
import Link from 'next/link'
import { TENANT } from '@/config/tenant'

/**
 * 랜딩 머리말 — 왼쪽 운영 주체(씨마켓), 가운데 몰 이름, 오른쪽 차례.
 *
 * 이름은 «세모네모» 로 적는다. 예전에는 «C-Market Mall» 이라 몰 안의 이름과 달랐다.
 * 차례의 앵커는 이 페이지에 실제로 있는 섹션만 가리킨다.
 */
export default function LandingHeader() {
  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md">
      <nav aria-label="랜딩 메뉴" className="container-content grid h-20 grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 sm:px-10">
        <Link href="/" aria-label={`${TENANT.shopName} 소개`}>
          <Image src="/images/cmarket-logo.png" alt={TENANT.orgName} width={525} height={105} priority className="h-auto w-20 sm:w-[118px]" />
        </Link>
        <Link href="/" aria-label={`${TENANT.shopName} 홈`} style={{ fontFamily: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif' }} className="whitespace-nowrap text-xl font-semibold text-navy sm:text-[28px]">
          세모<span className="text-primary">네모</span>
        </Link>
        <div className="flex items-center justify-end gap-6">
          <Link href="#compare" className="hidden text-sm font-medium text-muted-strong hover:text-primary lg:block">가격 비교</Link>
          <Link href="#mandatory" className="hidden text-sm font-medium text-muted-strong hover:text-primary lg:block">의무구매</Link>
          <Link href="#tools" className="hidden text-sm font-medium text-muted-strong hover:text-primary lg:block">담당자 도구</Link>
          <Link href="/shop" className="rounded-control bg-primary px-3 py-3 text-xs sm:px-5 sm:text-sm font-semibold text-white transition-colors hover:bg-primary-dark">쇼핑몰<span className="hidden sm:inline"> 바로가기</span></Link>
        </div>
      </nav>
    </header>
  )
}

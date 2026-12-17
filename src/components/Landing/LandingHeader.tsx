import Link from 'next/link'
import { TENANT } from '@/config/tenant'

/**
 * 랜딩 머리말 — 몰 이름과 «쇼핑몰 바로가기» 둘만 둔다.
 *
 * 운영 주체(씨마켓) 표기는 바닥글에만 작게 둔다(2026-12-17). 머리말에서 섹션으로 건너뛰는 링크는
 * 두지 않는다 — 랜딩이 한 화면 남짓이라 내려 보면 된다.
 */
export default function LandingHeader() {
  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md">
      <nav aria-label="랜딩 메뉴" className="container-content flex h-16 items-center justify-between gap-3 px-5 sm:h-20 sm:px-10">
        <Link href="/" aria-label={`${TENANT.shopName} 소개`} className="text-navy flex min-h-11 items-center text-xl font-semibold whitespace-nowrap sm:text-2xl">
          {TENANT.shopName}
        </Link>
        <Link href="/shop" className="rounded-control bg-primary hover:bg-primary-dark flex min-h-11 items-center px-4 text-sm font-semibold text-white transition-colors sm:px-5">
          쇼핑몰 바로가기
        </Link>
      </nav>
    </header>
  )
}

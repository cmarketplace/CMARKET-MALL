import Link from 'next/link'
import { TENANT } from '@/config/tenant'

/**
 * 랜딩 머리말 — 몰 이름과 «쇼핑몰 바로가기» 둘만 둔다.
 *
 * 첫 장면과 같은 짙은 면이라 한 장면으로 이어진다. 운영 주체(씨마켓) 표기는 바닥글에만 작게 둔다(2026-12-17).
 */
export default function LandingHeader() {
  return (
    <header className="bg-ink sticky top-0 z-50 text-white">
      <nav aria-label="랜딩 메뉴" className="container-landing flex h-16 items-center justify-between gap-3 sm:h-[72px]">
        <Link href="/" aria-label={`${TENANT.shopName} 소개`} className="flex min-h-11 items-center gap-2.5 text-xl font-semibold whitespace-nowrap sm:text-2xl">
          <span aria-hidden="true" className="flex items-end gap-1">
            <span className="bg-mint h-4 w-4 [clip-path:polygon(50%_0,100%_100%,0_100%)]" />
            <span className="h-4 w-4 rounded-[4px] bg-[#8b74ee]" />
          </span>
          {TENANT.shopName}
        </Link>
        <Link href="/shop" className="rounded-control hover:text-ink flex min-h-11 items-center border border-white/35 px-4 text-sm font-semibold transition-colors hover:bg-white sm:px-5">
          쇼핑몰 바로가기
        </Link>
      </nav>
    </header>
  )
}

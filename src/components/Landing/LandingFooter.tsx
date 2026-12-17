import Link from 'next/link'
import { TENANT } from '@/config/tenant'

/** 바닥글 — 운영 주체(씨마켓)와 시스템 제공자(엔씨하이)를 작게 나란히 적는다. */
export default function LandingFooter() {
  return (
    <footer className="border-t border-border bg-[#f7f7f8]">
      <div className="container-content px-5 pt-10 pb-28 sm:px-10 lg:pb-10">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
          <div>
            <p className="text-lg font-semibold text-text">{TENANT.shopName}</p>
            <p className="mt-2 text-sm leading-6 text-muted">여러 업체 가격을 비교하고 바로 주문하는 쇼핑몰</p>
          </div>
          <nav aria-label="푸터 메뉴" className="flex gap-6 text-sm font-medium text-muted-strong">
            <Link href="#compare" className="py-3 hover:text-primary">가격 비교</Link>
            <Link href="#tools" className="py-3 hover:text-primary">담당자 도구</Link>
            <Link href="/shop" className="py-3 hover:text-primary">쇼핑몰 바로가기 ↗</Link>
          </nav>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-6 text-xs text-muted">
          <span className="flex items-center gap-2">
            운영
            <span className="text-sm font-semibold text-muted-strong">{TENANT.orgName}</span>
          </span>
          <span className="flex items-center gap-2">
            시스템 제공자
            <span className="text-sm font-semibold text-muted-strong">{TENANT.systemProvider}</span>
          </span>
          <span>© C-Market. All rights reserved.</span>
        </div>
      </div>
    </footer>
  )
}

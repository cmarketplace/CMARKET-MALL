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
          <nav aria-label="푸터 메뉴" className="flex flex-wrap gap-x-6 text-sm font-medium text-muted-strong">
            <Link href="/terms" className="py-3 hover:text-primary">이용약관</Link>
            <Link href="/privacy" className="py-3 hover:text-primary">개인정보처리방침</Link>
            <Link href="/shop" className="py-3 hover:text-primary">쇼핑몰 바로가기 ↗</Link>
          </nav>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-0 border-t border-border pt-4 text-xs text-muted">
          <CompanyLink role="운영" {...TENANT.companies.operator} />
          <CompanyLink role="시스템 제공자" {...TENANT.companies.systemProvider} />
          <span>© C-Market. All rights reserved.</span>
        </div>
      </div>
    </footer>
  )
}

/** 회사 이름 — 누르면 그 회사 홈페이지가 새 창으로 열린다(보던 몰은 그대로 남는다). */
function CompanyLink({ role, name, url }: { role: string; name: string; url: string }) {
  return (
    <span className="flex items-center gap-2">
      {role}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-strong underline-offset-4 hover:text-primary hover:underline"
      >
        {name}
        <span className="sr-only"> 홈페이지 새 창으로 열기</span>
      </a>
    </span>
  )
}

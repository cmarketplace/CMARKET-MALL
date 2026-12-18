import Link from 'next/link'
import { TENANT } from '@/config/tenant'

/** 바닥글 — 운영 주체(씨마켓)와 시스템 제공자(엔씨하이)를 작게 나란히 적는다. */
export default function LandingFooter() {
  return (
    <footer className="border-t border-border bg-white">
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
        <div className="mt-8 border-t border-border pt-4 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-0">
            <CompanyLink role="운영" {...TENANT.companies.operator} />
            <CompanyLink role="시스템 제공자" {...TENANT.companies.systemProvider} />
          </div>
          <BusinessInfo />
          <p className="mt-4">© C-Market. All rights reserved.</p>
        </div>
      </div>
    </footer>
  )
}

/** 운영자 정보 — 쇼핑몰 첫 화면에 보여야 하는 항목(전자상거래법 제10조). 몰 바닥글(`ShopFooter`)도 같은 부품을 쓴다. */
export function BusinessInfo() {
  const { business } = TENANT
  const items = [
    `대표이사 ${business.ceo}`,
    `사업자등록번호 ${business.registrationNo}`,
    `통신판매업 신고번호 ${business.mailOrderNo}`,
    `호스팅 ${business.hosting}`,
  ]

  return (
    <address className="mt-1 leading-6 not-italic">
      <div className="flex flex-wrap items-center gap-x-4">
        {items.map(item => (
          <span key={item}>{item}</span>
        ))}
        <a
          href={business.verifyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center font-medium text-muted-strong underline underline-offset-4 hover:text-primary sm:min-h-6"
        >
          사업자정보 확인
          <span className="sr-only"> 새 창으로 열기</span>
        </a>
      </div>
      <div className="flex flex-wrap gap-x-4">
        <span>{business.address}</span>
        <a href={`tel:${business.tel}`} className="hover:text-primary">전화 {business.tel}</a>
        <a href={`mailto:${business.email}`} className="hover:text-primary">이메일 {business.email}</a>
      </div>
    </address>
  )
}

/** 회사 이름 — 누르면 그 회사 홈페이지가 새 창으로 열린다(보던 몰은 그대로 남는다). */
export function CompanyLink({ role, name, url }: { role: string; name: string; url: string }) {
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

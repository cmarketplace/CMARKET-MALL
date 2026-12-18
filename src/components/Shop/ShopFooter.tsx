import Link from 'next/link'

import { BusinessInfo, CompanyLink } from '@/components/Landing/LandingFooter'
import { RETURN_SUMMARY } from '@/config/legal/terms'
import { TENANT } from '@/config/tenant'

/**
 * 쇼핑몰 바닥글 — `/shop` 아래 모든 화면 맨 밑에 붙는다(`app/shop/layout.tsx`).
 *
 * 값은 랜딩 바닥글과 같은 `tenant.ts` 만 쓰고, 운영자 정보 줄은 랜딩의 `BusinessInfo` 를 그대로 쓴다.
 * 고객센터 번호는 이용약관 제21조가 «고객센터» 라 부르는 대표전화다(`terms.test.mjs` 가 둘이 같은지 본다).
 * 운영 시간·상담 채널처럼 설정에 없는 것은 적지 않는다.
 *
 * 세모 관리자 «몰 기본 정보» 의 연락처는 PR #23 이 따로 읽는다 — 여기는 설정 파일 값만.
 */
export default function ShopFooter() {
  const { business } = TENANT

  return (
    <footer className="border-border bg-light-soft mt-auto border-t break-keep">
      <div className="container-shop py-8 sm:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-text text-sm font-semibold">고객센터</p>
            <div className="text-muted-strong flex flex-wrap items-center gap-x-5 text-sm">
              <a href={`tel:${business.tel}`} className="hover:text-primary inline-flex min-h-11 items-center gap-2">
                전화
                <span className="text-text text-lg font-semibold tabular-nums">{business.tel}</span>
              </a>
              <a href={`mailto:${business.email}`} className="hover:text-primary inline-flex min-h-11 items-center gap-2">
                이메일 <span className="text-text font-medium">{business.email}</span>
              </a>
            </div>
          </div>
          <nav aria-label="약관과 안내" className="text-muted-strong flex flex-wrap gap-x-5 text-sm font-medium">
            <Link href="/terms" className="hover:text-primary inline-flex min-h-11 items-center">
              이용약관
            </Link>
            {/* 개인정보처리방침은 다른 링크와 구분되게 굵게 둔다 */}
            <Link href="/privacy" className="text-text hover:text-primary inline-flex min-h-11 items-center font-semibold">
              개인정보처리방침
            </Link>
            <Link href={`/terms#${RETURN_SUMMARY.sectionId}`} className="hover:text-primary inline-flex min-h-11 items-center">
              교환·반품 안내
            </Link>
          </nav>
        </div>

        <div className="border-border text-muted mt-5 border-t pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-6">
            <CompanyLink role="운영" {...TENANT.companies.operator} />
            <CompanyLink role="시스템 제공자" {...TENANT.companies.systemProvider} />
          </div>
          <BusinessInfo />
        </div>
      </div>
    </footer>
  )
}

import Link from 'next/link'

import LandingFooter from '@/components/Landing/LandingFooter'
import { TENANT } from '@/config/tenant'

/**
 * 몰 밖(랜딩·약관·로그인 쪽) 안내 화면의 껍데기 — 약관 화면(`LegalDocument`)과 같은 머리말 · 바닥글.
 * 바닥글에 운영자 정보(전화·메일)가 이미 있다.
 */
export default function SiteFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="landing-theme flex flex-1 flex-col break-keep">
      <header className="border-border border-b bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="text-text hover:text-primary inline-flex min-h-11 items-center text-lg font-semibold">
            {TENANT.shopName}
          </Link>
          <Link href="/shop" className="text-muted-strong hover:text-primary inline-flex min-h-11 items-center text-sm font-medium">
            쇼핑몰 바로가기
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 sm:px-8">{children}</main>

      <LandingFooter />
    </div>
  )
}

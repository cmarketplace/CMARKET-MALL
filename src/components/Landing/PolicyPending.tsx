import Link from 'next/link'

import { TENANT } from '@/config/tenant'

import LandingFooter from './LandingFooter'
import { landingGhostButtonClass } from './SectionHeading'

/**
 * 아직 글이 없는 약관·방침 화면.
 *
 * 바닥글에 자리를 먼저 두기로 했다(2026-12-17 대표). 누르면 404 가 나오지 않게 화면만 세우고,
 * 내용은 **지어내지 않는다** — 다른 몰의 약관을 베껴 두면 그것이 실제 약속으로 읽힌다.
 * 글이 확정되면 `app/terms`·`app/privacy` 가 이 컴포넌트 대신 본문을 그린다.
 */
export default function PolicyPending({ title }: { title: string }) {
  return (
    <div className="landing-theme flex flex-1 flex-col break-keep">
      <main className="container-content flex flex-1 flex-col items-center justify-center px-5 py-24 text-center sm:px-10">
        <p className="text-violet text-sm font-semibold sm:text-base">{TENANT.shopName}</p>
        <h1 className="text-text mt-3 text-[30px] leading-[1.32] font-semibold sm:text-[40px]">{title}</h1>
        <p className="text-muted mt-5 text-base leading-[1.8] sm:text-lg">내용을 준비하고 있습니다.</p>
        <Link href="/" className={`${landingGhostButtonClass} mt-10`}>처음으로</Link>
      </main>
      <LandingFooter />
    </div>
  )
}

'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { TriangleAlert } from 'lucide-react'

import ContactLine from '@/components/Status/ContactLine'
import RetryButton from '@/components/Status/RetryButton'
import SiteFrame from '@/components/Status/SiteFrame'
import StatusPanel, { STATUS_SECONDARY } from '@/components/Status/StatusPanel'

/**
 * 몰 밖(랜딩·약관·로그인) 화면이나 몰 껍데기(`shop/layout.tsx`) 자체가 넘어졌을 때.
 * 몰 안 화면의 오류는 `shop/error.tsx` 가 몰 메뉴 안에서 먼저 받는다 — 여기 오는 몰 주소는 껍데기가
 * 넘어진 경우라 몰 메뉴를 그릴 수 없어, 약관 화면 머리말로 그리고 «몰 홈으로» 길만 둔다.
 */
export default function RootError({
  error,
  unstable_retry,
  reset,
}: {
  error: Error & { digest?: string }
  unstable_retry?: () => void
  reset?: () => void
}) {
  const pathname = usePathname() ?? ''
  const inShop = pathname === '/shop' || pathname.startsWith('/shop/')

  return (
    <SiteFrame>
      <StatusPanel
        icon={TriangleAlert}
        title="화면을 보여 드리지 못했습니다"
        role="alert"
        actions={
          <>
            <RetryButton onRetry={unstable_retry ?? reset} />
            <Link href={inShop ? '/shop' : '/'} className={STATUS_SECONDARY}>
              {inShop ? '몰 홈으로' : '첫 화면으로'}
            </Link>
          </>
        }
        footnote={
          <>
            <ContactLine />
            {error.digest ? (
              <p className="text-muted text-sm leading-6">
                문의할 때 알려 주실 오류 번호 <span className="text-muted-strong font-semibold break-all">{error.digest}</span>
              </p>
            ) : null}
          </>
        }
      >
        잠깐 문제가 생겼습니다. 다시 시도해 주세요.
      </StatusPanel>
    </SiteFrame>
  )
}

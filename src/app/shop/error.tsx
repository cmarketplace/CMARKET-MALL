'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { TriangleAlert } from 'lucide-react'

import ShopStatusPage from '@/components/Shop/ShopStatusPage'
import ContactLine from '@/components/Status/ContactLine'
import RetryButton from '@/components/Status/RetryButton'
import StatusPanel, { STATUS_SECONDARY } from '@/components/Status/StatusPanel'

/**
 * 몰 안 화면이 그리다가 넘어졌을 때 — Next 기본 영어 오류 화면 대신.
 *
 * 몰 껍데기(`shop/layout.tsx`) 안이라 머리말·메뉴가 그대로 있다. «다시 시도» 는 이 화면의 서버 자료를
 * 다시 받아 그린다(`unstable_retry`). 서버에서 난 오류면 `digest` 가 붙어 온다 — 서버 로그에서 같은
 * 번호를 찾을 수 있으니 문의할 때 알려 달라고 적는다(오류 내용 자체는 보여 주지 않는다).
 *
 * 주문·결제 화면에서 넘어졌다면 «정말 접수가 안 됐는지» 를 모른다 — 다시 누르기 전에 주문 내역을
 * 먼저 보라고 안내한다(같은 주문을 두 번 넣지 않게).
 */
export default function ShopError({
  error,
  unstable_retry,
  reset,
}: {
  error: Error & { digest?: string }
  unstable_retry?: () => void
  reset?: () => void
}) {
  const pathname = usePathname() ?? ''
  const ordering = pathname.startsWith('/shop/checkout') || pathname.startsWith('/shop/order-complete')

  return (
    <ShopStatusPage>
      <StatusPanel
        icon={TriangleAlert}
        title="화면을 보여 드리지 못했습니다"
        role="alert"
        actions={
          <>
            <RetryButton onRetry={unstable_retry ?? reset} />
            <Link href="/shop" className={STATUS_SECONDARY}>
              몰 홈으로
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
        <p>잠깐 문제가 생겼습니다. 다시 시도해 주세요.</p>
        {ordering ? (
          <p className="mt-2">
            주문하던 중이었다면 다시 주문하기 전에{' '}
            <Link href="/shop/orders" className="text-primary font-semibold underline underline-offset-2">
              주문 내역
            </Link>
            에서 접수되었는지 먼저 확인해 주세요.
          </p>
        ) : null}
      </StatusPanel>
    </ShopStatusPage>
  )
}

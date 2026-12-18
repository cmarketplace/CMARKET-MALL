import Link from 'next/link'
import { PackageX, SearchX } from 'lucide-react'

import StatusPanel, { STATUS_PRIMARY, STATUS_SECONDARY } from '@/components/Status/StatusPanel'

import ShopStatusPage from './ShopStatusPage'

/**
 * 몰 안의 «없음» 두 가지.
 *
 * - `product` 세모에 그 상품이 없다(피드가 404). **불러오기 실패와는 다른 화면이다** — 실패는 상세
 *   화면이 «상품 정보를 불러오지 못했습니다 · 다시 시도» 로 따로 띄운다(`[productId]/page.tsx`).
 * - `page`    몰 안의 없는 주소, 또는 꺼져 있는 화면이 `notFound()` 를 부른 경우.
 */
export default function ShopNotFound({ kind = 'page' }: { kind?: 'page' | 'product' }) {
  if (kind === 'product') {
    return (
      <ShopStatusPage showBack>
        <StatusPanel
          icon={PackageX}
          title="상품을 찾을 수 없습니다"
          actions={
            <>
              <Link href="/shop/products" className={STATUS_PRIMARY}>
                전체 상품 보기
              </Link>
              <Link href="/shop" className={STATUS_SECONDARY}>
                몰 홈으로
              </Link>
            </>
          }
        >
          판매하지 않는 상품이거나 주소가 잘못되었습니다. 전체 상품에서 품명으로 다시 찾아 보세요.
        </StatusPanel>
      </ShopStatusPage>
    )
  }

  return (
    <ShopStatusPage>
      <StatusPanel
        icon={SearchX}
        title="찾는 화면이 없습니다"
        actions={
          <>
            <Link href="/shop" className={STATUS_PRIMARY}>
              몰 홈으로
            </Link>
            <Link href="/shop/products" className={STATUS_SECONDARY}>
              전체 상품 보기
            </Link>
          </>
        }
      >
        주소가 바뀌었거나 없어진 화면입니다. 위 메뉴나 몰 홈에서 다시 찾아 주세요.
      </StatusPanel>
    </ShopStatusPage>
  )
}

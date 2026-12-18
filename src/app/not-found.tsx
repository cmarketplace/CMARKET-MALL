import Link from 'next/link'
import { SearchX } from 'lucide-react'

import ShopNotFound from '@/components/Shop/ShopNotFound'
import NotFoundByPlace from '@/components/Status/NotFoundByPlace'
import SiteFrame from '@/components/Status/SiteFrame'
import StatusPanel, { STATUS_PRIMARY, STATUS_SECONDARY } from '@/components/Status/StatusPanel'

import ShopLayout from './shop/layout'

/**
 * 어느 경로에도 맞지 않는 주소 — Next 기본 영어 404(«This page could not be found.») 대신.
 *
 * 몰 안 주소(`/shop/...`)면 몰 껍데기(`shop/layout.tsx` — 세션·장바구니)째로 그려 머리말·메뉴·장바구니 수가
 * 그대로 보이게 하고, 몰 밖이면 약관 화면과 같은 머리말·바닥글로 그린다. 고르는 것은 `NotFoundByPlace`.
 */
export default function NotFound() {
  return (
    <NotFoundByPlace
      shop={
        <ShopLayout>
          <ShopNotFound />
        </ShopLayout>
      }
      site={
        <SiteFrame>
          <StatusPanel
            icon={SearchX}
            title="찾는 화면이 없습니다"
            actions={
              <>
                <Link href="/" className={STATUS_PRIMARY}>
                  첫 화면으로
                </Link>
                <Link href="/shop" className={STATUS_SECONDARY}>
                  쇼핑몰 바로가기
                </Link>
              </>
            }
          >
            주소가 바뀌었거나 없어진 화면입니다.
          </StatusPanel>
        </SiteFrame>
      }
    />
  )
}

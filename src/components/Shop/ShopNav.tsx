'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronLeft, Heart, ReceiptText, ShoppingCart } from 'lucide-react'

import { TENANT } from '@/config/tenant'
import { useShop } from '@/app/providers/ShopProvider'
import type { RoundProgram } from '@/lib/open-round'
import { SHOP_MENU, visibleShopMenu, type ShopMenuItem } from '@/lib/shop-menu'

import ShopMenu from './ShopMenu'
import ShopSearch from './ShopSearch'
import ShopUserMenu from './ShopUserMenu'

interface ShopNavProps {
  /** 상세처럼 «되돌아갈 곳» 이 분명한 화면에서만 켠다. 목록·장바구니는 끈다. */
  showBack?: boolean
}

/** 회차가 있는 칸 — 그 행사에 오늘 열린 회차가 없으면 메뉴에서 뺀다(판단은 레이아웃·`src/lib/open-round.ts`). */
const ROUND_LINKS: Readonly<Record<string, RoundProgram>> = { '/shop/group-buy': 'groupBuy', '/shop/annual': 'annual' }

export default function ShopNav({ showBack = false }: ShopNavProps) {
  const { cartCount, reactionsEnabled, openRounds } = useShop()
  const router = useRouter()
  const pathname = usePathname()
  // 열린 회차가 없는 칸은 뺀다 — 주소로 바로 들어와 그 화면에 있을 때만 남긴다(어디 있는지 보이게).
  const shownToday = (item: ShopMenuItem) => {
    const round: RoundProgram | undefined = ROUND_LINKS[item.href]
    return !round || openRounds[round] || (item.match?.(pathname) ?? false)
  }
  // 메뉴 칸은 `lib/shop-menu.ts` 한 곳에 있다. 조건으로 칸을 뺄 때는 두 번째 인자로 거른다.
  const menu = visibleShopMenu(SHOP_MENU, shownToday)
  // 상품 목록은 자기 검색창이 있다 — 한 화면에 검색창이 둘이면 어느 쪽에 쳐야 할지 헷갈린다.
  const showSearch = !pathname.startsWith('/shop/products')

  // 공유 링크나 검색 결과로 상세에 바로 들어오면 되돌아갈 앱 내 기록이 없다.
  // 그대로 back() 하면 사이트 밖으로 튕기므로, 그때는 상품 목록으로 보낸다.
  // (예전에는 랜딩으로 보냈는데, 쇼핑몰 상세에서 나가는 곳으로는 목록이 맞다.)
  const handleBack = () => {
    if (window.history.length > 1) router.back()
    else router.push('/shop')
  }

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md">
      {/* 양옆을 1fr 로 두어야 가운데 로고가 좌우 버튼 너비와 무관하게 정확히 중앙에 선다.
        * justify-between 으로는 오른쪽이 넓어질수록 로고가 왼쪽으로 밀린다. */}
      <nav className="container-shop grid h-16 grid-cols-[1fr_auto_1fr] items-center sm:h-18">
        {/* 되돌아갈 곳이 있는 화면만 뒤로가기, 나머지는 쇼핑몰 이름 */}
        <div className="flex min-w-0 justify-start">
          {showBack ? (
            <button
              type="button"
              onClick={handleBack}
              className="text-muted-strong hover:bg-bg -ml-2 flex min-h-11 min-w-11 cursor-pointer items-center gap-0.5 rounded-full py-2.5 pr-3 pl-2 text-base font-semibold transition-colors"
            >
              <ChevronLeft size={20} strokeWidth={1.5} />

              <span className="hidden sm:inline">뒤로가기</span>
            </button>
          ) : (
            // 몰 이름과 가운데 로고는 둘 다 몰 홈(/shop)이다. 첫 화면(랜딩)은 메뉴 «담당자 도구» 로 간다.
            <Link href="/shop" className="text-muted-strong hover:text-primary flex min-h-11 items-center truncate rounded-lg text-base font-semibold transition-colors">
              {TENANT.shopName}
            </Link>
          )}
        </div>

        {/* Logo */}
        {/* 이미지 크기가 그대로 링크 크기가 되면 터치 영역이 44px 를 못 채운다.
          * 로고를 키우지 않고 세로 여백으로 채운다. */}
        <Link
          href="/shop"
          className="flex min-h-11 min-w-11 items-center justify-center"
          aria-label={`${TENANT.shopName} 홈`}
        >
          {/* 씨마켓 로고를 그대로 쓴다. C-POINT 전용 로고가 나오면 이 파일과
            * public/images 만 갈아 끼운다 — 지금 없는 마크를 지어내지 않는다. */}
          <Image
            src="/images/cmarket-logo.png"
            alt={TENANT.orgName}
            width={525}
            height={105}
            priority
            className="h-auto w-[104px] sm:w-[118px]"
          />
        </Link>

        {/* Navigation */}
        <div className="flex items-center justify-end gap-2">
          {/* 주문 내역 — 후불몰이라 «언제 결제하는지» 를 보러 오는 화면이다.
            * 로그인 전에도 링크는 보인다: 누르면 게이트가 로그인 문으로 안내한다.
            * 바로가기는 여기 하나, 나머지는 메뉴 «내 구매» 묶음에 있다(계정 메뉴에서는 뺐다).
            * 휴대폰에서는 글자를 감추므로 이름을 따로 단다. */}
          <Link
            href="/shop/orders"
            aria-label="주문 내역"
            className="text-muted-strong hover:bg-bg flex min-h-11 items-center gap-2 rounded-full px-2.5 py-2.5 text-base font-semibold transition-colors sm:px-3"
          >
            <ReceiptText size={20} strokeWidth={1.4} />
            <span className="hidden sm:inline">주문 내역</span>
          </Link>

          {/* 내 찜 — 반응 스위치(SHOP_REACTIONS)가 켜졌을 때만 */}
          {reactionsEnabled && (
            <Link
              href="/shop/wishlist"
              aria-label="내 찜"
              className="text-muted-strong hover:bg-bg flex min-h-11 items-center gap-2 rounded-full px-2.5 py-2.5 text-base font-semibold transition-colors sm:px-3"
            >
              <Heart size={20} strokeWidth={1.4} />
              <span className="hidden sm:inline">내 찜</span>
            </Link>
          )}

          {/* Cart */}
          <Link
            href="/shop/cart"
            className="text-primary hover:bg-bg flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-2.5 py-2.5 text-base font-semibold transition-colors sm:px-4"
          >
            <ShoppingCart size={20} strokeWidth={1.2} fill="currentColor" />

            <span className="hidden sm:inline">장바구니</span>

            {cartCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-highlight-soft px-1.5 text-xs font-semibold text-highlight-strong">
                {cartCount}
              </span>
            )}
          </Link>

          <ShopUserMenu />
        </div>
      </nav>
      <div className="container-shop">
        {/* 두 번째 줄 — 몰 메뉴(네 묶음)와 검색 */}
        <div className="flex items-center gap-2 pb-1.5 lg:gap-6">
          <ShopMenu groups={menu} pathname={pathname} />
          {showSearch && <ShopSearch className="ml-auto min-w-0 flex-1 lg:max-w-sm" />}
        </div>
        <div className="h-px bg-bg" aria-hidden="true" />
      </div>
    </header>
  )
}

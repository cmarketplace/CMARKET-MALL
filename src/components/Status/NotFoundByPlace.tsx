'use client'

import { usePathname } from 'next/navigation'

/**
 * 맨 위 not-found 가 «어디서» 길을 잃었는지 보고 두 화면 중 하나를 고른다.
 *
 * 어느 경로에도 맞지 않는 주소는 Next 가 맨 위 `app/not-found.tsx` 하나로 보낸다 — 몰 안(`/shop/주문/없는것`)
 * 이든 밖(`/없는것`)이든 같다. 서버 컴포넌트는 지금 주소를 모르므로 둘을 다 그려 두고 여기서 고른다.
 */
export default function NotFoundByPlace({ shop, site }: { shop: React.ReactNode; site: React.ReactNode }) {
  const pathname = usePathname() ?? ''
  return pathname === '/shop' || pathname.startsWith('/shop/') ? shop : site
}

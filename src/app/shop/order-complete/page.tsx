import OrderCompleteLoader from '@/components/Shop/Complete/OrderCompleteLoader'

// 방금 낸 주문이 그려지는 화면이다. 정적으로 굳으면 지나간 값이 남는다.
export const dynamic = 'force-dynamic'

interface OrderCompletePageProps {
  searchParams: Promise<{ orderNo?: string }>
}

/**
 * 주문 완료 영수증 — 결제 화면이 주문을 낸 직후 이리로 온다.
 *
 * 정본은 **서버가 확정한 주문**이다 — 장바구니 화면 값을 다시 그리지 않는다
 * (`OrderComplete.tsx` 주석 참고). 조회는 브라우저가 `/api/shop/orders/:orderNo` 로 한다
 * (`OrderCompleteLoader.tsx`): 조회가 실패해도 화면이 «주문번호 ○○ 접수됨» 을 말하고 그 자리에서
 * 다시 불러올 수 있어야 해서다. 남의 주문번호로 열면 「찾을 수 없음」이다 — 조회가 주문자 계정으로
 * 묶여 있어 존재 여부조차 새 나가지 않는다.
 *
 * 지난 주문은 주문 내역에서 «주문 상세»(`/shop/orders/:orderNo`)로 연다.
 */
export default async function OrderCompletePage({ searchParams }: OrderCompletePageProps) {
  const { orderNo } = await searchParams
  const value = orderNo?.trim() || null

  return <OrderCompleteLoader key={value ?? ''} orderNo={value} />
}

import OrderComplete from '@/components/Shop/Complete/OrderComplete'
import OrderUnavailable from '@/components/Shop/Complete/OrderUnavailable'
import type { StorefrontOrder } from '@/lib/order-types'
import { formatKOrderedAt } from '@/lib/kdate'
import { getOrder, OrderError } from '@/lib/orders'
import { getShopMember } from '@/lib/shop-member'

// 상태가 바뀌는 화면이다(취소·공급사 수락·배송). 캐시되면 지난 상태가 남는다.
export const dynamic = 'force-dynamic'

interface OrderDetailPageProps {
  params: Promise<{ orderNo: string }>
}

/**
 * 주문 상세 — 주문 내역에서 연다.
 *
 * 예전에는 주문 내역의 주문번호가 주문 완료 영수증(«주문이 접수되었습니다»)으로 이어져, 지난 주문을
 * 열어도 방금 주문한 것처럼 말했다(data-38 문제 15). 여기서는 진행 단계·품목·금액·배송지·결제·견적번호를
 * 보이고, 접수·공급사 수락 대기까지는 취소할 수 있다(주문 내역과 같은 두 번 누르는 취소).
 *
 * 세모가 업체 몫(data-47 `supplierParts`)을 실으면 업체마다 품목·송장·«구매확정»·직접 구매 대금(«보냈어요»)·
 * 씨마켓 계약 링크를 보인다(`SupplierParts.tsx`). 몫이 없는 옛 세모 응답은 예전처럼 한 주문으로 보인다.
 * 반품 요청 단추는 아직 없다 — 세모에 그 API 가 생기면 이 화면에 붙인다.
 */
export default async function OrderDetailPage({ params }: OrderDetailPageProps) {
  const { orderNo: raw } = await params
  const orderNo = safeDecode(raw)
  const member = await getShopMember()

  let order: StorefrontOrder | null = null
  let problem: 'notFound' | 'failed' = 'notFound'
  let message: string | null = null

  if (member) {
    try {
      order = await getOrder(member.memberKey, orderNo)
    } catch (error) {
      // «없음» 과 «못 불러옴» 을 가른다 — 같은 말로 덮으면 담당자는 주문이 사라졌다고 읽는다.
      if (!(error instanceof OrderError)) throw error
      console.error('[shop/orders/detail]', error.status, error.message)
      if (error.status !== 404) {
        problem = 'failed'
        // 4xx·503 은 손님이 읽을 말이다. 그 밖의 5xx 는 기본 문구로 둔다(`api-errors.ts` 와 같은 규칙).
        message = error.status < 500 || error.status === 503 ? error.message : null
      }
    }
  }

  if (!order) {
    return <OrderUnavailable orderNo={orderNo} kind={problem} placed={false} message={message} />
  }

  // «2026년 12월 12일 오전 11:05» — 서버 ICU 에 따라 «AM» 으로 나오던 Intl 대신(`kdate.ts`)
  const orderedAt = formatKOrderedAt(order.createdAt)

  return <OrderComplete variant="detail" orderedAt={orderedAt} order={order} />
}

/** 주소의 주문번호. 깨진 % 표기면 받은 그대로 쓴다(조회가 «없음» 으로 답한다). */
function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
